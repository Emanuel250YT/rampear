import { randomBytes } from 'node:crypto';
import { now } from '@/server/db';
import { liveCrypto, liveFiat } from '@/server/domain/modes';
import { toDecimal, USDT_DECIMALS } from '@/server/domain/money';
import { env } from '@/server/env';
import { createSwap, getSwap, reportDeposit, SWAP_FINAL_BAD, TREASURY_ASSET } from '@/server/integrations/gateway';
import { FIAT_RAIL_DONE, fiatRail } from '@/server/integrations/fiat-rail';
import { balances, sendUsdtFromTreasury, transactionOutcome, treasuryAddress } from '@/server/integrations/tron';
import { notifyOrder } from '@/server/mail';
import { addEvent, getOrder, ordersInStatus, patchOrder, transition, type Order } from '@/server/repos/orders';

/*
 * Buys after the money arrived: send USDT from the treasury (or swap it into the user's asset),
 * then confirm. An order is claimed (paid -> sending) before any send, so a crash or a second
 * worker can never send twice; an order stuck in sending goes to review, never back to paid.
 */

const MIN_TRX_SUN = 30_000_000;
const DRY_CONFIRM_MS = 5_000;
const fakeHash = () => randomBytes(32).toString('hex');

function toReview(order: Order, from: Order['status'], note: string, detail?: unknown): void {
  if (transition(order.id, from, { status: 'review', note }, { type: 'review', detail: { note, ...((detail as object) ?? {}) } })) {
    void notifyOrder({ ...order, status: 'review' }, 'review');
  }
}

function complete(order: Order, from: Order['status'], patch: Partial<Order> = {}): void {
  if (transition(order.id, from, { status: 'completed', completedAt: now(), note: null, ...patch }, { type: 'completed' })) {
    void notifyOrder({ ...order, ...patch, status: 'completed' }, 'completed');
  }
}

/** Live sends wait (and say why on the admin overview) while the treasury cannot cover them. */
async function treasuryCanCover(order: Order): Promise<boolean> {
  const address = treasuryAddress();
  if (!address) return false;
  const b = await balances(address);
  if (b.usdtMicro >= order.usdtAmount && b.trxSun >= MIN_TRX_SUN) return true;
  patchOrder(order.id, { note: 'Tesorería sin saldo suficiente (USDT o TRX para energía).', retryAfter: now() + 5 * 60_000 });
  return false;
}

export async function deliverPaidBuys(): Promise<void> {
  for (const order of ordersInStatus('paid', 'buy')) {
    if (order.fiatCurrency === 'BOB' && !env.boliviaEnabled) continue;
    if (liveCrypto(order) && !(await treasuryCanCover(order))) continue;
    if (!transition(order.id, 'paid', { status: 'sending', note: null, retryAfter: null }, { type: 'sending' })) continue;
    try {
      if (order.assetChain === 'tron' && order.assetRef === env.tron.usdtContract) await sendDirect(order);
      else await sendRouted(order);
    } catch (error) {
      toReview(order, 'sending', 'No se pudo completar el envío. Revisar antes de reintentar.', { error: String(error) });
    }
  }
}

async function sendDirect(order: Order): Promise<void> {
  if (!liveCrypto(order)) {
    patchOrder(order.id, { txHash: `dry_${fakeHash()}` });
    addEvent(order.id, 'sent', { dryRun: true });
    return;
  }
  await sendUsdtFromTreasury(order.walletAddress!, order.usdtAmount, (txId) => patchOrder(order.id, { txHash: txId }));
  addEvent(order.id, 'sent');
}

async function sendRouted(order: Order): Promise<void> {
  if (!liveCrypto(order)) {
    patchOrder(order.id, { gatewaySwapId: `dry_swap_${order.id}`, gatewayStatus: 'PROCESSING', txHash: `dry_${fakeHash()}` });
    transition(order.id, 'sending', { status: 'swapping' }, { type: 'swapping', detail: { dryRun: true } });
    return;
  }
  const treasury = treasuryAddress()!;
  const swap = await createSwap(
    {
      originChain: TREASURY_ASSET.chain,
      originAsset: TREASURY_ASSET.ref,
      destinationChain: order.assetChain,
      destinationAsset: order.assetRef,
      amount: toDecimal(order.usdtAmount, USDT_DECIMALS),
      recipient: order.walletAddress!,
      refundTo: treasury,
    },
    order.id,
  );
  patchOrder(order.id, { gatewaySwapId: swap.id, gatewayToken: swap.publicToken ?? null, gatewayStatus: swap.status, depositAddress: swap.depositAddress });
  const amountIn = Math.round(Number(swap.amountIn) * 1_000_000);
  if (amountIn !== order.usdtAmount) throw new Error(`Swap asks for ${swap.amountIn} USDT, the order holds ${order.usdtAmount} micro`);
  const txId = await sendUsdtFromTreasury(swap.depositAddress, amountIn, (id) => patchOrder(order.id, { txHash: id }));
  await reportDeposit(swap.id, txId, swap.publicToken ?? null).catch(() => undefined);
  transition(order.id, 'sending', { status: 'swapping' }, { type: 'swapping', detail: { swapId: swap.id } });
}

/** Direct sends: completed once the transfer is on the solidified chain. */
export async function confirmDirectSends(): Promise<void> {
  for (const order of ordersInStatus('sending', 'buy')) {
    const age = now() - order.updatedAt;
    if (!order.txHash) {
      if (age > 10 * 60_000) toReview(order, 'sending', 'El envío quedó a medias: no hay transacción registrada.');
      continue;
    }
    if (order.txHash.startsWith('dry_')) {
      if (age >= DRY_CONFIRM_MS) complete(order, 'sending');
      continue;
    }
    if (order.assetChain !== 'tron' || order.assetRef !== env.tron.usdtContract) continue;
    const outcome = await transactionOutcome(order.txHash);
    if (outcome.state === 'confirmed') complete(order, 'sending');
    else if (outcome.state === 'failed') toReview(order, 'sending', `La transacción falló en la red: ${outcome.reason}.`);
    else if (outcome.state === 'unknown' && age > 15 * 60_000) toReview(order, 'sending', 'La transacción no aparece en la red. Confirmar que no salió antes de reintentar.');
  }
}

/** Routed buys: follow the swap until the user's asset arrives. */
export async function followBuySwaps(): Promise<void> {
  for (const order of ordersInStatus('swapping', 'buy')) {
    if (!order.gatewaySwapId) continue;
    if (order.gatewaySwapId.startsWith('dry_')) {
      if (now() - order.updatedAt >= DRY_CONFIRM_MS) complete(order, 'swapping', { gatewayStatus: 'SUCCEEDED', destTxHash: `dry_${fakeHash()}` });
      continue;
    }
    const swap = await getSwap(order.gatewaySwapId, order.gatewayToken);
    if (swap.status !== order.gatewayStatus) patchOrder(order.id, { gatewayStatus: swap.status });
    if (swap.status === 'SUCCEEDED') {
      complete(order, 'swapping', { assetAmount: swap.amountOut ?? order.assetAmount, destTxHash: swap.destinationTxHashes?.[0] ?? null });
    } else if (SWAP_FINAL_BAD.includes(swap.status) || swap.status === 'EXPIRED') {
      toReview(order, 'swapping', `La conversión terminó como ${swap.status}. Si hubo devolución, vuelve a la tesorería.`);
    }
  }
}

/** Bolivia: a buy's QR charge was paid. */
export async function followBoCharges(): Promise<void> {
  if (!env.boliviaEnabled || env.FIAT_PAYOUTS !== 'live') return;
  for (const order of ordersInStatus('awaiting_payment', 'buy')) {
    if (order.fiatCurrency !== 'BOB' || !order.fiatRef || !liveFiat(order)) continue;
    const charge = await fiatRail.boCharge(order.fiatRef);
    if (FIAT_RAIL_DONE.has(charge.status.toUpperCase())) {
      transition(order.id, 'awaiting_payment', { status: 'paid', paidAt: now() }, { type: 'paid', detail: { source: 'bo_charge' } });
    }
  }
}

export function refreshed(order: Order): Order {
  return getOrder(order.id) ?? order;
}

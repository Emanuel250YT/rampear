import { randomBytes } from 'node:crypto';
import { now } from '@/server/db';
import { liveFiat } from '@/server/domain/modes';
import { applyInboundUsdt, settleRoutedSell } from '@/server/domain/orders';
import { env } from '@/server/env';
import { getSwap, SWAP_FINAL_BAD } from '@/server/integrations/gateway';
import { FIAT_RAIL_DONE, FIAT_RAIL_FAILED, fiatRail, FiatRailError } from '@/server/integrations/fiat-rail';
import { incomingUsdt, treasuryAddress } from '@/server/integrations/tron';
import { notifyOrder } from '@/server/mail';
import { all } from '@/server/db';
import { getOrder, ordersInStatus, patchOrder, transition, type Order } from '@/server/repos/orders';
import { getState, setState } from '@/server/repos/settings';

/*
 * Sells: notice the crypto arriving (treasury transfers, or the routed swap finishing), then pay
 * the pesos. A payout is claimed (received -> paying) before the API call; an unclear answer sends
 * the order to review instead of retrying, because the fiat rail may have taken the transfer.
 */

const DRY_CONFIRM_MS = 5_000;

function toReview(order: Order, from: Order['status'] | Order['status'][], note: string, detail?: unknown): void {
  if (transition(order.id, from, { status: 'review', note }, { type: 'review', detail: { note, ...((detail as object) ?? {}) } })) {
    void notifyOrder({ ...order, status: 'review' }, 'review');
  }
}

/** Polls the treasury's incoming USDT while some direct sell is waiting for it. */
export async function detectTreasuryDeposits(): Promise<void> {
  const treasury = treasuryAddress();
  if (!treasury) return;
  const waiting = all<{ oldest: number | null }>(
    `SELECT MIN(created_at) AS oldest FROM orders WHERE side = 'sell' AND status = 'awaiting_deposit' AND asset_chain = 'tron' AND asset_ref = ?`,
    env.tron.usdtContract,
  )[0]?.oldest;
  if (!waiting) return;
  const cursor = Number(getState('tron_cursor') ?? 0);
  const since = Math.max(waiting - 60_000, cursor - 10 * 60_000);
  const transfers = await incomingUsdt(treasury, since);
  let newest = cursor;
  for (const t of transfers) {
    applyInboundUsdt({ source: 'tron', txId: t.txId, from: t.from, amountMicro: Number(t.amount) });
    newest = Math.max(newest, t.timestamp);
  }
  if (newest > cursor) setState('tron_cursor', String(newest));
}

/** Routed sells: the swap into treasury USDT finished (or failed and refunded the user). */
export async function followSellSwaps(): Promise<void> {
  for (const order of ordersInStatus('awaiting_deposit', 'sell')) {
    if (!order.gatewaySwapId || order.gatewaySwapId.startsWith('dry_')) continue;
    const swap = await getSwap(order.gatewaySwapId, order.gatewayToken);
    if (swap.status !== order.gatewayStatus) patchOrder(order.id, { gatewayStatus: swap.status });
    if (swap.status === 'SUCCEEDED' && swap.amountOut) settleRoutedSell(order, swap.amountOut);
    else if (SWAP_FINAL_BAD.includes(swap.status)) toReview(order, 'awaiting_deposit', `La conversión terminó como ${swap.status}. La cripto vuelve a tu dirección de devolución.`);
  }
}

export async function payReceivedSells(): Promise<void> {
  for (const order of ordersInStatus('received', 'sell')) {
    if (order.fiatCurrency === 'BOB' && !env.boliviaEnabled) continue;
    if (!transition(order.id, 'received', { status: 'paying', note: null, retryAfter: null }, { type: 'paying' })) continue;
    if (!liveFiat(order)) {
      transition(order.id, 'paying', { status: 'payout_pending', fiatRef: `dry_tx_${randomBytes(6).toString('hex')}` }, { type: 'payout_requested', detail: { dryRun: true } });
      continue;
    }
    try {
      const request =
        order.fiatCurrency === 'ARS'
          ? await fiatRail.createTransfer({
              accountId: env.FIAT_RAIL_ARS_ACCOUNT_ID!,
              amountMinor: order.fiatAmount,
              toCbu: order.payoutCbu!,
              toName: order.payoutHolder!,
              toCuit: order.payoutTaxId!,
              concept: `Rampear ${order.id}`,
              externalId: order.id,
            })
          : await boPayout(order);
      transition(order.id, 'paying', { status: 'payout_pending', fiatRef: request.id }, { type: 'payout_requested', detail: { requestId: request.id } });
    } catch (error) {
      if (error instanceof FiatRailError && error.code === 'INSUFFICIENT_NET_BALANCE') {
        // Nothing left the account: safe to try again once there are funds.
        transition(order.id, 'paying', { status: 'received', note: 'Cuenta en pesos sin saldo neto suficiente.', retryAfter: now() + 5 * 60_000 }, { type: 'payout_waiting_funds' });
      } else if (error instanceof FiatRailError && error.status >= 400 && error.status < 500) {
        toReview(order, 'paying', `El proveedor de pagos rechazó la transferencia: ${error.message}`, { code: error.code });
      } else {
        toReview(order, 'paying', 'La transferencia quedó sin respuesta clara. Confirmar en el panel del proveedor de pagos antes de reintentar.', { error: String(error) });
      }
    }
  }
}

function boPayout(order: Order) {
  const [firstName, ...rest] = (order.payoutHolder ?? '').trim().split(/\s+/);
  return fiatRail.createBoPayout({
    accountId: env.FIAT_RAIL_BOB_ACCOUNT_ID!,
    amountMinor: order.fiatAmount,
    firstName: firstName ?? '',
    lastName: rest.join(' ') || firstName || '',
    documentNumber: order.payoutTaxId ?? '',
    bankCode: order.payoutBankCode!,
    destinationAccount: order.payoutAccount!,
    description: `Rampear ${order.id}`,
    externalId: order.id,
  });
}

export async function followPayouts(): Promise<void> {
  for (const order of ordersInStatus('payout_pending', 'sell')) {
    if (!order.fiatRef) continue;
    if (order.fiatRef.startsWith('dry_')) {
      if (now() - order.updatedAt >= DRY_CONFIRM_MS) complete(order);
      continue;
    }
    const status =
      order.fiatCurrency === 'ARS'
        ? await fiatRail.transferStatus(order.fiatRef).then((s) => ({ status: s.status, error: s.errorMessage }))
        : await fiatRail.boPayout(order.fiatRef).then((s) => ({ status: s.status, error: s.errorMessage }));
    const upper = status.status.toUpperCase();
    if (FIAT_RAIL_DONE.has(upper)) complete(order);
    else if (FIAT_RAIL_FAILED.has(upper)) toReview(order, 'payout_pending', `La transferencia terminó como ${upper}${status.error ? `: ${status.error}` : ''}.`);
  }
}

function complete(order: Order): void {
  if (transition(order.id, 'payout_pending', { status: 'completed', completedAt: now(), note: null }, { type: 'completed' })) {
    void notifyOrder(getOrder(order.id) ?? order, 'completed');
  }
}

import { randomInt } from 'node:crypto';
import { all, now, transaction } from '@/server/db';
import { defaultAsset, findChoice, isPlausibleAddress } from '@/server/domain/assets';
import { UserError } from '@/server/domain/errors';
import { fiatForUsdt, formatFiat, fromDecimal, normalizeDecimal, parseAmount, toDecimal, USDT_DECIMALS } from '@/server/domain/money';
import { resolveArsPayout } from '@/server/domain/payouts';
import { breakdown, type Breakdown } from '@/server/domain/pricing';
import { quoteBuy, quoteBuyUsdt, quoteSell, quoteSellFiat, type Quote } from '@/server/domain/quotes';
import { env } from '@/server/env';
import { liveCrypto, liveFiat } from '@/server/domain/modes';
import { createSwap, TREASURY_ASSET } from '@/server/integrations/gateway';
import { fiatRail } from '@/server/integrations/fiat-rail';
import { transactionOutcome, treasuryAddress } from '@/server/integrations/tron';
import {
  addEvent,
  fiatUsedToday,
  getOrder,
  getUserOrder,
  insertOrder,
  newOrderId,
  openAmounts,
  patchOrder,
  transition,
  type FiatCurrency,
  type Order,
} from '@/server/repos/orders';
import { findInbound, recordInbound, settleInbound, type InboundPayment, type InboundSource } from '@/server/repos/payments';
import { getSettings, limitsFor, type Settings } from '@/server/repos/settings';
import { canOperate, type User } from '@/server/repos/users';
import { addWallet, countWallets, findWallet, MAX_WALLETS, normalizeAddress, ownAddressOn } from '@/server/repos/wallets';

const LATE_WINDOW_MS = 48 * 60 * 60_000;

function assertCanOperate(user: User, currency: FiatCurrency): Settings {
  const settings = getSettings();
  if (settings.paused) throw new UserError('Las operaciones están pausadas por unos minutos. Probá más tarde.');
  if (!user.emailVerifiedAt) throw new UserError('Confirmá tu email para operar.');
  if (!canOperate(user)) throw new UserError(user.accountType === 'business' ? 'Verificá los datos de la empresa para operar.' : 'Verificá tu identidad para operar.');
  if (currency === 'BOB' && !env.boliviaEnabled) throw new UserError('Las operaciones en bolivianos todavía no están disponibles.');
  if (currency === 'ARS' && user.country !== 'AR') throw new UserError('Tu cuenta opera en bolivianos.');
  if (currency === 'BOB' && user.country !== 'BO') throw new UserError('Tu cuenta opera en pesos argentinos.');
  return settings;
}

function assertFiatLimits(settings: Settings, user: User, currency: FiatCurrency, fiatAmount: number): void {
  if (currency !== 'ARS') return;
  const limits = limitsFor(settings, user.accountType);
  if (fiatAmount < limits.minOrderArs) throw new UserError(`El mínimo por operación es ${formatFiat(limits.minOrderArs)}.`);
  if (fiatAmount > limits.maxOrderArs) throw new UserError(`El máximo por operación es ${formatFiat(limits.maxOrderArs)}.`);
  const used = fiatUsedToday(user.id, currency);
  if (used + fiatAmount > limits.dailyLimitArs) {
    throw new UserError(`Con esta operación pasarías tu límite diario de ${formatFiat(limits.dailyLimitArs)}. Te quedan ${formatFiat(Math.max(0, limits.dailyLimitArs - used))} hoy.`);
  }
}

/** The order's split between customer, costs and house; empty for manually priced (BOB) orders. */
function split(settings: Settings, quote: Quote): Breakdown | Record<keyof Breakdown, null> {
  if (quote.refRate === null) return { refRate: null, feeGateway: null, feeWeekly: null, margin: null, marginUsdt: null };
  return breakdown(quote.side, settings, quote.refRate, quote.fiatAmount, quote.usdtAmount);
}

/** Picks `base + offset` with an offset no open order is using, so each payment matches one order. */
function uniqueAmount(side: 'buy' | 'sell', column: 'fiat_amount' | 'usdt_amount', base: number, maxOffset: number): number {
  const used = openAmounts(side, column, base + 1, base + maxOffset);
  const free: number[] = [];
  for (let i = 1; i <= maxOffset; i++) if (!used.has(base + i)) free.push(base + i);
  if (!free.length) throw new UserError('Hay mucha gente operando ese monto justo ahora. Probá con otro monto.');
  return free[randomInt(free.length)]!;
}

/** Where an order comes from, and the integrator's own reference for API orders. */
export interface OrderOrigin {
  channel?: 'web' | 'api';
  clientRef?: string | null;
}

/**
 * Which side the typed amount is on. Buy: the fiat paid (default) or the USDT received. Sell: the
 * asset sent (default) or the fiat received. The fixed side is exact; the other is quoted.
 */
export type AmountSide = 'fiat' | 'usdt';

/* ---------------------------------------------------------------- buy */

export async function createBuyOrder(
  user: User,
  input: { fiatCurrency: FiatCurrency; amountText: string; amountIn?: AmountSide; assetKey: string; walletAddress: string } & OrderOrigin,
): Promise<Order> {
  const settings = assertCanOperate(user, input.fiatCurrency);
  const amountIn = input.amountIn ?? 'fiat';
  const typed = parseAmount(input.amountText, amountIn === 'usdt' ? USDT_DECIMALS : 2);
  if (!typed) throw new UserError(amountIn === 'usdt' ? 'Escribí cuántos USDT querés recibir.' : 'Escribí cuánto querés pagar.');
  const asset = await findChoice(input.assetKey || `${defaultAsset().chain}:${defaultAsset().ref}`);
  if (!asset) throw new UserError('Elegí una moneda y una red de la lista.');
  if (amountIn === 'usdt' && !asset.direct) throw new UserError('Para recibir otra moneda o red, escribí cuánto querés pagar.');
  const wallet = input.walletAddress.trim();
  if (!isPlausibleAddress(asset.chain, wallet)) throw new UserError(`Esa no es una dirección de ${asset.chainName}. Copiala de nuevo desde tu billetera.`);
  const channel = input.channel ?? 'web';
  // The customer's own wallet (made on their device at sign-up) is always authorized.
  const own = ownAddressOn(user.id, asset.chain);
  const isOwn = own !== null && normalizeAddress(asset.chain, own) === normalizeAddress(asset.chain, wallet);
  const authorized = isOwn || findWallet(user.id, asset.chain, wallet);
  if (!authorized) {
    if (channel === 'api') throw new UserError(`Esa billetera no está autorizada en tu cuenta. Autorizala en Billeteras autorizadas antes de usarla por API.`);
    if (countWallets(user.id) >= MAX_WALLETS) throw new UserError('Llegaste al máximo de billeteras autorizadas. Borrá alguna que ya no uses.');
  }

  // ARS transfers are matched by amount: whole pesos plus centavos no other open order uses.
  let quote: Quote;
  if (amountIn === 'usdt') {
    const exact = await quoteBuyUsdt({ fiatCurrency: input.fiatCurrency, usdtAmount: typed });
    const fiatAmount = input.fiatCurrency === 'ARS' ? uniqueAmount('buy', 'fiat_amount', Math.ceil(exact.fiatAmount / 100) * 100, 99) : exact.fiatAmount;
    quote = { ...exact, fiatAmount };
    assertFiatLimits(settings, user, input.fiatCurrency, fiatAmount);
  } else {
    const fiatAmount = input.fiatCurrency === 'ARS' ? uniqueAmount('buy', 'fiat_amount', Math.floor(typed / 100) * 100, 99) : typed;
    assertFiatLimits(settings, user, input.fiatCurrency, fiatAmount);
    quote = await quoteBuy({ fiatCurrency: input.fiatCurrency, fiatAmount, assetKey: `${asset.chain}:${asset.ref}`, recipient: wallet });
  }
  const fiatAmount = quote.fiatAmount;
  if (quote.usdtAmount < settings.minOrderUsdt) throw new UserError('El monto es muy chico para enviarlo. Probá con un monto mayor.');

  const id = newOrderId();
  const order = insertOrder({
    id,
    userId: user.id,
    side: 'buy',
    status: 'awaiting_payment',
    fiatCurrency: input.fiatCurrency,
    fiatAmount,
    usdtAmount: quote.usdtAmount,
    price: quote.price,
    assetChain: asset.chain,
    assetSymbol: asset.symbol,
    assetRef: asset.ref,
    assetAmount: quote.assetAmount,
    walletAddress: wallet,
    depositAddress: null,
    depositMemo: null,
    payoutCbu: null,
    payoutAlias: null,
    payoutHolder: null,
    payoutTaxId: null,
    payoutBankCode: null,
    payoutAccount: null,
    gatewaySwapId: null,
    gatewayToken: null,
    gatewayStatus: null,
    txHash: null,
    destTxHash: null,
    fiatRef: null,
    fiatQr: null,
    note: null,
    ...split(settings, quote),
    demo: user.demo,
    channel,
    clientRef: input.clientRef ?? null,
    expiresAt: now() + settings.buyExpiryMinutes * 60_000,
  });
  // A signed-in user typing an address in the form authorizes it for later (and for the API).
  if (!authorized) addWallet({ userId: user.id, chain: asset.chain, address: wallet, label: `Billetera en ${asset.chainName}` });

  if (input.fiatCurrency === 'BOB') {
    // Bolivia: each purchase gets its own QR charge, matched by its id.
    if (liveFiat(order)) {
      const charge = await fiatRail.createBoCharge({ accountId: env.FIAT_RAIL_BOB_ACCOUNT_ID!, amountMinor: fiatAmount, description: `Rampear ${id}`, externalId: id });
      patchOrder(id, { fiatRef: charge.id, fiatQr: charge.qrCode ?? null });
    } else {
      patchOrder(id, { fiatRef: `dry_charge_${id}` });
    }
    return getOrder(id) ?? order;
  }
  return order;
}

/* ---------------------------------------------------------------- sell */

export async function createSellOrder(
  user: User,
  input: { fiatCurrency: FiatCurrency; amountText: string; amountIn?: AmountSide; assetKey: string; refundAddress?: string; payout?: string; bankCode?: string; bankAccount?: string } & OrderOrigin,
): Promise<Order> {
  const settings = assertCanOperate(user, input.fiatCurrency);
  const asset = await findChoice(input.assetKey || `${defaultAsset().chain}:${defaultAsset().ref}`);
  if (!asset) throw new UserError('Elegí una moneda y una red de la lista.');
  const treasury = treasuryAddress();
  if (!treasury) throw new UserError('Las ventas no están disponibles ahora.');

  const amountIn = input.amountIn ?? 'usdt';
  if (amountIn === 'fiat' && !asset.direct) throw new UserError('Para vender otra moneda o red, escribí cuánto querés enviar.');
  const limits = limitsFor(settings, user.accountType);
  const assertUsdtLimits = (usdt: number) => {
    if (usdt < limits.minOrderUsdt) throw new UserError(`El mínimo es ${toDecimal(limits.minOrderUsdt, USDT_DECIMALS)} USDT.`);
    if (usdt > limits.maxOrderUsdt) throw new UserError(`El máximo es ${toDecimal(limits.maxOrderUsdt, USDT_DECIMALS)} USDT.`);
  };

  let assetAmount: string;
  let fixedQuote: Quote | null = null;
  if (asset.direct && amountIn === 'fiat') {
    const typed = parseAmount(input.amountText, 2);
    if (!typed) throw new UserError('Escribí cuántos pesos querés recibir.');
    const exact = await quoteSellFiat({ fiatCurrency: input.fiatCurrency, fiatAmount: typed });
    // The seller receives exactly the typed pesos; the deposit gets a few extra micro-USDT to be matched.
    const usdt = uniqueAmount('sell', 'usdt_amount', exact.usdtAmount, 9_999);
    assertUsdtLimits(usdt);
    assetAmount = toDecimal(usdt, USDT_DECIMALS);
    fixedQuote = { ...exact, usdtAmount: usdt, assetAmount };
  } else if (asset.direct) {
    const typed = parseAmount(input.amountText, USDT_DECIMALS);
    if (!typed) throw new UserError('Escribí cuánto querés vender.');
    assertUsdtLimits(typed);
    // USDT deposits are matched by amount: the typed cents plus a few micro-USDT no other open order uses.
    assetAmount = toDecimal(uniqueAmount('sell', 'usdt_amount', Math.floor(typed / 10_000) * 10_000, 9_999), USDT_DECIMALS);
  } else {
    const typed = normalizeDecimal(input.amountText, Math.min(asset.decimals, 18));
    if (!typed) throw new UserError('Escribí cuánto querés vender.');
    assetAmount = typed;
  }

  const refund = input.refundAddress?.trim() ?? '';
  if (!asset.direct && !isPlausibleAddress(asset.chain, refund)) {
    throw new UserError(`Necesitamos una dirección tuya de ${asset.chainName} para devolverte la cripto si algo falla.`);
  }

  let payout: { payoutCbu: string | null; payoutAlias: string | null; payoutHolder: string | null; payoutTaxId: string | null; payoutBankCode: string | null; payoutAccount: string | null };
  if (input.fiatCurrency === 'ARS') {
    const p = await resolveArsPayout(user, input.payout ?? '');
    payout = { payoutCbu: p.cbu, payoutAlias: p.alias, payoutHolder: p.holder, payoutTaxId: p.taxId, payoutBankCode: null, payoutAccount: null };
  } else {
    const bankCode = input.bankCode?.trim() ?? '';
    const account = (input.bankAccount ?? '').replace(/\D/g, '');
    if (!bankCode || account.length < 6) throw new UserError('Elegí tu banco y escribí tu número de cuenta.');
    payout = { payoutCbu: null, payoutAlias: null, payoutHolder: user.kycFullName, payoutTaxId: user.kycDocNumber, payoutBankCode: bankCode, payoutAccount: account };
  }

  const quote = fixedQuote ?? (await quoteSell({ fiatCurrency: input.fiatCurrency, assetAmount, assetKey: `${asset.chain}:${asset.ref}`, refundTo: asset.direct ? undefined : refund }));
  assertFiatLimits(settings, user, input.fiatCurrency, quote.fiatAmount);
  if (quote.usdtAmount < settings.minOrderUsdt) throw new UserError('El monto es muy chico. Probá con un monto mayor.');

  const id = newOrderId();
  let expiresAt = now() + settings.sellExpiryMinutes * 60_000;
  let deposit = { depositAddress: treasury as string, depositMemo: null as string | null, gatewaySwapId: null as string | null, gatewayToken: null as string | null, gatewayStatus: null as string | null };

  if (!asset.direct) {
    if (liveCrypto(user)) {
      const swap = await createSwap(
        { originChain: asset.chain, originAsset: asset.ref, destinationChain: TREASURY_ASSET.chain, destinationAsset: TREASURY_ASSET.ref, amount: assetAmount, recipient: treasury, refundTo: refund },
        id,
      ).catch(() => {
        throw new UserError('No pudimos preparar la dirección de depósito. Probá de nuevo en unos minutos.');
      });
      deposit = { depositAddress: swap.depositAddress, depositMemo: swap.depositMemo, gatewaySwapId: swap.id, gatewayToken: swap.publicToken ?? null, gatewayStatus: swap.status };
      expiresAt = Math.min(expiresAt, Date.parse(swap.expiresAt) || expiresAt);
    } else {
      deposit = { depositAddress: `dry-run-${asset.chain}-deposit`, depositMemo: null, gatewaySwapId: `dry_swap_${id}`, gatewayToken: null, gatewayStatus: 'AWAITING_DEPOSIT' };
    }
  }

  return insertOrder({
    id,
    userId: user.id,
    side: 'sell',
    status: 'awaiting_deposit',
    fiatCurrency: input.fiatCurrency,
    fiatAmount: quote.fiatAmount,
    usdtAmount: quote.usdtAmount,
    price: quote.price,
    assetChain: asset.chain,
    assetSymbol: asset.symbol,
    assetRef: asset.ref,
    assetAmount,
    walletAddress: asset.direct ? null : refund,
    ...deposit,
    ...payout,
    txHash: null,
    destTxHash: null,
    fiatRef: null,
    fiatQr: null,
    note: null,
    ...split(settings, quote),
    demo: user.demo,
    channel: input.channel ?? 'web',
    clientRef: input.clientRef ?? null,
    expiresAt,
  });
}

export function cancelOrder(order: Order, byUser: boolean): boolean {
  const from = order.side === 'buy' ? 'awaiting_payment' : 'awaiting_deposit';
  return transition(order.id, from, { status: 'cancelled' }, { type: byUser ? 'cancelled_by_user' : 'cancelled' });
}

/* ---------------------------------------------------------------- matching money that arrived */

interface OrderRow {
  id: string;
  status: string;
  user_tax_id: string | null;
  created_at: number;
}

export type MatchOutcome = 'duplicate' | 'matched' | 'late' | 'third_party' | 'unmatched';

/**
 * An ARS transfer reached the deposit account. It pays the open buy with exactly that amount;
 * when the payer's CUIT is known it must be the buyer's own (no third-party payments).
 */
export function applyInboundArs(input: {
  source: InboundSource;
  externalId: string;
  amountMinor: number;
  payerTaxId: string | null;
  payerName: string | null;
  raw: string | null;
  demo?: boolean;
}): {
  outcome: MatchOutcome;
  orderId: string | null;
  inbound: InboundPayment | null;
} {
  return transaction(() => {
    const inbound = recordInbound({
      source: input.source,
      externalId: input.externalId,
      currency: 'ARS',
      amount: input.amountMinor,
      payerName: input.payerName,
      payerRef: input.payerTaxId,
      raw: input.raw,
      demo: input.demo,
    });
    if (!inbound) return { outcome: 'duplicate' as const, orderId: null, inbound: null };

    // Real money never pays a demo order: only a simulated payment can.
    const candidates = all<OrderRow>(
      `SELECT o.id, o.status, u.kyc_tax_id AS user_tax_id, o.created_at FROM orders o JOIN users u ON u.id = o.user_id
       WHERE o.side = 'buy' AND o.fiat_currency = 'ARS' AND o.fiat_amount = ? AND (o.demo = 0 OR ? = 1)
         AND (o.status = 'awaiting_payment' OR (o.status IN ('expired', 'cancelled') AND o.expires_at > ?))
       ORDER BY CASE o.status WHEN 'awaiting_payment' THEN 0 ELSE 1 END, o.created_at ASC`,
      input.amountMinor,
      input.source === 'simulated' ? 1 : 0,
      now() - LATE_WINDOW_MS,
    );
    const byPayer = input.payerTaxId ? candidates.filter((c) => c.user_tax_id === input.payerTaxId) : candidates;
    const match = byPayer[0];

    if (!match) {
      if (candidates[0]) {
        settleInbound(inbound.id, 'review', candidates[0].id);
        addEvent(candidates[0].id, 'third_party_payment', { payerName: input.payerName, payerTaxId: input.payerTaxId });
        return { outcome: 'third_party' as const, orderId: candidates[0].id, inbound };
      }
      return { outcome: 'unmatched' as const, orderId: null, inbound };
    }

    if (match.status === 'awaiting_payment') {
      transition(match.id, 'awaiting_payment', { status: 'paid', paidAt: now() }, { type: 'paid', detail: { source: input.source, payerName: input.payerName } });
      settleInbound(inbound.id, 'matched', match.id);
      return { outcome: 'matched' as const, orderId: match.id, inbound };
    }

    transition(match.id, ['expired', 'cancelled'], { status: 'review', note: 'El pago llegó después del vencimiento.' }, { type: 'late_payment' });
    settleInbound(inbound.id, 'review', match.id);
    return { outcome: 'late' as const, orderId: match.id, inbound };
  });
}

/** A USDT transfer reached the treasury: it pays the open direct sell with exactly that amount. */
export function applyInboundUsdt(input: { source: InboundSource; txId: string; from: string; amountMicro: number; demo?: boolean }): { outcome: MatchOutcome; orderId: string | null } {
  return transaction(() => {
    const inbound = recordInbound({ source: input.source, externalId: input.txId, currency: 'USDT', amount: input.amountMicro, payerName: null, payerRef: input.from, raw: null, demo: input.demo });
    if (!inbound) return { outcome: 'duplicate' as const, orderId: null };
    const candidates = all<{ id: string; status: string }>(
      `SELECT id, status FROM orders WHERE side = 'sell' AND asset_chain = 'tron' AND asset_ref = ? AND usdt_amount = ?
         AND (demo = 0 OR ? = 1)
         AND (status = 'awaiting_deposit' OR (status IN ('expired', 'cancelled') AND expires_at > ?))
       ORDER BY CASE status WHEN 'awaiting_deposit' THEN 0 ELSE 1 END, created_at ASC`,
      env.tron.usdtContract,
      input.amountMicro,
      input.source === 'simulated' ? 1 : 0,
      now() - LATE_WINDOW_MS,
    );
    const match = candidates[0];
    if (!match) return { outcome: 'unmatched' as const, orderId: null };
    if (match.status === 'awaiting_deposit') {
      transition(match.id, 'awaiting_deposit', { status: 'received', txHash: input.txId, paidAt: now() }, { type: 'received', detail: { txId: input.txId } });
      settleInbound(inbound.id, 'matched', match.id);
      return { outcome: 'matched' as const, orderId: match.id };
    }
    transition(match.id, ['expired', 'cancelled'], { status: 'review', txHash: input.txId, note: 'Los USDT llegaron después del vencimiento.' }, { type: 'late_deposit' });
    settleInbound(inbound.id, 'review', match.id);
    return { outcome: 'late' as const, orderId: match.id };
  });
}

/**
 * The seller pastes the hash of the transfer they made (an exchange may have sent a slightly
 * different amount, so it never matched by itself). It is checked on the chain before anything.
 */
export async function claimDepositTx(user: User, orderId: string, txHashInput: string): Promise<Order> {
  const order = getUserOrder(user.id, orderId);
  if (!order || order.side !== 'sell' || order.assetChain !== 'tron' || order.assetRef !== env.tron.usdtContract) throw new UserError('No encontramos esa operación.');
  if (order.status !== 'awaiting_deposit') throw new UserError('Esta operación ya no espera un depósito.');
  const txHash = txHashInput.trim().toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]{64}$/.test(txHash)) throw new UserError('El hash de la transacción tiene 64 caracteres (números y letras de la a a la f).');
  const known = findInbound('tron', txHash);
  if (known?.orderId && known.orderId !== order.id) throw new UserError('Esa transacción ya se usó en otra operación.');

  const outcome = await transactionOutcome(txHash).catch(() => ({ state: 'unknown' as const }));
  if (outcome.state === 'pending' || outcome.state === 'unknown') throw new UserError('Todavía no vemos esa transacción confirmada. Esperá un minuto y probá de nuevo.');
  if (outcome.state === 'failed') throw new UserError('Esa transacción falló en la red. Revisala en tu billetera.');
  const treasury = treasuryAddress();
  const transfer = outcome.transfers.find((t) => t.contract === env.tron.usdtContract && t.to === treasury);
  if (!transfer) throw new UserError('Esa transacción no envía USDT a la dirección de Rampear.');

  const amount = Number(transfer.amount);
  const settings = getSettings();
  return transaction(() => {
    const inbound = known ?? recordInbound({ source: 'tron', externalId: txHash, currency: 'USDT', amount, payerName: null, payerRef: transfer.from, raw: null });
    if (!inbound) throw new UserError('Esa transacción ya se usó en otra operación.');
    if (amount === order.usdtAmount) {
      transition(order.id, 'awaiting_deposit', { status: 'received', txHash, paidAt: now() }, { type: 'received', detail: { txId: txHash, claimed: true } });
    } else if (amount >= settings.minOrderUsdt && amount <= Math.floor(order.usdtAmount * 1.1)) {
      const fiatAmount = fiatForUsdt(amount, order.price);
      transition(
        order.id,
        'awaiting_deposit',
        { status: 'received', txHash, paidAt: now(), usdtAmount: amount, assetAmount: toDecimal(amount, USDT_DECIMALS), fiatAmount, note: `Llegaron ${toDecimal(amount, USDT_DECIMALS)} USDT: te pagamos por lo recibido.` },
        { type: 'received', detail: { txId: txHash, claimed: true, adjusted: true } },
      );
    } else {
      transition(order.id, 'awaiting_deposit', { status: 'review', txHash, note: 'El monto recibido no coincide con la operación. Lo revisamos y te escribimos.' }, { type: 'amount_mismatch', detail: { amount } });
    }
    settleInbound(inbound.id, 'matched', order.id);
    return getUserOrder(user.id, order.id)!;
  });
}

/** The routed sell's swap delivered `usdtOut` to the treasury: price the payout on what arrived. */
export function settleRoutedSell(order: Order, usdtOut: string): void {
  const usdt = fromDecimal(usdtOut, USDT_DECIMALS) ?? order.usdtAmount;
  transition(order.id, 'awaiting_deposit', { status: 'received', usdtAmount: usdt, fiatAmount: fiatForUsdt(usdt, order.price), paidAt: now(), gatewayStatus: 'SUCCEEDED' }, { type: 'received', detail: { usdtOut } });
}

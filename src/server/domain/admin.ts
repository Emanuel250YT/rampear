import { randomBytes } from 'node:crypto';
import { now, transaction } from '@/server/db';
import { UserError } from '@/server/domain/errors';
import { applyInboundArs, applyInboundUsdt, settleRoutedSell } from '@/server/domain/orders';
import { toDecimal, USDT_DECIMALS } from '@/server/domain/money';
import { env } from '@/server/env';
import { sendMail } from '@/server/mail';
import { getOrder, transition, type Order } from '@/server/repos/orders';
import { audit, getInbound, recordInbound, settleInbound } from '@/server/repos/payments';
import { getUser, reviewKyc } from '@/server/repos/users';

/* Operator actions. Every one is audited, and none can move an order out of a state it is not in. */

/** An identity decision, by an operator or (actorId null) by the identity provider's result. */
export async function decideKyc(actorId: string | null, userId: string, decision: 'approved' | 'rejected', note: string | null, detail?: Record<string, unknown>): Promise<void> {
  if (getUser(userId)?.kycStatus !== 'pending') return;
  reviewKyc(userId, decision, note);
  audit(actorId, `kyc.${decision}`, userId, { note, ...detail });
  const user = getUser(userId);
  if (!user) return;
  const verified = user.accountType === 'business' ? `Verificamos los datos de ${user.kycFullName ?? 'la empresa'}.` : 'Verificamos tu identidad.';
  const text =
    decision === 'approved'
      ? `Hola ${user.name},\n\n${verified} Ya podés operar en ${env.APP_URL}/app`
      : `Hola ${user.name},\n\nNo pudimos validar los datos${note ? `: ${note}` : '.'}\nPodés corregirlos en ${env.APP_URL}/app/identidad`;
  await sendMail(user.email, decision === 'approved' ? 'Ya podés operar en Rampear' : 'Revisá tus datos en Rampear', text).catch(() => undefined);
}

/** The operator saw the transfer in the bank: the buy is paid (manual inbound record). */
export function markPaid(actorId: string, order: Order, reference: string): void {
  if (order.side !== 'buy') throw new UserError('Solo las compras se marcan como pagadas.');
  transaction(() => {
    const inbound = recordInbound({
      source: 'manual',
      externalId: reference || `manual_${order.id}_${now()}`,
      currency: order.fiatCurrency,
      amount: order.fiatAmount,
      payerName: null,
      payerRef: null,
      raw: JSON.stringify({ actorId, reference }),
    });
    if (!inbound) throw new UserError('Esa referencia ya se usó para otro pago.');
    if (!transition(order.id, ['awaiting_payment', 'expired', 'cancelled', 'review'], { status: 'paid', paidAt: now(), note: null }, { type: 'paid', detail: { manual: true, actorId, reference } })) {
      throw new UserError('La orden ya no espera un pago.');
    }
    settleInbound(inbound.id, 'matched', order.id);
  });
  audit(actorId, 'order.mark_paid', order.id, { reference });
}

/** Assigns an ARS payment that did not match by itself to a buy. */
export function assignInbound(actorId: string, inboundId: string, orderId: string): void {
  const inbound = getInbound(inboundId);
  const order = getOrder(orderId.trim().toUpperCase());
  if (!inbound || inbound.status === 'matched') throw new UserError('Ese pago ya está asignado.');
  if (!order || order.side !== 'buy') throw new UserError('No hay una compra con ese código.');
  if (inbound.demo !== order.demo) throw new UserError(inbound.demo ? 'Ese pago es de los datos demo: solo paga operaciones demo.' : 'Esa operación es demo: un pago real no puede pagarla.');
  transaction(() => {
    if (!transition(order.id, ['awaiting_payment', 'expired', 'cancelled', 'review'], { status: 'paid', paidAt: now(), note: null }, { type: 'paid', detail: { manual: true, inboundId, actorId } })) {
      throw new UserError('La orden ya no espera un pago.');
    }
    settleInbound(inbound.id, 'matched', order.id);
  });
  audit(actorId, 'inbound.assign', inbound.id, { orderId: order.id, amount: inbound.amount });
}

export function ignoreInbound(actorId: string, inboundId: string): void {
  settleInbound(inboundId, 'ignored', getInbound(inboundId)?.orderId ?? null);
  audit(actorId, 'inbound.ignore', inboundId);
}

/**
 * Puts a review order back in the queue. The operator must have confirmed that the previous send
 * or payout did not go out; otherwise this could pay twice.
 */
export function retryOrder(actorId: string, order: Order): void {
  if (order.status !== 'review') throw new UserError('Solo se reintentan operaciones en revisión.');
  const target = order.side === 'buy' ? 'paid' : 'received';
  if (!order.paidAt) throw new UserError('Esta operación nunca recibió el pago: no hay nada que reintentar.');
  if (!transition(order.id, 'review', { status: target, note: null, retryAfter: null, txHash: order.side === 'buy' ? null : order.txHash, fiatRef: order.side === 'sell' ? null : order.fiatRef }, { type: 'retry', detail: { actorId } })) {
    throw new UserError('La operación cambió mientras tanto. Recargá la página.');
  }
  audit(actorId, 'order.retry', order.id);
}

export function completeManually(actorId: string, order: Order, reference: string): void {
  if (!reference) throw new UserError('Anotá la referencia del envío o la transferencia.');
  if (!transition(order.id, ['review', 'sending', 'swapping', 'paying', 'payout_pending'], { status: 'completed', completedAt: now(), note: `Completada a mano: ${reference}` }, { type: 'completed', detail: { manual: true, reference, actorId } })) {
    throw new UserError('La operación no está en un estado que se pueda cerrar a mano.');
  }
  audit(actorId, 'order.complete_manually', order.id, { reference });
}

export function cancelByAdmin(actorId: string, order: Order, reason: string): void {
  if (!transition(order.id, ['awaiting_payment', 'awaiting_deposit', 'review', 'expired'], { status: 'cancelled', note: reason || null }, { type: 'cancelled', detail: { actorId, reason } })) {
    throw new UserError('Esta operación no se puede cancelar.');
  }
  audit(actorId, 'order.cancel', order.id, { reason });
}

/* ---------------------------------------------------------------- dry-run simulation */

export function simulateMoneyIn(actorId: string, order: Order): string {
  if (order.side === 'buy') {
    if (env.FIAT_PAYOUTS === 'live' && !order.demo) throw new UserError('Simular pagos solo está disponible en modo de prueba (FIAT_PAYOUTS=dry-run).');
    const user = getUser(order.userId);
    const result = applyInboundArs({
      source: 'simulated',
      externalId: `sim_${randomBytes(8).toString('hex')}`,
      amountMinor: order.fiatAmount,
      payerTaxId: user?.kycTaxId ?? null,
      payerName: user?.kycFullName ?? null,
      raw: JSON.stringify({ simulated: true, actorId }),
      demo: order.demo,
    });
    audit(actorId, 'order.simulate_payment', order.id, result);
    return result.outcome;
  }
  if (env.CRYPTO_SENDS === 'live' && !order.demo) throw new UserError('Simular depósitos solo está disponible en modo de prueba (CRYPTO_SENDS=dry-run).');
  if (order.gatewaySwapId) {
    settleRoutedSell(order, toDecimal(order.usdtAmount, USDT_DECIMALS));
    audit(actorId, 'order.simulate_deposit', order.id, { routed: true });
    return 'matched';
  }
  const result = applyInboundUsdt({ source: 'simulated', txId: `dry_${randomBytes(32).toString('hex')}`, from: 'simulated', amountMicro: order.usdtAmount, demo: order.demo });
  audit(actorId, 'order.simulate_deposit', order.id, result);
  return result.outcome;
}

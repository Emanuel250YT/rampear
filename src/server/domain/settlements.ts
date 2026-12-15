import { randomBytes } from 'node:crypto';
import { digitsOnly, isValidCbu, isValidCuit } from '@/server/domain/argentina';
import { UserError } from '@/server/domain/errors';
import { env } from '@/server/env';
import { fiatRail, FiatRailError } from '@/server/integrations/fiat-rail';
import { isTronAddress, sendUsdtFromTreasury } from '@/server/integrations/tron';
import { audit } from '@/server/repos/payments';
import { getSettings } from '@/server/repos/settings';
import { claimEarnings, getSettlement, releaseSettlement, updateSettlement, type Settlement, type SettlementCurrency } from '@/server/repos/settlements';

/*
 * Pays the owner the margin of every completed order not paid yet, in USDT (from the treasury to
 * the owner's Tron address) or in pesos (a transfer from the ARS account to the owner's CBU/CVU).
 * Dry-run modes record the settlement without moving money, like every other payout.
 */

function destinationProblem(currency: SettlementCurrency): string | null {
  const s = getSettings();
  if (currency === 'USDT') return isTronAddress(s.ownerUsdtAddress) ? null : 'Cargá tu dirección de USDT en Tron en Ajustes.';
  if (!isValidCbu(s.ownerCbu)) return 'Cargá el CBU o CVU donde querés recibir los pesos en Ajustes.';
  if (!s.ownerName.trim() || !isValidCuit(s.ownerCuit)) return 'Cargá el titular y el CUIT de esa cuenta en Ajustes.';
  return null;
}

export async function settleEarnings(actorId: string, currency: SettlementCurrency): Promise<Settlement> {
  const problem = destinationProblem(currency);
  if (problem) throw new UserError(problem);
  const s = getSettings();
  const destination = currency === 'USDT' ? s.ownerUsdtAddress : digitsOnly(s.ownerCbu);
  const settlement = claimEarnings({ currency, destination, actorId });
  if (!settlement) throw new UserError('No hay ganancias para liquidar.');
  audit(actorId, 'settlement.created', settlement.id, { currency, amount: settlement.amount, orders: settlement.ordersCount });

  if (settlement.amount <= 0) {
    updateSettlement(settlement.id, { status: 'sent', note: 'Sin monto para enviar.' });
    return getSettlement(settlement.id)!;
  }

  if (currency === 'USDT') {
    if (env.CRYPTO_SENDS !== 'live') {
      updateSettlement(settlement.id, { status: 'sent', reference: `dry_${randomBytes(8).toString('hex')}` });
      return getSettlement(settlement.id)!;
    }
    const sent = { txId: null as string | null };
    try {
      await sendUsdtFromTreasury(destination, settlement.amount, (txId) => {
        sent.txId = txId;
        updateSettlement(settlement.id, { status: 'sending', reference: txId });
      });
      updateSettlement(settlement.id, { status: 'sent' });
    } catch (error) {
      if (sent.txId) {
        // Signed and maybe broadcast: someone has to check the chain before anything is retried.
        updateSettlement(settlement.id, { status: 'review', note: `El envío quedó sin respuesta clara: ${String(error)}` });
      } else {
        releaseSettlement(settlement.id);
        updateSettlement(settlement.id, { status: 'failed', note: String(error) });
      }
    }
    return getSettlement(settlement.id)!;
  }

  if (env.FIAT_PAYOUTS !== 'live') {
    updateSettlement(settlement.id, { status: 'sent', reference: `dry_tx_${randomBytes(6).toString('hex')}` });
    return getSettlement(settlement.id)!;
  }
  try {
    const request = await fiatRail.createTransfer({
      accountId: env.FIAT_RAIL_ARS_ACCOUNT_ID!,
      amountMinor: settlement.amount,
      toCbu: destination,
      toName: s.ownerName.trim(),
      toCuit: digitsOnly(s.ownerCuit),
      concept: `Rampear ganancias ${settlement.id}`,
      externalId: settlement.id,
    });
    updateSettlement(settlement.id, { status: 'sent', reference: request.id });
  } catch (error) {
    if (error instanceof FiatRailError && error.status >= 400 && error.status < 500) {
      releaseSettlement(settlement.id);
      updateSettlement(settlement.id, { status: 'failed', note: error.message });
    } else {
      updateSettlement(settlement.id, { status: 'review', note: `La transferencia quedó sin respuesta clara: ${String(error)}` });
    }
  }
  return getSettlement(settlement.id)!;
}

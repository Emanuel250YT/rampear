import { randomBytes } from 'node:crypto';
import { all, now, one, run, transaction } from '@/server/db';

/*
 * The owner's earnings: the margin of every completed ARS order, paid out in settlements. A
 * settlement claims the unsettled orders first (orders.settlement_id) and only then moves money,
 * so an order's margin is never paid twice.
 */

export type SettlementCurrency = 'USDT' | 'ARS';
export type SettlementStatus = 'sending' | 'sent' | 'failed' | 'review';

export interface Settlement {
  id: string;
  currency: SettlementCurrency;
  /** Micro-USDT or ARS centavos, in `currency`. */
  amount: number;
  /** The margin it pays, in ARS centavos. */
  margin: number;
  ordersCount: number;
  destination: string;
  status: SettlementStatus;
  reference: string | null;
  note: string | null;
  actorId: string | null;
  createdAt: number;
  updatedAt: number;
}

interface SettlementRow {
  id: string;
  currency: SettlementCurrency;
  amount: number;
  margin: number;
  orders_count: number;
  destination: string;
  status: SettlementStatus;
  reference: string | null;
  note: string | null;
  actor_id: string | null;
  created_at: number;
  updated_at: number;
}

function toSettlement(row: SettlementRow): Settlement {
  return {
    id: row.id,
    currency: row.currency,
    amount: row.amount,
    margin: row.margin,
    ordersCount: row.orders_count,
    destination: row.destination,
    status: row.status,
    reference: row.reference,
    note: row.note,
    actorId: row.actor_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface EarningsTotals {
  orders: number;
  volume: number;
  feeGateway: number;
  feeWeekly: number;
  margin: number;
  marginUsdt: number;
}

const TOTALS = `COUNT(*) AS orders, COALESCE(SUM(fiat_amount), 0) AS volume, COALESCE(SUM(fee_gateway), 0) AS feeGateway,
  COALESCE(SUM(fee_weekly), 0) AS feeWeekly, COALESCE(SUM(margin), 0) AS margin,
  COALESCE(SUM(margin_usdt), 0) AS marginUsdt`;

/** Completed, priced orders whose margin has not been paid out yet. */
export function unsettledEarnings(): EarningsTotals {
  return one<EarningsTotals>(`SELECT ${TOTALS} FROM orders WHERE status = 'completed' AND margin IS NOT NULL AND demo = 0 AND settlement_id IS NULL`)!;
}

/** Priced orders completed in [from, to). */
export function earningsBetween(from: number, to: number): EarningsTotals {
  return one<EarningsTotals>(`SELECT ${TOTALS} FROM orders WHERE status = 'completed' AND margin IS NOT NULL AND demo = 0 AND completed_at >= ? AND completed_at < ?`, from, to)!;
}

/** Claims every unsettled order for a new settlement; null when there is nothing to pay. */
export function claimEarnings(input: { currency: SettlementCurrency; destination: string; actorId: string | null }): Settlement | null {
  return transaction(() => {
    const id = `ST-${randomBytes(5).toString('hex').toUpperCase()}`;
    const claimed = run(`UPDATE orders SET settlement_id = ? WHERE status = 'completed' AND margin IS NOT NULL AND demo = 0 AND settlement_id IS NULL`, id).changes;
    if (!claimed) return null;
    const totals = one<{ margin: number; marginUsdt: number }>(`SELECT SUM(margin) AS margin, SUM(margin_usdt) AS marginUsdt FROM orders WHERE settlement_id = ?`, id)!;
    const t = now();
    run(
      `INSERT INTO settlements (id, currency, amount, margin, orders_count, destination, status, actor_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'sending', ?, ?, ?)`,
      id,
      input.currency,
      input.currency === 'USDT' ? totals.marginUsdt : totals.margin,
      totals.margin,
      claimed,
      input.destination,
      input.actorId,
      t,
      t,
    );
    return getSettlement(id);
  });
}

export function updateSettlement(id: string, patch: { status: SettlementStatus; reference?: string | null; note?: string | null }): void {
  run(
    `UPDATE settlements SET status = ?, reference = COALESCE(?, reference), note = ?, updated_at = ? WHERE id = ?`,
    patch.status,
    patch.reference ?? null,
    patch.note ?? null,
    now(),
    id,
  );
}

/** Gives a settlement's orders back, after a payout that certainly did not leave. */
export function releaseSettlement(id: string): void {
  run('UPDATE orders SET settlement_id = NULL WHERE settlement_id = ?', id);
}

export function getSettlement(id: string): Settlement | null {
  const row = one<SettlementRow>('SELECT * FROM settlements WHERE id = ?', id);
  return row ? toSettlement(row) : null;
}

export function listSettlements(limit = 50): Settlement[] {
  return all<SettlementRow>('SELECT * FROM settlements ORDER BY created_at DESC LIMIT ?', limit).map(toSettlement);
}

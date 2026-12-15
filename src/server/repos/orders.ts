import { randomBytes } from 'node:crypto';
import { all, now, one, run, type Params } from '@/server/db';

export type OrderSide = 'buy' | 'sell';
export type FiatCurrency = 'ARS' | 'BOB';

/*
 * Buy:  awaiting_payment -> paid -> sending -> (swapping) -> completed
 * Sell: awaiting_deposit -> received -> paying -> payout_pending -> completed
 * Either side may end in expired, cancelled, or review (a person must look before money moves again).
 */
export type OrderStatus =
  | 'awaiting_payment'
  | 'paid'
  | 'sending'
  | 'swapping'
  | 'awaiting_deposit'
  | 'received'
  | 'paying'
  | 'payout_pending'
  | 'completed'
  | 'expired'
  | 'cancelled'
  | 'review';

export const OPEN_STATUSES: OrderStatus[] = ['awaiting_payment', 'awaiting_deposit'];
export const FINAL_STATUSES: OrderStatus[] = ['completed', 'expired', 'cancelled'];

export interface Order {
  id: string;
  userId: string;
  side: OrderSide;
  status: OrderStatus;
  fiatCurrency: FiatCurrency;
  fiatAmount: number;
  usdtAmount: number;
  price: number;
  assetChain: string;
  assetSymbol: string;
  /** What the gateway calls the asset: its contract, or "native". */
  assetRef: string;
  assetAmount: string;
  walletAddress: string | null;
  depositAddress: string | null;
  depositMemo: string | null;
  payoutCbu: string | null;
  payoutAlias: string | null;
  payoutHolder: string | null;
  payoutTaxId: string | null;
  payoutBankCode: string | null;
  payoutAccount: string | null;
  gatewaySwapId: string | null;
  gatewayToken: string | null;
  gatewayStatus: string | null;
  txHash: string | null;
  destTxHash: string | null;
  fiatRef: string | null;
  fiatQr: string | null;
  note: string | null;
  /** Market rate the ARS price came from, and the split of the total (ARS centavos); null on BOB. */
  refRate: number | null;
  feeGateway: number | null;
  feeWeekly: number | null;
  margin: number | null;
  marginUsdt: number | null;
  settlementId: string | null;
  /** Loaded with the operator's demo data: never moves real money and never counts as earnings. */
  demo: boolean;
  /** Where the order was created: the web app or the public API. */
  channel: 'web' | 'api';
  /** The integrator's own reference for an API order, unique per account. */
  clientRef: string | null;
  retryAfter: number | null;
  expiresAt: number;
  paidAt: number | null;
  completedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface OrderEvent {
  id: number;
  orderId: string;
  type: string;
  detail: string | null;
  createdAt: number;
}

const camel = (key: string) => key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

function toOrder(row: Record<string, unknown>): Order {
  const order: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) order[camel(k)] = v;
  order.demo = row.demo === 1;
  return order as unknown as Order;
}

/** Short, unguessable order ids that read well in a transfer concept: "RP-7K3M9Q2X". */
export function newOrderId(): string {
  const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  const bytes = randomBytes(8);
  return `RP-${[...bytes].map((b) => alphabet[b % alphabet.length]).join('')}`;
}

export type NewOrder = Omit<Order, 'createdAt' | 'updatedAt' | 'paidAt' | 'completedAt' | 'retryAfter' | 'settlementId' | 'demo' | 'channel' | 'clientRef'> &
  Partial<Pick<Order, 'paidAt' | 'completedAt' | 'demo' | 'channel' | 'clientRef' | 'createdAt'>>;

export function insertOrder(order: NewOrder): Order {
  const t = order.createdAt ?? now();
  const row: Record<string, unknown> = { ...order, demo: order.demo ? 1 : 0, createdAt: t, updatedAt: t };
  const keys = Object.keys(row);
  run(
    `INSERT INTO orders (${keys.map(snake).join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`,
    ...(keys.map((k) => (row[k] === undefined ? null : row[k])) as Params),
  );
  addEvent(order.id, 'created');
  return getOrder(order.id)!;
}

export function getOrder(id: string): Order | null {
  const row = one<Record<string, unknown>>('SELECT * FROM orders WHERE id = ?', id);
  return row ? toOrder(row) : null;
}

export function getUserOrderByRef(userId: string, clientRef: string): Order | null {
  const row = one<Record<string, unknown>>('SELECT * FROM orders WHERE user_id = ? AND client_ref = ?', userId, clientRef);
  return row ? toOrder(row) : null;
}

export function getUserOrder(userId: string, id: string): Order | null {
  const row = one<Record<string, unknown>>('SELECT * FROM orders WHERE id = ? AND user_id = ?', id, userId);
  return row ? toOrder(row) : null;
}

export function listOrders(filter: { userId?: string; status?: OrderStatus[]; side?: OrderSide; query?: string; limit?: number }): Order[] {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (filter.userId) {
    where.push('user_id = ?');
    params.push(filter.userId);
  }
  if (filter.status?.length) {
    where.push(`status IN (${filter.status.map(() => '?').join(', ')})`);
    params.push(...filter.status);
  }
  if (filter.side) {
    where.push('side = ?');
    params.push(filter.side);
  }
  if (filter.query) {
    where.push('(id LIKE ? OR tx_hash LIKE ? OR wallet_address LIKE ? OR payout_alias LIKE ? OR fiat_ref LIKE ?)');
    const q = `%${filter.query}%`;
    params.push(q, q, q, q, q);
  }
  const sql = `SELECT * FROM orders ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC LIMIT ?`;
  return all<Record<string, unknown>>(sql, ...params, filter.limit ?? 50).map(toOrder);
}

/** Orders the worker acts on, oldest first, skipping ones waiting out a retry delay. */
export function ordersInStatus(status: OrderStatus, side?: OrderSide): Order[] {
  const sql = `SELECT * FROM orders WHERE status = ? ${side ? 'AND side = ?' : ''}
    AND (retry_after IS NULL OR retry_after <= ?) ORDER BY created_at ASC LIMIT 50`;
  const params: Params = side ? [status, side, now()] : [status, now()];
  return all<Record<string, unknown>>(sql, ...params).map(toOrder);
}

type OrderPatch = Partial<Omit<Order, 'id' | 'userId' | 'side' | 'createdAt'>>;

/**
 * Moves an order from one status to another only if it is still in `from`, so two actors (the
 * worker and an admin, two webhook deliveries) can never both act on it. Returns whether it moved.
 */
export function transition(id: string, from: OrderStatus | OrderStatus[], patch: OrderPatch & { status?: OrderStatus }, event?: { type: string; detail?: unknown }): boolean {
  const fromList = Array.isArray(from) ? from : [from];
  const fields: Record<string, unknown> = { ...patch, updatedAt: now() };
  const keys = Object.keys(fields);
  const result = run(
    `UPDATE orders SET ${keys.map((k) => `${snake(k)} = ?`).join(', ')} WHERE id = ? AND status IN (${fromList.map(() => '?').join(', ')})`,
    ...(keys.map((k) => (fields[k] === undefined ? null : fields[k])) as Params),
    id,
    ...fromList,
  );
  if (result.changes === 1 && event) addEvent(id, event.type, event.detail);
  return result.changes === 1;
}

/** Updates fields without a status guard (notes, gateway status mirrors). */
export function patchOrder(id: string, patch: Omit<OrderPatch, 'status'>): void {
  const fields: Record<string, unknown> = { ...patch, updatedAt: now() };
  const keys = Object.keys(fields);
  run(`UPDATE orders SET ${keys.map((k) => `${snake(k)} = ?`).join(', ')} WHERE id = ?`, ...(keys.map((k) => (fields[k] === undefined ? null : fields[k])) as Params), id);
}

export function addEvent(orderId: string, type: string, detail?: unknown): void {
  run(
    'INSERT INTO order_events (order_id, type, detail, created_at) VALUES (?, ?, ?, ?)',
    orderId,
    type,
    detail === undefined ? null : typeof detail === 'string' ? detail : JSON.stringify(detail),
    now(),
  );
}

export function listEvents(orderId: string): OrderEvent[] {
  return all<{ id: number; order_id: string; type: string; detail: string | null; created_at: number }>(
    'SELECT * FROM order_events WHERE order_id = ? ORDER BY id ASC',
    orderId,
  ).map((r) => ({ id: r.id, orderId: r.order_id, type: r.type, detail: r.detail, createdAt: r.created_at }));
}

/** Fiat the user has committed today (open or settled orders), for the daily limit. */
export function fiatUsedToday(userId: string, currency: FiatCurrency): number {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return (
    one<{ total: number | null }>(
      `SELECT SUM(fiat_amount) AS total FROM orders WHERE user_id = ? AND fiat_currency = ? AND created_at >= ?
       AND status NOT IN ('expired', 'cancelled')`,
      userId,
      currency,
      start.getTime(),
    )?.total ?? 0
  );
}

export function countByStatus(): Record<string, number> {
  const rows = all<{ status: string; n: number }>('SELECT status, COUNT(*) AS n FROM orders GROUP BY status');
  return Object.fromEntries(rows.map((r) => [r.status, r.n]));
}

/** Amounts already used by open orders, so a new order can get a unique one. */
export function openAmounts(side: OrderSide, column: 'fiat_amount' | 'usdt_amount', from: number, to: number): Set<number> {
  const rows = all<{ v: number }>(
    `SELECT ${column} AS v FROM orders WHERE side = ? AND status IN ('awaiting_payment', 'awaiting_deposit') AND ${column} BETWEEN ? AND ?`,
    side,
    from,
    to,
  );
  return new Set(rows.map((r) => r.v));
}

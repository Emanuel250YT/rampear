import { randomUUID } from 'node:crypto';
import { all, now, one, run } from '@/server/db';

/** Money that arrived: an ARS transfer (webhook), a USDT transfer to the treasury, or a manual entry. */
export type InboundSource = 'fiat' | 'tron' | 'manual' | 'simulated';
export type InboundStatus = 'matched' | 'unmatched' | 'review' | 'ignored';

export interface InboundPayment {
  id: string;
  source: InboundSource;
  externalId: string;
  currency: string;
  /** Minor units of `currency` (centavos, or micro-USDT). */
  amount: number;
  payerName: string | null;
  /** CUIT of the paying account (ARS) or the sending address (USDT). */
  payerRef: string | null;
  orderId: string | null;
  status: InboundStatus;
  raw: string | null;
  /** Part of the operator's demo data. */
  demo: boolean;
  createdAt: number;
}

interface Row {
  id: string;
  source: InboundSource;
  external_id: string;
  currency: string;
  amount: number;
  payer_name: string | null;
  payer_ref: string | null;
  order_id: string | null;
  status: InboundStatus;
  raw: string | null;
  demo: number;
  created_at: number;
}

const toPayment = (r: Row): InboundPayment => ({
  id: r.id,
  source: r.source,
  externalId: r.external_id,
  currency: r.currency,
  amount: r.amount,
  payerName: r.payer_name,
  payerRef: r.payer_ref,
  orderId: r.order_id,
  status: r.status,
  raw: r.raw,
  demo: r.demo === 1,
  createdAt: r.created_at,
});

/** Inserts once per (source, externalId); returns null when it was already recorded. */
export function recordInbound(
  input: Omit<InboundPayment, 'id' | 'createdAt' | 'status' | 'orderId' | 'demo'> & { demo?: boolean; createdAt?: number },
): InboundPayment | null {
  const id = randomUUID();
  const result = run(
    `INSERT INTO inbound_payments (id, source, external_id, currency, amount, payer_name, payer_ref, status, raw, demo, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'unmatched', ?, ?, ?) ON CONFLICT(source, external_id) DO NOTHING`,
    id,
    input.source,
    input.externalId,
    input.currency,
    input.amount,
    input.payerName,
    input.payerRef,
    input.raw,
    input.demo ? 1 : 0,
    input.createdAt ?? now(),
  );
  return result.changes === 1 ? getInbound(id) : null;
}

export function getInbound(id: string): InboundPayment | null {
  const row = one<Row>('SELECT * FROM inbound_payments WHERE id = ?', id);
  return row ? toPayment(row) : null;
}

export function findInbound(source: InboundSource, externalId: string): InboundPayment | null {
  const row = one<Row>('SELECT * FROM inbound_payments WHERE source = ? AND external_id = ?', source, externalId);
  return row ? toPayment(row) : null;
}

export function settleInbound(id: string, status: InboundStatus, orderId: string | null): void {
  run('UPDATE inbound_payments SET status = ?, order_id = ? WHERE id = ?', status, orderId, id);
}

export function listInbound(filter: { status?: InboundStatus[]; orderId?: string; limit?: number }): InboundPayment[] {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (filter.status?.length) {
    where.push(`status IN (${filter.status.map(() => '?').join(', ')})`);
    params.push(...filter.status);
  }
  if (filter.orderId) {
    where.push('order_id = ?');
    params.push(filter.orderId);
  }
  return all<Row>(
    `SELECT * FROM inbound_payments ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC LIMIT ?`,
    ...params,
    filter.limit ?? 100,
  ).map(toPayment);
}

export function logWebhook(input: { source: string; signatureOk: boolean; headers: Record<string, string>; body: string; outcome: string; detail?: string }): void {
  run(
    `INSERT INTO webhook_deliveries (source, signature_ok, headers, body, outcome, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    input.source,
    input.signatureOk ? 1 : 0,
    JSON.stringify(input.headers),
    input.body.slice(0, 20_000),
    input.outcome,
    input.detail ?? null,
    now(),
  );
}

export interface WebhookDelivery {
  id: number;
  source: string;
  signatureOk: boolean;
  headers: string;
  body: string;
  outcome: string;
  detail: string | null;
  createdAt: number;
}

export function listWebhooks(limit = 100): WebhookDelivery[] {
  return all<{ id: number; source: string; signature_ok: number; headers: string; body: string; outcome: string; detail: string | null; created_at: number }>(
    'SELECT * FROM webhook_deliveries ORDER BY id DESC LIMIT ?',
    limit,
  ).map((r) => ({ id: r.id, source: r.source, signatureOk: r.signature_ok === 1, headers: r.headers, body: r.body, outcome: r.outcome, detail: r.detail, createdAt: r.created_at }));
}

export function audit(actorId: string | null, action: string, target: string | null, detail?: unknown): void {
  run(
    'INSERT INTO audit_log (actor_id, action, target, detail, created_at) VALUES (?, ?, ?, ?, ?)',
    actorId,
    action,
    target,
    detail === undefined ? null : JSON.stringify(detail),
    now(),
  );
}

import { createHmac, timingSafeEqual } from 'node:crypto';
import { digitsOnly } from '@/server/domain/argentina';

/*
 * PSP movement webhooks (the payments provider's dashboard). When a secret is set, each delivery
 * carries an HMAC-SHA256 of the raw body in X-Webhook-Signature (alias X-Signature).
 * The exact payload is not documented, so the parser below looks for the fields by several names
 * and every delivery is stored raw (webhook_deliveries) to adjust it after the first real one.
 */

export const SIGNATURE_HEADERS = ['x-webhook-signature', 'x-signature'];

function safeEqual(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Accepts the signature as hex or base64, bare or as "sha256=<sig>", or Stripe-style
 * "t=<ts>,v1=<sig>" (then signed over "<ts>.<body>").
 */
export function verifySignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const candidates: { payload: string; sig: string }[] = [];
  const value = header.trim();
  if (value.includes('v1=')) {
    const parts = Object.fromEntries(value.split(',').map((p) => p.trim().split('=') as [string, string]));
    if (parts.v1) candidates.push({ payload: parts.t ? `${parts.t}.${rawBody}` : rawBody, sig: parts.v1 }, { payload: rawBody, sig: parts.v1 });
  } else {
    candidates.push({ payload: rawBody, sig: value.replace(/^sha256=/i, '') });
  }
  for (const { payload, sig } of candidates) {
    const digest = createHmac('sha256', secret).update(payload, 'utf8').digest();
    if (/^[0-9a-f]+$/i.test(sig) && safeEqual(Buffer.from(sig, 'hex'), digest)) return true;
    try {
      if (safeEqual(Buffer.from(sig, 'base64'), digest)) return true;
    } catch {
      /* not base64 */
    }
  }
  return false;
}

export interface Movement {
  /** INBOUND money arrived on our account; OUTBOUND left it (a payout); FEE a charge. */
  direction: 'INBOUND' | 'OUTBOUND' | 'FEE' | null;
  /** Centavos, always positive. */
  amountMinor: number | null;
  externalId: string | null;
  movementId: string | null;
  status: string | null;
  counterpartyName: string | null;
  counterpartyCuit: string | null;
  counterpartyAccount: string | null;
  concept: string | null;
  accountId: string | null;
  eventType: string | null;
}

type Json = Record<string, unknown>;

/** Every scalar in the payload by lower-cased key, nearest to the root first. */
function flatten(value: unknown, out = new Map<string, unknown>(), depth = 0): Map<string, unknown> {
  if (!value || typeof value !== 'object' || depth > 4) return out;
  const entries = Object.entries(value as Json);
  for (const [k, v] of entries) {
    if (v === null || typeof v !== 'object') {
      const key = k.toLowerCase();
      if (!out.has(key)) out.set(key, v);
    }
  }
  for (const [, v] of entries) if (v && typeof v === 'object') flatten(v, out, depth + 1);
  return out;
}

function pick(map: Map<string, unknown>, names: string[]): unknown {
  for (const n of names) {
    const v = map.get(n.toLowerCase());
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return null;
}

const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

function toMinor(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[^\d.,-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  return Math.round(Math.abs(n) * 100);
}

export function parseMovement(payload: unknown): Movement {
  const map = flatten(payload);
  const rawDirection = str(pick(map, ['direction', 'direccion', 'tipo', 'type', 'movementType', 'kind']))?.toUpperCase() ?? null;
  const amountRaw = pick(map, ['amount', 'monto', 'importe', 'value']);
  let direction: Movement['direction'] = null;
  if (rawDirection) {
    if (/IN|CREDIT|INGRESO|ENTRANTE|RECIB|DEPOSIT/.test(rawDirection) && !/OUTBOUND/.test(rawDirection)) direction = 'INBOUND';
    if (/OUT|DEBIT|EGRESO|SALIENTE|ENVIAD|TRANSFER_OUT|PAYOUT/.test(rawDirection)) direction = 'OUTBOUND';
    if (/FEE|COMISION/.test(rawDirection)) direction = 'FEE';
  }
  if (!direction && typeof amountRaw === 'number') direction = amountRaw < 0 ? 'OUTBOUND' : null;

  const cuit = str(pick(map, ['counterpartyCuit', 'counterpartyCUIT', 'counterpartyTaxId', 'originCuit', 'cuitOrigen', 'fromCuit', 'fromCUIT', 'senderCuit', 'payerCuit', 'cuit', 'cuil', 'taxId']));
  const cuitDigits = cuit ? digitsOnly(cuit) : '';

  return {
    direction,
    amountMinor: toMinor(amountRaw),
    externalId: str(pick(map, ['externalID', 'externalId', 'external_id', 'reference'])),
    movementId: str(pick(map, ['movementId', 'transactionId', 'coelsaId', 'id', 'uuid'])),
    status: str(pick(map, ['status', 'estado']))?.toUpperCase() ?? null,
    counterpartyName: str(pick(map, ['counterpartyName', 'originName', 'nombreOrigen', 'fromName', 'senderName', 'payerName', 'ordenante', 'titular', 'name', 'nombre'])),
    counterpartyCuit: cuitDigits.length === 11 ? cuitDigits : null,
    counterpartyAccount: str(pick(map, ['counterpartyCvu', 'counterpartyCbu', 'originCvu', 'originCbu', 'fromCvu', 'fromCbu', 'cvuOrigen', 'cbuOrigen', 'origen'])),
    concept: str(pick(map, ['concept', 'concepto', 'description', 'descripcion', 'reference'])),
    accountId: str(pick(map, ['accountId', 'cuentaId', 'account_id'])),
    eventType: str(pick(map, ['event', 'eventType', 'topic'])),
  };
}

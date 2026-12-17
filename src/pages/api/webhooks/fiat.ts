import { createHash } from 'node:crypto';
import type { APIRoute } from 'astro';
import { applyInboundArs } from '@/server/domain/orders';
import { env } from '@/server/env';
import { json } from '@/server/http';
import { parseMovement, verifySignature } from '@/server/integrations/fiat-rail-webhook';
import { logWebhook } from '@/server/repos/payments';
import { getOrder, patchOrder } from '@/server/repos/orders';

export const prerender = false;

/*
 * The fiat rail's movement notifications. Configure the URL (APP_URL/api/webhooks/fiat) and the
 * HMAC secret on the provider's side, the secret in FIAT_RAIL_WEBHOOK_SECRET and the header names in
 * FIAT_RAIL_SIGNATURE_HEADERS. Every delivery is logged raw for /admin/webhooks.
 * Inbound ARS movements pay buy orders; outbound ones only nudge payouts (the worker confirms
 * them with the status endpoint, the source of truth).
 */
export const POST: APIRoute = async ({ request }) => {
  const raw = await request.text();
  const headers: Record<string, string> = {};
  for (const [k, v] of request.headers) if (!/authorization|cookie/i.test(k)) headers[k] = v;

  const signature = env.FIAT_RAIL_SIGNATURE_HEADERS.map((h) => request.headers.get(h)).find(Boolean) ?? null;
  let signatureOk = false;
  if (env.FIAT_RAIL_WEBHOOK_SECRET) signatureOk = verifySignature(raw, signature, env.FIAT_RAIL_WEBHOOK_SECRET);
  else if (!env.isProduction) signatureOk = true; // development without a secret: accepted, and logged as such

  if (!signatureOk) {
    logWebhook({ source: 'fiat', signatureOk: false, headers, body: raw, outcome: 'rejected', detail: env.FIAT_RAIL_WEBHOOK_SECRET ? 'bad signature' : 'no secret configured' });
    return json({ error: 'invalid signature' }, 401);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    logWebhook({ source: 'fiat', signatureOk, headers, body: raw, outcome: 'ignored', detail: 'not JSON' });
    return json({ ok: true });
  }

  const movement = parseMovement(payload);
  const accountMismatch = movement.accountId && env.FIAT_RAIL_ARS_ACCOUNT_ID && movement.accountId !== env.FIAT_RAIL_ARS_ACCOUNT_ID;

  if (movement.direction === 'INBOUND' && movement.amountMinor && !accountMismatch) {
    const externalId = movement.movementId ?? createHash('sha256').update(raw).digest('hex');
    const result = applyInboundArs({
      source: 'fiat',
      externalId,
      amountMinor: movement.amountMinor,
      payerTaxId: movement.counterpartyCuit,
      payerName: movement.counterpartyName,
      raw,
    });
    logWebhook({ source: 'fiat', signatureOk, headers, body: raw, outcome: result.outcome, detail: result.orderId ?? undefined });
    return json({ ok: true });
  }

  if (movement.direction === 'OUTBOUND' && movement.externalId) {
    const order = getOrder(movement.externalId);
    if (order && order.status === 'payout_pending') patchOrder(order.id, { retryAfter: null });
    logWebhook({ source: 'fiat', signatureOk, headers, body: raw, outcome: 'outbound', detail: order ? order.id : 'no order' });
    return json({ ok: true });
  }

  logWebhook({
    source: 'fiat',
    signatureOk,
    headers,
    body: raw,
    outcome: 'ignored',
    detail: accountMismatch ? 'other account' : `direction=${movement.direction ?? 'unknown'} amount=${movement.amountMinor ?? 'unknown'}`,
  });
  return json({ ok: true });
};

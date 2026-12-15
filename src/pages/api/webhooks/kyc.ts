import type { APIRoute } from 'astro';
import { syncIdentityCheck } from '@/server/domain/kyc';
import { env } from '@/server/env';
import { json } from '@/server/http';
import { verifyWebhook } from '@/server/integrations/id-check';
import { logWebhook } from '@/server/repos/payments';
import { findUserByKycSession } from '@/server/repos/users';

export const prerender = false;

/*
 * KYC identity-check notifications. Configure APP_URL/api/webhooks/kyc and copy its secret
 * (the identity provider's dashboard > Developers > Webhooks) into KYC_WEBHOOK_SECRET. A notification only says
 * which session changed: the result is always read back from KYC's decision endpoint, so even a
 * forged delivery could not approve anyone. Every delivery is logged for /admin/webhooks.
 */
/** The log keeps the envelope only: the decision carries the person's document data. */
function envelope(raw: string): string {
  try {
    const p = JSON.parse(raw) as Record<string, unknown>;
    const keep = ['event_id', 'webhook_type', 'session_id', 'status', 'environment', 'created_at', 'timestamp', 'workflow_id'];
    return JSON.stringify(Object.fromEntries(keep.filter((k) => k in p).map((k) => [k, p[k]])));
  } catch {
    return raw.slice(0, 200);
  }
}

export const POST: APIRoute = async ({ request }) => {
  const raw = await request.text();
  const body = envelope(raw);
  const headers: Record<string, string> = {};
  for (const [k, v] of request.headers) if (!/authorization|cookie/i.test(k)) headers[k] = v;

  let signatureOk = false;
  let detail = 'no secret configured';
  if (env.KYC_WEBHOOK_SECRET) {
    const check = verifyWebhook(raw, request.headers, env.KYC_WEBHOOK_SECRET);
    signatureOk = check.ok;
    detail = check.ok ? `signed (${check.via})` : check.reason;
  } else if (!env.isProduction) {
    signatureOk = true; // development without a secret: accepted, and logged as such
  }
  if (!signatureOk) {
    logWebhook({ source: 'kyc', signatureOk: false, headers, body, outcome: 'rejected', detail });
    return json({ error: 'invalid signature' }, 401);
  }

  let payload: { session_id?: unknown; webhook_type?: unknown } = {};
  try {
    payload = JSON.parse(raw) as typeof payload;
  } catch {
    logWebhook({ source: 'kyc', signatureOk, headers, body, outcome: 'ignored', detail: 'not JSON' });
    return json({ ok: true });
  }

  const sessionId = typeof payload.session_id === 'string' ? payload.session_id : '';
  const user = sessionId ? findUserByKycSession(sessionId) : null;
  if (!user) {
    logWebhook({ source: 'kyc', signatureOk, headers, body, outcome: 'ignored', detail: sessionId ? 'unknown session' : 'no session_id' });
    return json({ ok: true });
  }

  try {
    const outcome = await syncIdentityCheck(user.id);
    logWebhook({ source: 'kyc', signatureOk, headers, body, outcome: `kyc.${outcome}`, detail: user.id });
    return json({ ok: true });
  } catch (error) {
    // KYC retries on 5xx, and the worker asks again anyway.
    logWebhook({ source: 'kyc', signatureOk, headers, body, outcome: 'error', detail: error instanceof Error ? error.message.slice(0, 200) : 'error' });
    return json({ error: 'try again' }, 503);
  }
};

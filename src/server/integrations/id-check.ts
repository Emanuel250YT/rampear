import { createHmac, timingSafeEqual } from 'node:crypto';
import { env, required } from '@/server/env';

/*
 * The identity provider's client (KYC_API_URL, API v3). Server side only: the API key never reaches
 * the browser. A session is the provider's hosted page where the user scans their document and takes a
 * selfie; we send them there and read the result back with the decision endpoint (the only source
 * of truth: webhooks and the return redirect only tell us when to read it).
 */

export class IdCheckError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'IdCheckError';
  }
}

/** Session statuses, exactly as KYC writes them. */
export const ID_CHECK_STATUSES = [
  'Not Started',
  'In Progress',
  'Approved',
  'Declined',
  'In Review',
  'Expired',
  'Abandoned',
  'Kyc Expired',
  'Resubmitted',
  'Awaiting User',
] as const;
export type IdCheckStatus = (typeof ID_CHECK_STATUSES)[number];

/** The provider's samples are not consistent about case ("APPROVED"): map any spelling to the documented one. */
export function normalizeStatus(value: unknown): IdCheckStatus | null {
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase().replace(/[_\s]+/g, ' ');
  return ID_CHECK_STATUSES.find((s) => s.toLowerCase() === key) ?? null;
}

export interface IdCheckSession {
  sessionId: string;
  url: string;
  status: IdCheckStatus;
}

/** What the document said, from the ID verification step. */
export interface IdCheckDocument {
  status: string | null;
  documentType: string | null;
  documentNumber: string | null;
  personalNumber: string | null;
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  dateOfBirth: string | null;
  nationality: string | null;
  issuingState: string | null;
  warnings: string[];
}

export interface IdCheckDecision {
  sessionId: string;
  status: IdCheckStatus | null;
  vendorData: string | null;
  document: IdCheckDocument | null;
}

type Json = Record<string, unknown>;

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

async function call(path: string, init: { method: 'GET' | 'POST'; body?: unknown }): Promise<Json> {
  if (!env.idCheckEnabled) throw new IdCheckError('Identity checks are not configured');
  const url = required(env.KYC_API_URL, 'KYC_API_URL').replace(/\/+$/, '');
  const keyHeader = required(env.KYC_API_KEY_HEADER, 'KYC_API_KEY_HEADER');
  let res: Response;
  try {
    res = await fetch(`${url}${path}`, {
      method: init.method,
      headers: { [keyHeader]: required(env.KYC_API_KEY, 'KYC_API_KEY'), accept: 'application/json', ...(init.body ? { 'content-type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw new IdCheckError(`Identity provider unreachable: ${error instanceof Error ? error.message : String(error)}`);
  }
  const body = await res.text();
  let data: unknown = null;
  try {
    data = body ? JSON.parse(body) : null;
  } catch {
    /* an HTML error page */
  }
  if (!res.ok) {
    const detail = data && typeof data === 'object' ? JSON.stringify(data).slice(0, 300) : body.slice(0, 120);
    throw new IdCheckError(`KYC ${init.method} ${path} failed with ${res.status}: ${detail}`, res.status);
  }
  if (!data || typeof data !== 'object') throw new IdCheckError(`KYC ${init.method} ${path} returned no JSON`);
  return data as Json;
}

/**
 * Opens a verification session for one of our users. `vendorData` is our user id, so KYC can
 * spot duplicates and returns the same unfinished session when asked twice. No personal data is
 * sent: KYC reads it from the document.
 */
export async function createSession(input: { vendorData: string; callback: string }): Promise<IdCheckSession> {
  const data = await call('/v3/session/', {
    method: 'POST',
    body: { workflow_id: env.KYC_WORKFLOW_ID, vendor_data: input.vendorData, callback: input.callback, callback_method: 'both', language: 'es' },
  });
  const sessionId = text(data.session_id);
  const url = text(data.url);
  if (!sessionId || !url) throw new IdCheckError('KYC session without session_id or url');
  return { sessionId, url, status: normalizeStatus(data.status) ?? 'Not Started' };
}

function parseWarnings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((w) => (typeof w === 'string' ? w : w && typeof w === 'object' ? text((w as Json).risk) ?? text((w as Json).short_description) : null))
    .filter((w): w is string => Boolean(w))
    .slice(0, 10);
}

function parseDocument(value: unknown): IdCheckDocument | null {
  if (!value || typeof value !== 'object') return null;
  const d = value as Json;
  return {
    status: text(d.status),
    documentType: text(d.document_type),
    documentNumber: text(d.document_number),
    personalNumber: text(d.personal_number),
    firstName: text(d.first_name),
    lastName: text(d.last_name),
    fullName: text(d.full_name),
    dateOfBirth: text(d.date_of_birth),
    nationality: text(d.nationality),
    issuingState: text(d.issuing_state),
    warnings: parseWarnings(d.warnings),
  };
}

/** The decision document, v3 (`id_verifications[]`) or the older single `id_verification`. */
export function parseDecision(data: Json): IdCheckDecision {
  const list = Array.isArray(data.id_verifications) ? (data.id_verifications as unknown[]) : data.id_verification ? [data.id_verification] : [];
  const documents = list.map(parseDocument).filter((d): d is IdCheckDocument => Boolean(d));
  const document = documents.find((d) => normalizeStatus(d.status) === 'Approved') ?? documents.at(-1) ?? null;
  return { sessionId: text(data.session_id) ?? '', status: normalizeStatus(data.status), vendorData: text(data.vendor_data), document };
}

export async function getDecision(sessionId: string): Promise<IdCheckDecision> {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) throw new IdCheckError('Not an identity session id');
  return parseDecision(await call(`/v3/session/${sessionId}/decision/`, { method: 'GET' }));
}

/* ------------------------------------------------------------ webhooks */

/** The canonical JSON the -v2 signature covers: keys sorted at every level, compact, Unicode as is. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.keys(value as Json)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson((value as Json)[k])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

function hmacHex(secret: string, payload: string): Buffer {
  return createHmac('sha256', secret).update(payload, 'utf8').digest();
}

function matches(expected: Buffer, header: string | null): boolean {
  if (!header || !/^[0-9a-f]{64}$/i.test(header.trim())) return false;
  const given = Buffer.from(header.trim(), 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export type WebhookCheck = { ok: true; via: 'v2' | 'raw' | 'simple' } | { ok: false; reason: string };

/**
 * Checks a webhook: the timestamp (KYC_TIMESTAMP_HEADER) within five minutes, then the signatures
 * in the provider's order of preference: canonical JSON (<KYC_SIGNATURE_HEADER>-v2), raw body
 * (<KYC_SIGNATURE_HEADER>), and the envelope-only one last (<KYC_SIGNATURE_HEADER>-simple). During a
 * secret rotation the old signatures come again with a -previous suffix; those count too.
 */
export function verifyWebhook(raw: string, headers: Headers, secret: string, nowSeconds = Math.floor(Date.now() / 1000)): WebhookCheck {
  const signatureHeader = env.KYC_SIGNATURE_HEADER?.toLowerCase();
  const timestampHeader = env.KYC_TIMESTAMP_HEADER?.toLowerCase();
  if (!signatureHeader || !timestampHeader) return { ok: false, reason: 'KYC_SIGNATURE_HEADER and KYC_TIMESTAMP_HEADER are not set' };
  const timestamp = Number(headers.get(timestampHeader));
  if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > 300) return { ok: false, reason: 'stale or missing timestamp' };
  const both = (name: string) => [headers.get(name), headers.get(`${name}-previous`)];

  let body: Json | null = null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) body = parsed as Json;
  } catch {
    /* checked below */
  }
  if (body) {
    const v2 = hmacHex(secret, canonicalJson(body));
    if (both(`${signatureHeader}-v2`).some((h) => matches(v2, h))) return { ok: true, via: 'v2' };
  }
  const plain = hmacHex(secret, raw);
  if (both(signatureHeader).some((h) => matches(plain, h))) return { ok: true, via: 'raw' };
  if (body) {
    const simple = hmacHex(secret, `${headers.get(timestampHeader)}:${text(body.session_id) ?? ''}:${text(body.status) ?? ''}:${text(body.webhook_type) ?? ''}`);
    if (both(`${signatureHeader}-simple`).some((h) => matches(simple, h))) return { ok: true, via: 'simple' };
  }
  return { ok: false, reason: 'bad signature' };
}

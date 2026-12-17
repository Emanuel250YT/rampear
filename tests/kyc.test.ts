import { createHmac } from 'node:crypto';
import type { APIContext } from 'astro';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// KYC configured for this file only (env.ts reads process.env when first imported).
vi.hoisted(() => {
  process.env.KYC_API_URL = 'https://kyc.example';
  process.env.KYC_API_KEY_HEADER = 'x-api-key';
  process.env.KYC_API_KEY = 'test_key';
  process.env.KYC_SIGNATURE_HEADER = 'x-signature';
  process.env.KYC_TIMESTAMP_HEADER = 'x-timestamp';
  process.env.KYC_WORKFLOW_ID = '11111111-2222-3333-4444-555555555555';
  process.env.KYC_WEBHOOK_SECRET = 'whsec_test';
});

import { all } from '@/server/db';
import { applyDecision, compareDocument, DECLINED_NOTE, identityCheckUrl, needsIdentityCheck } from '@/server/domain/kyc';
import { canonicalJson, parseDecision, verifyWebhook, type IdCheckDecision, type IdCheckDocument } from '@/server/integrations/id-check';
import { createUser, getUser, markEmailVerified, reviewKyc, submitBusinessKyc, submitKyc, type User } from '@/server/repos/users';
import { POST as idCheckWebhook } from '@/pages/api/webhooks/kyc';

vi.spyOn(console, 'info').mockImplementation(() => undefined);
vi.spyOn(console, 'error').mockImplementation(() => undefined);

const SECRET = 'whsec_test';
let seq = 0;
let sessionSeq = 0;
const calls: { url: string; init: RequestInit }[] = [];
let decisions: Record<string, unknown> = {};

/** The CUIT is unique per pending or approved account, and nothing here compares it. */
const uniqueTaxId = () => `27${String(40_000_000 + seq)}${seq % 10}`;
const sessionId = () => `aaaaaaaa-bbbb-cccc-dddd-${String(++sessionSeq).padStart(12, '0')}`;

beforeEach(() => {
  calls.length = 0;
  decisions = {};
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (url.endsWith('/v3/session/') && init.method === 'POST') {
      const id = sessionId();
      return new Response(JSON.stringify({ session_id: id, url: `https://kyc.example/session/${id}`, status: 'Not Started' }), { status: 201 });
    }
    const match = /\/v3\/session\/([0-9a-f-]+)\/decision\/$/.exec(url);
    if (match && decisions[match[1]!]) return new Response(JSON.stringify(decisions[match[1]!]), { status: 200 });
    return new Response(JSON.stringify({ detail: 'Not found.' }), { status: 404 });
  });
});

function person(dni = '30111222', birthDate = '1990-05-04', fullName = 'Lucía Fernández'): User {
  const user = createUser({ email: `kyc${++seq}@rampear.example`, passwordHash: 'x', name: fullName, country: 'AR', role: 'user' });
  markEmailVerified(user.id);
  submitKyc(user.id, { fullName, docNumber: dni, taxId: uniqueTaxId(), birthDate });
  return getUser(user.id)!;
}

const doc = (over: Partial<IdCheckDocument> = {}): IdCheckDocument => ({
  status: 'Approved',
  documentType: 'Identity Card',
  documentNumber: '30111222',
  personalNumber: null,
  firstName: 'LUCIA MARIA',
  lastName: 'FERNANDEZ',
  fullName: null,
  dateOfBirth: '1990-05-04',
  nationality: 'ARG',
  issuingState: 'ARG',
  warnings: [],
  ...over,
});

const decision = (user: User, status: IdCheckDecision['status'], document: IdCheckDocument | null = doc()): IdCheckDecision => ({
  sessionId: user.kycSessionId!,
  status,
  vendorData: user.id,
  document,
});

async function withSession(user: User): Promise<User> {
  await identityCheckUrl(user);
  return getUser(user.id)!;
}

describe('KYC client', () => {
  it('opens a session with our user id and no personal data', async () => {
    const user = person();
    const url = await identityCheckUrl(user);
    expect(url).toMatch(/^https:\/\/kyc\.example\/session\//);
    const call = calls[0]!;
    expect(call.url).toBe('https://kyc.example/v3/session/');
    expect((call.init.headers as Record<string, string>)['x-api-key']).toBe('test_key');
    const body = JSON.parse(String(call.init.body));
    expect(body).toEqual({ workflow_id: '11111111-2222-3333-4444-555555555555', vendor_data: user.id, callback: 'http://localhost:4330/app/identidad', callback_method: 'both', language: 'es' });
    const saved = getUser(user.id)!;
    expect(saved.kycSessionStatus).toBe('Not Started');
    expect(saved.kycSessionUrl).toBe(url);
  });

  it('reuses an unfinished session instead of opening another', async () => {
    const user = await withSession(person());
    expect(await identityCheckUrl(user)).toBe(user.kycSessionUrl);
    expect(calls).toHaveLength(1);
  });

  it('reads v3 decisions in any status spelling', () => {
    const parsed = parseDecision({
      session_id: 's1',
      status: 'APPROVED',
      vendor_data: 'u1',
      id_verifications: [{ status: 'Approved', document_number: '30111222', first_name: 'LUCIA', last_name: 'FERNANDEZ', date_of_birth: '1990-05-04', issuing_state: 'ARG', warnings: [{ risk: 'POSSIBLE_DUPLICATED_USER' }] }],
    });
    expect(parsed.status).toBe('Approved');
    expect(parsed.document?.documentNumber).toBe('30111222');
    expect(parsed.document?.warnings).toEqual(['POSSIBLE_DUPLICATED_USER']);
  });
});

describe('webhook signatures', () => {
  const body = { session_id: 's1', status: 'Approved', webhook_type: 'status.updated', created_at: 1765700000, vendor_data: 'u1', decision: { name: 'Lucía' } };
  const raw = JSON.stringify(body, null, 2);
  const ts = 1_765_700_000;
  const sign = (payload: string) => createHmac('sha256', SECRET).update(payload, 'utf8').digest('hex');
  const headers = (h: Record<string, string>) => new Headers({ 'x-timestamp': String(ts), ...h });

  it('accepts the canonical JSON signature, the raw body one and the simple one', () => {
    expect(verifyWebhook(raw, headers({ 'x-signature-v2': sign(canonicalJson(body)) }), SECRET, ts)).toEqual({ ok: true, via: 'v2' });
    expect(verifyWebhook(raw, headers({ 'x-signature': sign(raw) }), SECRET, ts)).toEqual({ ok: true, via: 'raw' });
    expect(verifyWebhook(raw, headers({ 'x-signature-simple': sign(`${ts}:s1:Approved:status.updated`) }), SECRET, ts)).toEqual({ ok: true, via: 'simple' });
    expect(verifyWebhook(raw, headers({ 'x-signature-v2-previous': sign(canonicalJson(body)) }), SECRET, ts).ok).toBe(true);
  });

  it('refuses a changed body, another secret and an old timestamp', () => {
    expect(verifyWebhook(raw.replace('Approved', 'Declined'), headers({ 'x-signature': sign(raw) }), SECRET, ts).ok).toBe(false);
    expect(verifyWebhook(raw, headers({ 'x-signature': sign(raw) }), 'other', ts).ok).toBe(false);
    expect(verifyWebhook(raw, headers({ 'x-signature': sign(raw) }), SECRET, ts + 301)).toEqual({ ok: false, reason: 'stale or missing timestamp' });
  });
});

describe('comparing the document', () => {
  it('matches a document that agrees, lenient on middle names and accents', () => {
    expect(compareDocument(person(), doc())).toMatchObject({ matches: true, problems: [] });
  });

  it('finds the DNI inside a CUIL printed as the personal number', () => {
    expect(compareDocument(person(), doc({ documentNumber: '00598765', personalNumber: '27-30111222-4' })).matches).toBe(true);
  });

  it('names what does not match', () => {
    const check = compareDocument(person(), doc({ documentNumber: '30111223', lastName: 'GOMEZ', dateOfBirth: '1991-05-04', issuingState: 'CHL' }));
    expect(check.matches).toBe(false);
    expect(check.problems).toEqual(['el DNI', 'el nombre', 'la fecha de nacimiento', 'el país del documento']);
  });
});

describe('applying KYC results', () => {
  it('approves a person whose document matches, with no operator', async () => {
    const user = await withSession(person());
    expect(await applyDecision(user.id, decision(user, 'Approved'))).toBe('approved');
    const after = getUser(user.id)!;
    expect(after.kycStatus).toBe('approved');
    expect(after.kycCheck?.matches).toBe(true);
    expect(after.kycSessionStatus).toBe('Approved');
  });

  it('leaves a mismatch to the operator', async () => {
    const user = await withSession(person('30111222'));
    expect(await applyDecision(user.id, decision(user, 'Approved', doc({ documentNumber: '40999888' })))).toBe('operator');
    const after = getUser(user.id)!;
    expect(after.kycStatus).toBe('pending');
    expect(after.kycCheck?.problems).toEqual(['el DNI']);
    expect(needsIdentityCheck(after)).toBe(false);
  });

  it('rejects a declined check, and a new submission starts a fresh one', async () => {
    const user = await withSession(person());
    expect(await applyDecision(user.id, decision(user, 'Declined', null))).toBe('rejected');
    const rejected = getUser(user.id)!;
    expect(rejected.kycStatus).toBe('rejected');
    expect(rejected.kycNote).toBe(DECLINED_NOTE);
    submitKyc(user.id, { fullName: 'Lucía Fernández', docNumber: '30111222', taxId: uniqueTaxId(), birthDate: '1990-05-04' });
    const again = getUser(user.id)!;
    expect(again.kycSessionId).toBeNull();
    expect(needsIdentityCheck(again)).toBe(true);
  });

  it('keeps a business with the operator even when its representative passes', async () => {
    const created = createUser({ email: `kyc${++seq}@rampear.example`, passwordHash: 'x', name: 'Carolina Ruiz', country: 'AR', role: 'user', accountType: 'business' });
    submitBusinessKyc(created.id, { legalName: 'Andes Logística S.A.', taxId: '30712345671', repName: 'Carolina Ruiz', repDocNumber: '28444555', repRole: 'Apoderada' });
    const user = await withSession(getUser(created.id)!);
    expect(await applyDecision(user.id, decision(user, 'Approved', doc({ documentNumber: '28444555', firstName: 'CAROLINA', lastName: 'RUIZ', dateOfBirth: '1980-01-01' })))).toBe('operator');
    const after = getUser(user.id)!;
    expect(after.kycStatus).toBe('pending');
    expect(after.kycCheck?.matches).toBe(true);
  });

  it('ignores other sessions and never overturns an operator', async () => {
    const user = await withSession(person());
    expect(await applyDecision(user.id, { ...decision(user, 'Approved'), sessionId: 'another' })).toBe('ignored');
    reviewKyc(user.id, 'approved', null);
    expect(await applyDecision(user.id, decision(user, 'Declined', null))).toBe('ignored');
    expect(getUser(user.id)!.kycStatus).toBe('approved');
  });
});

describe('KYC webhook route', () => {
  function webhook(raw: string, signature: string): APIContext {
    const request = new Request('http://localhost/api/webhooks/kyc', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-timestamp': String(Math.floor(Date.now() / 1000)), 'x-signature': signature },
      body: raw,
    });
    return { request } as unknown as APIContext;
  }

  it('reads the decision back from the provider, and logs no personal data', async () => {
    const user = await withSession(person());
    decisions[user.kycSessionId!] = {
      session_id: user.kycSessionId,
      status: 'Approved',
      vendor_data: user.id,
      id_verifications: [{ status: 'Approved', document_number: '30111222', first_name: 'LUCIA', last_name: 'FERNANDEZ', date_of_birth: '1990-05-04', issuing_state: 'ARG' }],
    };
    // The payload itself claims nothing we trust: only the session id is used.
    const raw = JSON.stringify({ session_id: user.kycSessionId, status: 'Approved', webhook_type: 'status.updated', decision: { id_verifications: [{ first_name: 'LUCIA', document_number: '30111222' }] } });
    const res = await idCheckWebhook(webhook(raw, createHmac('sha256', SECRET).update(raw).digest('hex')));
    expect(res.status).toBe(200);
    expect(getUser(user.id)!.kycStatus).toBe('approved');
    const logged = all<{ body: string; outcome: string }>(`SELECT body, outcome FROM webhook_deliveries WHERE source = 'kyc' ORDER BY id DESC LIMIT 1`)[0]!;
    expect(logged.outcome).toBe('kyc.approved');
    expect(logged.body).not.toContain('30111222');
    expect(logged.body).not.toContain('LUCIA');
  });

  it('refuses an unsigned delivery', async () => {
    const res = await idCheckWebhook(webhook(JSON.stringify({ session_id: 'x' }), 'bad'));
    expect(res.status).toBe(401);
  });
});

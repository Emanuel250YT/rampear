import { now } from '@/server/db';
import { decideKyc } from '@/server/domain/admin';
import { digitsOnly } from '@/server/domain/argentina';
import { UserError } from '@/server/domain/errors';
import { env } from '@/server/env';
import { createSession, IdCheckError, getDecision, type IdCheckDecision, type IdCheckDocument, type IdCheckStatus } from '@/server/integrations/id-check';
import { audit } from '@/server/repos/payments';
import { getUser, recordKycCheck, setKycSession, usersWithOpenKycSession, type IdentityCheck, type User } from '@/server/repos/users';

/*
 * Identity checks with the identity provider. The user first enters their data (name, DNI and CUIT, which no
 * document carries), then scans their document and takes a selfie on the provider's page. When the provider
 * approves and the document matches the entered data, a person is approved without an operator.
 * A business stays with the operator: KYC only checks its representative. Anything unclear
 * (a mismatch, the provider's own manual review) waits for an operator. Without a provider configured,
 * operators review every identity by hand, as before.
 */

/** Statuses where the user still has something to do on the provider's page. */
const IN_FLIGHT: readonly IdCheckStatus[] = ['Not Started', 'In Progress', 'Resubmitted', 'Awaiting User'];
/** Statuses that need a new session to try again. */
const RESTART: readonly IdCheckStatus[] = ['Expired', 'Abandoned', 'Kyc Expired'];
/** The worker keeps asking about these, for a week after the session opened. */
const OPEN: readonly IdCheckStatus[] = [...IN_FLIGHT, 'In Review'];

export const DECLINED_NOTE = 'No pudimos verificar tu documento o tu selfie. Probá de nuevo con el documento original y buena luz.';

export const identityChecksEnabled = (): boolean => env.idCheckEnabled;

/** The user must go (or go back) to the provider's page before anyone can review them. */
export function needsIdentityCheck(user: User): boolean {
  if (!identityChecksEnabled() || user.kycStatus !== 'pending') return false;
  const status = user.kycSessionStatus as IdCheckStatus | null;
  return !status || IN_FLIGHT.includes(status) || RESTART.includes(status);
}

/** Where to send the user: their unfinished session, or a new one. */
export async function identityCheckUrl(user: User): Promise<string> {
  if (!needsIdentityCheck(user)) throw new UserError('Tu verificación ya no necesita ningún paso más.');
  const status = user.kycSessionStatus as IdCheckStatus | null;
  if (user.kycSessionUrl && status && IN_FLIGHT.includes(status)) return user.kycSessionUrl;
  let session;
  try {
    session = await createSession({ vendorData: user.id, callback: `${env.APP_URL}/app/identidad` });
  } catch (error) {
    console.error(`[kyc] ${error instanceof Error ? error.message : String(error)}`);
    throw new UserError('No pudimos abrir la verificación ahora. Probá de nuevo en unos minutos.');
  }
  setKycSession(user.id, { id: session.sessionId, url: session.url, status: session.status });
  audit(user.id, 'kyc.session_started', user.id, { sessionId: session.sessionId });
  return session.url;
}

/* ------------------------------------------------------------ comparing the document */

/** Letters only, upper case, without accents: "Pérez-Gómez" → ["PEREZ", "GOMEZ"]. */
function nameTokens(value: string | null): string[] {
  if (!value) return [];
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()
    .split(/[^A-Z]+/)
    .filter((t) => t.length > 1);
}

/** The DNI (or CI) on the document: its number, or inside a CUIL printed as the personal number. */
function documentHasNumber(doc: IdCheckDocument, expected: string): boolean {
  const want = Number(digitsOnly(expected));
  if (!want) return false;
  for (const value of [doc.documentNumber, doc.personalNumber]) {
    const digits = digitsOnly(value ?? '');
    if (!digits) continue;
    if (Number(digits) === want) return true;
    if (digits.length === 11 && Number(digits.slice(2, 10)) === want) return true;
  }
  return false;
}

/**
 * Lenient on names (people skip middle names and second surnames): at least one given name and
 * one surname from the document must appear in what the user wrote.
 */
function documentHasName(doc: IdCheckDocument, entered: string | null): boolean {
  const mine = new Set(nameTokens(entered));
  if (!mine.size) return false;
  const first = nameTokens(doc.firstName);
  const last = nameTokens(doc.lastName);
  if (first.length && last.length) return first.some((t) => mine.has(t)) && last.some((t) => mine.has(t));
  const full = nameTokens(doc.fullName);
  return full.filter((t) => mine.has(t)).length >= Math.min(2, full.length) && full.length > 0;
}

const COUNTRY_CODES: Record<User['country'], string[]> = { AR: ['ARG', 'AR'], BO: ['BOL', 'BO'] };

/** Compares the document with the data entered (the representative's, for a business). */
export function compareDocument(user: User, doc: IdCheckDocument | null): IdentityCheck {
  const business = user.accountType === 'business';
  const problems: string[] = [];
  if (!doc) {
    problems.push('no hay datos del documento');
  } else {
    if (!documentHasNumber(doc, (business ? user.kycRepDocNumber : user.kycDocNumber) ?? '')) problems.push(user.country === 'AR' ? 'el DNI' : 'la CI');
    if (!documentHasName(doc, business ? user.kycRepName : user.kycFullName)) problems.push('el nombre');
    if (!business && doc.dateOfBirth && user.kycBirthDate && doc.dateOfBirth !== user.kycBirthDate) problems.push('la fecha de nacimiento');
    if (doc.issuingState && !COUNTRY_CODES[user.country].includes(doc.issuingState.toUpperCase())) problems.push('el país del documento');
  }
  const fullName = doc ? (doc.firstName || doc.lastName ? [doc.firstName, doc.lastName].filter(Boolean).join(' ') : doc.fullName) : null;
  return {
    documentType: doc?.documentType ?? null,
    documentNumber: doc?.documentNumber ?? doc?.personalNumber ?? null,
    fullName,
    dateOfBirth: doc?.dateOfBirth ?? null,
    issuingState: doc?.issuingState ?? null,
    matches: problems.length === 0,
    problems,
    warnings: doc?.warnings ?? [],
  };
}

/* ------------------------------------------------------- applying the provider's result */

export type CheckOutcome = 'approved' | 'rejected' | 'operator' | 'waiting' | 'ignored';

/**
 * Applies a decision to its user. Only the user's current session counts, and only while their
 * identity is pending: an operator's decision is never overturned.
 */
export async function applyDecision(userId: string, decision: IdCheckDecision): Promise<CheckOutcome> {
  const user = getUser(userId);
  if (!user || !user.kycSessionId || decision.sessionId !== user.kycSessionId) return 'ignored';
  if (decision.vendorData && decision.vendorData !== user.id) return 'ignored';

  const check = decision.document || decision.status === 'Approved' ? compareDocument(user, decision.document) : null;
  recordKycCheck(user.id, user.kycSessionId, decision.status, check);
  if (user.kycStatus !== 'pending') return 'ignored';
  const detail = { by: 'kyc', sessionId: user.kycSessionId };

  if (decision.status === 'Declined') {
    await decideKyc(null, user.id, 'rejected', DECLINED_NOTE, detail);
    return 'rejected';
  }
  if (decision.status === 'Approved') {
    if (user.accountType === 'person' && check?.matches) {
      await decideKyc(null, user.id, 'approved', null, detail);
      return 'approved';
    }
    // A business's company data, or a document that does not match: an operator decides.
    audit(null, 'kyc.needs_operator', user.id, { ...detail, problems: check?.problems ?? [] });
    return 'operator';
  }
  return decision.status === 'In Review' ? 'operator' : 'waiting';
}

/** Reads the user's session from the provider and applies it. */
export async function syncIdentityCheck(userId: string): Promise<CheckOutcome> {
  const user = getUser(userId);
  if (!identityChecksEnabled() || !user?.kycSessionId) return 'ignored';
  const decision = await getDecision(user.kycSessionId);
  return applyDecision(user.id, decision);
}

/**
 * Worker job: asks KYC about open sessions, as a fallback for a webhook that never arrived
 * (and the only way in development, where KYC cannot reach us). Recent sessions are asked
 * about every minute, older ones less often, up to every half hour, for a week.
 */
export async function followIdentityChecks(): Promise<number> {
  if (!identityChecksEnabled()) return 0;
  const t = now();
  let asked = 0;
  for (const user of usersWithOpenKycSession(OPEN, t - 7 * 24 * 3_600_000)) {
    const age = t - (user.kycSessionAt ?? t);
    const every = Math.min(30 * 60_000, Math.max(60_000, age / 10));
    if (user.kycCheckedAt && t - user.kycCheckedAt < every) continue;
    try {
      await syncIdentityCheck(user.id);
    } catch (error) {
      // Marked as checked anyway, so one broken session does not hold up the rest.
      recordKycCheck(user.id, user.kycSessionId!, null, null);
      if (!(error instanceof IdCheckError && error.status === 404)) console.error(`[kyc] ${user.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
    asked++;
  }
  return asked;
}

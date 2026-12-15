import { randomUUID } from 'node:crypto';
import { all, now, one, run } from '@/server/db';

export type KycStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type Role = 'user' | 'admin';
export type Country = 'AR' | 'BO';
/** A person operates with their own CUIT/CUIL; a business with the company's, through a representative. */
export type AccountType = 'person' | 'business';

export interface User {
  id: string;
  email: string;
  name: string;
  country: Country;
  accountType: AccountType;
  role: Role;
  emailVerifiedAt: number | null;
  kycStatus: KycStatus;
  kycFullName: string | null;
  kycDocNumber: string | null;
  kycTaxId: string | null;
  kycBirthDate: string | null;
  kycSubmittedAt: number | null;
  kycReviewedAt: number | null;
  kycNote: string | null;
  kycRepName: string | null;
  kycRepDocNumber: string | null;
  kycRepRole: string | null;
  /** The identity provider's (KYC) hosted session: id, link, last status and when it was opened. */
  kycSessionId: string | null;
  kycSessionUrl: string | null;
  kycSessionStatus: string | null;
  kycSessionAt: number | null;
  kycCheckedAt: number | null;
  /** What the document said and how it compared with the data the user entered. */
  kycCheck: IdentityCheck | null;
  /** The Cosmos account (Authentik user UUID) this user signs in with; null for password accounts. */
  authSub: string | null;
  /** Loaded with the operator's demo data. */
  demo: boolean;
  createdAt: number;
}

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  country: Country;
  account_type: AccountType;
  role: Role;
  email_verified_at: number | null;
  kyc_status: KycStatus;
  kyc_full_name: string | null;
  kyc_doc_number: string | null;
  kyc_tax_id: string | null;
  kyc_birth_date: string | null;
  kyc_submitted_at: number | null;
  kyc_reviewed_at: number | null;
  kyc_note: string | null;
  kyc_rep_name: string | null;
  kyc_rep_doc_number: string | null;
  kyc_rep_role: string | null;
  kyc_session_id: string | null;
  kyc_session_url: string | null;
  kyc_session_status: string | null;
  kyc_session_at: number | null;
  kyc_checked_at: number | null;
  kyc_check: string | null;
  auth_sub: string | null;
  demo: number;
  created_at: number;
}

function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    country: row.country,
    accountType: row.account_type,
    role: row.role,
    emailVerifiedAt: row.email_verified_at,
    kycStatus: row.kyc_status,
    kycFullName: row.kyc_full_name,
    kycDocNumber: row.kyc_doc_number,
    kycTaxId: row.kyc_tax_id,
    kycBirthDate: row.kyc_birth_date,
    kycSubmittedAt: row.kyc_submitted_at,
    kycReviewedAt: row.kyc_reviewed_at,
    kycNote: row.kyc_note,
    kycRepName: row.kyc_rep_name,
    kycRepDocNumber: row.kyc_rep_doc_number,
    kycRepRole: row.kyc_rep_role,
    kycSessionId: row.kyc_session_id,
    kycSessionUrl: row.kyc_session_url,
    kycSessionStatus: row.kyc_session_status,
    kycSessionAt: row.kyc_session_at,
    kycCheckedAt: row.kyc_checked_at,
    kycCheck: parseCheck(row.kyc_check),
    authSub: row.auth_sub,
    demo: row.demo === 1,
    createdAt: row.created_at,
  };
}

export function createUser(input: {
  email: string;
  passwordHash: string;
  name: string;
  country: Country;
  role: Role;
  accountType?: AccountType;
  /** Cosmos accounts: the Authentik user, and whether Authentik vouches for the email. */
  authSub?: string;
  emailVerified?: boolean;
}): User {
  const id = randomUUID();
  const t = now();
  run(
    `INSERT INTO users (id, email, password_hash, name, country, account_type, role, auth_sub, email_verified_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.email.trim().toLowerCase(),
    input.passwordHash,
    input.name.trim(),
    input.country,
    input.accountType ?? 'person',
    input.role,
    input.authSub ?? null,
    input.emailVerified ? t : null,
    t,
  );
  return getUser(id)!;
}

export function findUserByAuthSub(sub: string): User | null {
  const row = one<UserRow>('SELECT * FROM users WHERE auth_sub = ?', sub);
  return row ? toUser(row) : null;
}

/** Ties a Rampear user to a Cosmos account; only while the user has none. */
export function linkAuthSub(userId: string, sub: string): boolean {
  return run('UPDATE users SET auth_sub = ? WHERE id = ? AND auth_sub IS NULL', sub, userId).changes === 1;
}

/** What the Cosmos account says now: a verified email (if no one else holds it) and the name. */
export function syncCosmosProfile(userId: string, profile: { email: string | null; emailVerified: boolean }): void {
  if (!profile.email || !profile.emailVerified) return;
  const holder = one<{ id: string }>('SELECT id FROM users WHERE email = ? AND id <> ?', profile.email, userId);
  if (holder) return;
  run('UPDATE users SET email = ?, email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?', profile.email, now(), userId);
}

export function getUser(id: string): User | null {
  const row = one<UserRow>('SELECT * FROM users WHERE id = ?', id);
  return row ? toUser(row) : null;
}

export function findUserByEmail(email: string): (User & { passwordHash: string }) | null {
  const row = one<UserRow>('SELECT * FROM users WHERE email = ?', email.trim().toLowerCase());
  return row ? { ...toUser(row), passwordHash: row.password_hash } : null;
}

export function findUserByTaxId(taxId: string): User | null {
  const row = one<UserRow>(`SELECT * FROM users WHERE kyc_tax_id = ? AND kyc_status = 'approved'`, taxId);
  return row ? toUser(row) : null;
}

export function setPassword(userId: string, passwordHash: string): void {
  run('UPDATE users SET password_hash = ? WHERE id = ?', passwordHash, userId);
}

export function setRole(userId: string, role: Role): void {
  run('UPDATE users SET role = ? WHERE id = ?', role, userId);
}

export function markEmailVerified(userId: string): void {
  run('UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?', now(), userId);
}

/** Someone who picked the wrong account type can switch until their data is under review or approved. */
export function setAccountType(userId: string, accountType: AccountType): void {
  run(`UPDATE users SET account_type = ? WHERE id = ? AND country = 'AR' AND kyc_status IN ('none', 'rejected')`, accountType, userId);
}

/** Every new submission starts a fresh identity check. */
const CLEAR_SESSION = 'kyc_session_id = NULL, kyc_session_url = NULL, kyc_session_status = NULL, kyc_session_at = NULL, kyc_checked_at = NULL, kyc_check = NULL';

/** A person's identity: their name, DNI (or CI), CUIT/CUIL and birth date. */
export function submitKyc(
  userId: string,
  input: { fullName: string; docNumber: string; taxId: string | null; birthDate: string },
): void {
  run(
    `UPDATE users SET kyc_status = 'pending', kyc_full_name = ?, kyc_doc_number = ?, kyc_tax_id = ?, kyc_birth_date = ?,
       kyc_rep_name = NULL, kyc_rep_doc_number = NULL, kyc_rep_role = NULL,
       kyc_submitted_at = ?, kyc_reviewed_at = NULL, kyc_note = NULL, ${CLEAR_SESSION}
     WHERE id = ? AND account_type = 'person' AND kyc_status IN ('none', 'rejected')`,
    input.fullName,
    input.docNumber,
    input.taxId,
    input.birthDate,
    now(),
    userId,
  );
}

/** A company's data: legal name and CUIT, plus the representative who acts for it and their DNI. */
export function submitBusinessKyc(
  userId: string,
  input: { legalName: string; taxId: string; repName: string; repDocNumber: string; repRole: string },
): void {
  run(
    `UPDATE users SET kyc_status = 'pending', kyc_full_name = ?, kyc_tax_id = ?, kyc_doc_number = NULL, kyc_birth_date = NULL,
       kyc_rep_name = ?, kyc_rep_doc_number = ?, kyc_rep_role = ?,
       kyc_submitted_at = ?, kyc_reviewed_at = NULL, kyc_note = NULL, ${CLEAR_SESSION}
     WHERE id = ? AND account_type = 'business' AND kyc_status IN ('none', 'rejected')`,
    input.legalName,
    input.taxId,
    input.repName,
    input.repDocNumber,
    input.repRole,
    now(),
    userId,
  );
}

export function reviewKyc(userId: string, decision: 'approved' | 'rejected', note: string | null): void {
  run(
    `UPDATE users SET kyc_status = ?, kyc_reviewed_at = ?, kyc_note = ? WHERE id = ? AND kyc_status = 'pending'`,
    decision,
    now(),
    note,
    userId,
  );
}

export function listUsers(filter: { kyc?: KycStatus; type?: AccountType; query?: string; limit?: number }): User[] {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (filter.kyc) {
    where.push('kyc_status = ?');
    params.push(filter.kyc);
  }
  if (filter.type) {
    where.push('account_type = ?');
    params.push(filter.type);
  }
  if (filter.query) {
    where.push('(email LIKE ? OR name LIKE ? OR kyc_full_name LIKE ? OR kyc_tax_id LIKE ? OR kyc_rep_name LIKE ?)');
    const q = `%${filter.query}%`;
    params.push(q, q, q, q, q);
  }
  const sql = `SELECT * FROM users ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY CASE kyc_status WHEN 'pending' THEN 0 ELSE 1 END, COALESCE(kyc_submitted_at, created_at) DESC LIMIT ?`;
  return all<UserRow>(sql, ...params, filter.limit ?? 100).map(toUser);
}

/* ------------------------------------------------------------ identity checks (KYC) */

/** What the identity provider read from the document, and whether it matches what the user entered. */
export interface IdentityCheck {
  documentType: string | null;
  documentNumber: string | null;
  fullName: string | null;
  dateOfBirth: string | null;
  issuingState: string | null;
  /** The document matches the entered DNI (or CI), name and birth date. */
  matches: boolean;
  /** What did not match, in Spanish for the operator ("el DNI", "el nombre"). */
  problems: string[];
  warnings: string[];
}

function parseCheck(value: string | null): IdentityCheck | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as IdentityCheck;
  } catch {
    return null;
  }
}

export function setKycSession(userId: string, session: { id: string; url: string; status: string }): void {
  run(
    `UPDATE users SET kyc_session_id = ?, kyc_session_url = ?, kyc_session_status = ?, kyc_session_at = ?, kyc_checked_at = NULL, kyc_check = NULL
     WHERE id = ? AND kyc_status = 'pending'`,
    session.id,
    session.url,
    session.status,
    now(),
    userId,
  );
}

export function recordKycCheck(userId: string, sessionId: string, status: string | null, check: IdentityCheck | null): void {
  run(
    `UPDATE users SET kyc_session_status = COALESCE(?, kyc_session_status), kyc_checked_at = ?, kyc_check = COALESCE(?, kyc_check)
     WHERE id = ? AND kyc_session_id = ?`,
    status,
    now(),
    check ? JSON.stringify(check) : null,
    userId,
    sessionId,
  );
}

export function findUserByKycSession(sessionId: string): User | null {
  const row = one<UserRow>('SELECT * FROM users WHERE kyc_session_id = ?', sessionId);
  return row ? toUser(row) : null;
}

/** Pending users whose identity check is still open, for the worker to ask about. */
export function usersWithOpenKycSession(statuses: readonly string[], since: number, limit = 50): User[] {
  const marks = statuses.map(() => '?').join(', ');
  return all<UserRow>(
    `SELECT * FROM users WHERE kyc_status = 'pending' AND kyc_session_id IS NOT NULL AND kyc_session_status IN (${marks}) AND kyc_session_at > ?
     ORDER BY COALESCE(kyc_checked_at, 0) LIMIT ?`,
    ...statuses,
    since,
    limit,
  ).map(toUser);
}

export function countPendingKyc(): number {
  return one<{ n: number }>(`SELECT COUNT(*) AS n FROM users WHERE kyc_status = 'pending'`)?.n ?? 0;
}

export function canOperate(user: User): boolean {
  return Boolean(user.emailVerifiedAt) && user.kycStatus === 'approved';
}

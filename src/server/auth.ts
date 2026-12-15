import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import type { AstroCookies } from 'astro';
import { now, one, run } from '@/server/db';
import { env } from '@/server/env';
import { getUser, setRole, type User } from '@/server/repos/users';

function scrypt(password: string, salt: Buffer, keylen: number, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => scryptCb(password, salt, keylen, options, (err, key) => (err ? reject(err) : resolve(key))));
}

/* ---------------------------------------------------------------- passwords (scrypt) */

const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, 64, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const key = await scrypt(password.normalize('NFKC'), Buffer.from(salt, 'base64'), expected.length, { N: Number(n), r: Number(r), p: Number(p), maxmem: SCRYPT.maxmem });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

let dummyHash: Promise<string> | null = null;

/** Spends the same work as a real check, for sign-ins with an unknown email; always false. */
export async function verifyAgainstNobody(password: string): Promise<false> {
  dummyHash ??= hashPassword(randomBytes(16).toString('hex'));
  await verifyPassword(password, await dummyHash);
  return false;
}

/** At least 10 characters with a letter and a number: long enough to matter, short of a chore. */
export function passwordProblem(password: string): string | null {
  if (password.length < 10) return 'La contraseña tiene que tener al menos 10 caracteres.';
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password)) return 'Usá letras y números en la contraseña.';
  return null;
}

/* ---------------------------------------------------------------- sessions */

export const SESSION_COOKIE = 'rp_session';
const SESSION_DAYS = 30;
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

export function createSession(cookies: AstroCookies, userId: string): void {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = now() + SESSION_DAYS * 86_400_000;
  run('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)', sha256(token), userId, expiresAt, now());
  cookies.set(SESSION_COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', secure: env.secureCookies, expires: new Date(expiresAt) });
}

/** The signed-in user, renewing the session when it is past half its life. */
export function readSession(cookies: AstroCookies): User | null {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const id = sha256(token);
  const session = one<{ user_id: string; expires_at: number }>('SELECT user_id, expires_at FROM sessions WHERE id = ?', id);
  if (!session || session.expires_at < now()) {
    if (session) run('DELETE FROM sessions WHERE id = ?', id);
    cookies.delete(SESSION_COOKIE, { path: '/' });
    return null;
  }
  if (session.expires_at - now() < (SESSION_DAYS / 2) * 86_400_000) {
    const expiresAt = now() + SESSION_DAYS * 86_400_000;
    run('UPDATE sessions SET expires_at = ? WHERE id = ?', expiresAt, id);
    cookies.set(SESSION_COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', secure: env.secureCookies, expires: new Date(expiresAt) });
  }
  const user = getUser(session.user_id);
  // Admin by email only once that email is confirmed: otherwise signing up first with an
  // operator's address would be enough.
  if (user && user.role !== 'admin' && user.emailVerifiedAt && env.ADMIN_EMAILS.includes(user.email)) {
    setRole(user.id, 'admin');
    return { ...user, role: 'admin' };
  }
  return user;
}

export function destroySession(cookies: AstroCookies): void {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (token) run('DELETE FROM sessions WHERE id = ?', sha256(token));
  cookies.delete(SESSION_COOKIE, { path: '/' });
}

export function destroyAllSessions(userId: string): void {
  run('DELETE FROM sessions WHERE user_id = ?', userId);
}

/* ---------------------------------------------------------------- email codes and reset links */

export function issueEmailCode(userId: string): string {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  run(`UPDATE email_tokens SET used_at = ? WHERE user_id = ? AND kind = 'verify' AND used_at IS NULL`, now(), userId);
  run(
    `INSERT INTO email_tokens (id, user_id, kind, token_hash, expires_at, created_at) VALUES (?, ?, 'verify', ?, ?, ?)`,
    randomBytes(16).toString('hex'),
    userId,
    sha256(`${userId}:${code}`),
    now() + 30 * 60_000,
    now(),
  );
  return code;
}

/** Five tries per code; then a new one has to be requested. */
export function checkEmailCode(userId: string, code: string): 'ok' | 'wrong' | 'expired' {
  const token = one<{ id: string; token_hash: string; expires_at: number; attempts: number }>(
    `SELECT id, token_hash, expires_at, attempts FROM email_tokens WHERE user_id = ? AND kind = 'verify' AND used_at IS NULL ORDER BY created_at DESC LIMIT 1`,
    userId,
  );
  if (!token || token.expires_at < now() || token.attempts >= 5) return 'expired';
  if (token.token_hash !== sha256(`${userId}:${code.trim()}`)) {
    run('UPDATE email_tokens SET attempts = attempts + 1 WHERE id = ?', token.id);
    return 'wrong';
  }
  run('UPDATE email_tokens SET used_at = ? WHERE id = ?', now(), token.id);
  return 'ok';
}

export function issueResetToken(userId: string): string {
  const token = randomBytes(32).toString('base64url');
  run(`UPDATE email_tokens SET used_at = ? WHERE user_id = ? AND kind = 'reset' AND used_at IS NULL`, now(), userId);
  run(
    `INSERT INTO email_tokens (id, user_id, kind, token_hash, expires_at, created_at) VALUES (?, ?, 'reset', ?, ?, ?)`,
    randomBytes(16).toString('hex'),
    userId,
    sha256(token),
    now() + 60 * 60_000,
    now(),
  );
  return token;
}

export function readResetToken(token: string): string | null {
  return one<{ user_id: string }>(`SELECT user_id FROM email_tokens WHERE kind = 'reset' AND token_hash = ? AND used_at IS NULL AND expires_at > ?`, sha256(token), now())?.user_id ?? null;
}

export function consumeResetToken(token: string): void {
  run(`UPDATE email_tokens SET used_at = ? WHERE kind = 'reset' AND token_hash = ?`, now(), sha256(token));
}

/* ---------------------------------------------------------------- rate limiting (per process) */

const buckets = new Map<string, { count: number; reset: number }>();

/** True while `key` has made fewer than `limit` calls in the window. */
export function allow(key: string, limit: number, windowMs: number): boolean {
  const t = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.reset < t) {
    buckets.set(key, { count: 1, reset: t + windowMs });
    if (buckets.size > 10_000) for (const [k, b] of buckets) if (b.reset < t) buckets.delete(k);
    return true;
  }
  bucket.count++;
  return bucket.count <= limit;
}

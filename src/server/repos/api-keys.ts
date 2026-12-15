import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { all, now, one, run } from '@/server/db';

/*
 * Public API keys. The secret is shown once when created; only its SHA-256 is stored, so a copy of
 * the database cannot be used to call the API. The prefix (first characters) identifies a key in
 * lists without revealing it.
 */

export interface ApiKey {
  id: string;
  userId: string;
  name: string;
  prefix: string;
  lastUsedAt: number | null;
  revokedAt: number | null;
  createdAt: number;
}

interface ApiKeyRow {
  id: string;
  user_id: string;
  name: string;
  prefix: string;
  key_hash: string;
  last_used_at: number | null;
  revoked_at: number | null;
  created_at: number;
}

const toKey = (r: ApiKeyRow): ApiKey => ({
  id: r.id,
  userId: r.user_id,
  name: r.name,
  prefix: r.prefix,
  lastUsedAt: r.last_used_at,
  revokedAt: r.revoked_at,
  createdAt: r.created_at,
});

export const MAX_ACTIVE_KEYS = 5;
const KEY_PREFIX = 'rmp_';

const hashKey = (secret: string) => createHash('sha256').update(secret).digest('hex');

export function listApiKeys(userId: string): ApiKey[] {
  return all<ApiKeyRow>('SELECT * FROM api_keys WHERE user_id = ? ORDER BY revoked_at IS NOT NULL, created_at DESC', userId).map(toKey);
}

export function countActiveKeys(userId: string): number {
  return one<{ n: number }>('SELECT COUNT(*) AS n FROM api_keys WHERE user_id = ? AND revoked_at IS NULL', userId)?.n ?? 0;
}

/** Creates a key and returns its secret: the only time it exists outside the caller's hands. */
export function createApiKey(userId: string, name: string): { key: ApiKey; secret: string } {
  const secret = `${KEY_PREFIX}${randomBytes(32).toString('base64url')}`;
  const id = randomUUID();
  run(
    'INSERT INTO api_keys (id, user_id, name, prefix, key_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    id,
    userId,
    name.trim(),
    secret.slice(0, KEY_PREFIX.length + 6),
    hashKey(secret),
    now(),
  );
  return { key: toKey(one<ApiKeyRow>('SELECT * FROM api_keys WHERE id = ?', id)!), secret };
}

export function revokeApiKey(userId: string, id: string): boolean {
  return run('UPDATE api_keys SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL', now(), id, userId).changes === 1;
}

/** The active key with that secret, marking it used; null for unknown or revoked keys. */
export function findActiveKey(secret: string): ApiKey | null {
  if (!secret.startsWith(KEY_PREFIX) || secret.length > 128) return null;
  const row = one<ApiKeyRow>('SELECT * FROM api_keys WHERE key_hash = ? AND revoked_at IS NULL', hashKey(secret));
  if (!row) return null;
  const t = now();
  // Written at most once a minute per key, so a busy integration does not write on every call.
  if (!row.last_used_at || t - row.last_used_at > 60_000) run('UPDATE api_keys SET last_used_at = ? WHERE id = ?', t, row.id);
  return toKey(row);
}

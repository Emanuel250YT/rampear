import { createPublicKey, verify, type webcrypto } from 'node:crypto';
import { env } from '@/server/env';

/*
 * Cosmos Pay Auth on the server: the identity token a sign-in ends with (an EdDSA JWT signed with
 * keys that belong to Rampear's app alone) is checked here against the app's public key set, with
 * node:crypto and no JOSE library deciding which algorithms pass: EdDSA only, the app as audience,
 * the API as issuer, and the hour it lives. The person is the token's `sub` in Rampear's app.
 * Docs: dev.cosmospay.lat/docs/auth/identity-tokens.
 */

export class WalletAuthError extends Error {}

export interface WalletClaims {
  iss: string;
  aud: string | string[];
  sub: string;
  iat: number;
  exp: number;
  email: string;
  email_verified: boolean;
  name: string | null;
  picture: string | null;
  auth_method: string;
  wallets: Array<{ chain: string; address: string }>;
}

type Jwk = webcrypto.JsonWebKey & { kid?: string };

/** What the sign-in page needs: the app id is public, and so is the API it calls. */
export function walletAuthConfig(): { appId: string; api: string; keyEnv: 'prod' | 'dev' } | null {
  if (!env.walletAuthEnabled) return null;
  return { appId: env.COSMOS_WALLET_APP_ID!, api: env.walletAuthApi, keyEnv: env.COSMOS_WALLET_KEY_ENV };
}

const jwksUrl = (appId: string): string => `${env.walletAuthApi}/v1/wallet-apps/jwks/${appId}`;

let keyCache: { keys: Jwk[]; at: number } | null = null;
let publicKeyCache: { key: string; at: number } | null = null;

/** Forgets the cached key set and public key (tests). */
export function resetWalletKeys(): void {
  keyCache = null;
  publicKeyCache = null;
}

/**
 * The shared public key the sign-in page sends as its API key. It is public on purpose, but
 * Cosmos Pay's `/v1/public-key` answers CORS only to Cosmos Pay's own sites, so a browser on
 * Rampear cannot read it: the server does, and the page carries it. Kept ten minutes; on a
 * failed read the last good key, else null.
 */
export async function walletPublicKey(): Promise<string | null> {
  if (!env.walletAuthEnabled) return null;
  if (publicKeyCache && Date.now() - publicKeyCache.at < 600_000) return publicKeyCache.key;
  try {
    const response = await fetch(`${env.walletAuthApi}/v1/public-key?env=${env.COSMOS_WALLET_KEY_ENV}`, {
      signal: AbortSignal.timeout(5_000),
      headers: { accept: 'application/json' },
    });
    const { apiKey } = response.ok ? ((await response.json()) as { apiKey?: unknown }) : {};
    if (typeof apiKey !== 'string' || !apiKey) throw new WalletAuthError(`public key answered ${response.status}`);
    publicKeyCache = { key: apiKey, at: Date.now() };
    return apiKey;
  } catch (error) {
    console.error('[cosmos-wallet] public key:', error instanceof Error ? error.message : error);
    return publicKeyCache?.key ?? null;
  }
}

/** The app's keys; fetched again for a key id not seen yet (at most once a minute), so a rotation
 *  never signs anyone out, and every ten minutes otherwise, as the key set's cache header says. */
async function appKeys(appId: string, kid: string): Promise<Jwk[]> {
  const age = keyCache ? Date.now() - keyCache.at : Infinity;
  const known = keyCache?.keys.some((k) => k.kid === kid);
  if (keyCache && age < 600_000 && (known || age < 60_000)) return keyCache.keys;
  const response = await fetch(jwksUrl(appId), { signal: AbortSignal.timeout(10_000), headers: { accept: 'application/json' } });
  if (!response.ok) throw new WalletAuthError(`key set answered ${response.status}`);
  const { keys } = (await response.json()) as { keys?: Jwk[] };
  if (!Array.isArray(keys)) throw new WalletAuthError('key set without keys');
  keyCache = { keys, at: Date.now() };
  return keys;
}

const decodePart = <T>(part: string): T => JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as T;

export async function verifyIdentityToken(token: string, nowMs = Date.now()): Promise<WalletClaims> {
  const config = walletAuthConfig();
  if (!config) throw new WalletAuthError('Cosmos Pay Auth is off');
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) throw new WalletAuthError('malformed token');
  const [h, p, s] = parts as [string, string, string];
  let header: { alg?: string; kid?: string };
  let claims: Partial<WalletClaims>;
  try {
    header = decodePart(h);
    claims = decodePart(p);
  } catch {
    throw new WalletAuthError('malformed token');
  }
  if (header.alg !== 'EdDSA' || typeof header.kid !== 'string') throw new WalletAuthError('unexpected token algorithm');

  const jwk = (await appKeys(config.appId, header.kid)).find((k) => k.kid === header.kid && k.kty === 'OKP' && k.crv === 'Ed25519');
  if (!jwk?.x) throw new WalletAuthError('unknown signing key');
  const key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: jwk.x }, format: 'jwk' });
  if (!verify(null, Buffer.from(`${h}.${p}`), key, Buffer.from(s, 'base64url'))) throw new WalletAuthError('bad signature');

  const now = Math.floor(nowMs / 1000);
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (claims.iss !== config.api) throw new WalletAuthError('wrong issuer');
  if (!audiences.includes(config.appId)) throw new WalletAuthError('wrong audience');
  if (typeof claims.exp !== 'number' || claims.exp <= now - 30) throw new WalletAuthError('expired token');
  if (typeof claims.iat === 'number' && claims.iat > now + 60) throw new WalletAuthError('token from the future');
  if (typeof claims.sub !== 'string' || !claims.sub) throw new WalletAuthError('token without subject');
  if (typeof claims.email !== 'string' || claims.email_verified !== true) throw new WalletAuthError('token without a proven email');
  return { ...claims, wallets: Array.isArray(claims.wallets) ? claims.wallets : [] } as WalletClaims;
}

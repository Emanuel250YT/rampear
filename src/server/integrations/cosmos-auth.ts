import { createHash, createPublicKey, randomBytes, verify, type webcrypto } from 'node:crypto';
import { env } from '@/server/env';

/*
 * Cosmos accounts: Authentik's OpenID Connect, authorization code with PKCE, as Rampear's own
 * confidential client (provider "Rampear", sub_mode user_uuid). A person is the ID token's `sub`
 * (the Authentik user's UUID), never an email: the email only counts where `email_verified` is
 * true. JWTs are checked here with node:crypto (RS256 only), so no library decides which
 * algorithms or claims pass. Same design as the Cosmos Explorer's sign-in.
 */

export class CosmosAuthError extends Error {}

/** Binds a sign-in in flight to the browser that started it (path /auth, ten minutes). */
export const AUTH_STATE_COOKIE = 'rp_auth_state';

export interface CosmosAuthConfig {
  /** Always ends with "/", as Authentik's discovery document gives it. */
  issuer: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  signupFlow: string | null;
}

/** The sign-in configuration, or null when Cosmos accounts are off. */
export function cosmosAuthConfig(): CosmosAuthConfig | null {
  if (!env.cosmosAuthEnabled) return null;
  const issuer = env.COSMOS_AUTH_ISSUER!;
  return {
    issuer: issuer.endsWith('/') ? issuer : `${issuer}/`,
    clientId: env.COSMOS_AUTH_CLIENT_ID!,
    clientSecret: env.COSMOS_AUTH_CLIENT_SECRET!,
    redirectUri: env.COSMOS_AUTH_REDIRECT_URI ?? new URL('/auth/callback', env.APP_URL).toString(),
    signupFlow: env.COSMOS_AUTH_SIGNUP_FLOW && /^[a-z0-9-]+$/.test(env.COSMOS_AUTH_SIGNUP_FLOW) ? env.COSMOS_AUTH_SIGNUP_FLOW : null,
  };
}

export const randomToken = (bytes = 32): string => randomBytes(bytes).toString('base64url');
export const sha256 = (text: string): string => createHash('sha256').update(text).digest('base64url');
/** The S256 code challenge of a PKCE verifier. */
export const pkceChallenge = (verifier: string): string => sha256(verifier);

/* ---------------------------------------------------------------- discovery and keys */

export interface Discovery {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  end_session_endpoint?: string;
}

export type Jwk = webcrypto.JsonWebKey & { kid?: string };

const CACHE_MS = 3_600_000;
const discoveries = new Map<string, { value: Discovery; at: number }>();
const keySets = new Map<string, { keys: Jwk[]; at: number }>();

/** Forgets cached discovery documents and keys (tests). */
export function resetCosmosAuthCache(): void {
  discoveries.clear();
  keySets.clear();
}

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000), headers: { accept: 'application/json', ...init?.headers } });
  if (!response.ok) throw new CosmosAuthError(`${new URL(url).pathname} answered ${response.status}`);
  return (await response.json()) as T;
}

export async function discover(issuer: string): Promise<Discovery> {
  const cached = discoveries.get(issuer);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  const value = await getJson<Discovery>(`${issuer}.well-known/openid-configuration`);
  if (value.issuer !== issuer) throw new CosmosAuthError('discovery issuer mismatch');
  discoveries.set(issuer, { value, at: Date.now() });
  return value;
}

/** The provider's signing keys; fetched again when a token names a key not seen yet (at most once a
 *  minute), so a key rotation never locks people out. */
export async function signingKeys(discovery: Discovery, kid: string | undefined): Promise<Jwk[]> {
  const cached = keySets.get(discovery.jwks_uri);
  const known = cached && (!kid || cached.keys.some((k) => k.kid === kid));
  if (cached && (known || Date.now() - cached.at < 60_000) && Date.now() - cached.at < CACHE_MS) return cached.keys;
  const { keys } = await getJson<{ keys: Jwk[] }>(discovery.jwks_uri);
  keySets.set(discovery.jwks_uri, { keys, at: Date.now() });
  return keys;
}

/* ---------------------------------------------------------------- authorization and code exchange */

export function authorizeUrl(discovery: Discovery, config: CosmosAuthConfig, request: { state: string; nonce: string; verifier: string }): string {
  const url = new URL(discovery.authorization_endpoint);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    scope: 'openid profile email',
    state: request.state,
    nonce: request.nonce,
    code_challenge: pkceChallenge(request.verifier),
    code_challenge_method: 'S256',
  }).toString();
  return url.toString();
}

/**
 * The same authorization request, but opening Authentik's sign-up flow first: the flow ends by
 * signing the new person in and following `next`, which has to be a path on Authentik's own host.
 */
export function signupUrl(authorize: string, flowSlug: string): string {
  const target = new URL(authorize);
  const url = new URL(`/if/flow/${flowSlug}/`, target.origin);
  url.searchParams.set('next', `${target.pathname}${target.search}`);
  return url.toString();
}

export interface TokenSet {
  id_token: string;
  access_token: string;
}

export async function exchangeCode(discovery: Discovery, config: CosmosAuthConfig, code: string, verifier: string): Promise<TokenSet> {
  const basic = Buffer.from(`${encodeURIComponent(config.clientId)}:${encodeURIComponent(config.clientSecret)}`).toString('base64');
  const tokens = await getJson<Partial<TokenSet>>(discovery.token_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: `Basic ${basic}` },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: config.redirectUri, code_verifier: verifier }).toString(),
  });
  if (typeof tokens.id_token !== 'string' || typeof tokens.access_token !== 'string') throw new CosmosAuthError('token response without tokens');
  return tokens as TokenSet;
}

/* ---------------------------------------------------------------- JWT verification */

export interface IdClaims {
  iss: string;
  sub: string;
  aud: string | string[];
  exp: number;
  iat?: number;
  nbf?: number;
  nonce?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  preferred_username?: string;
}

export interface VerifyOptions {
  issuer: string;
  audience: string;
  nonce: string;
  /** Seconds since the epoch. */
  now?: number;
  leeway?: number;
}

function segment<T>(text: string): T {
  try {
    return JSON.parse(Buffer.from(text, 'base64url').toString('utf8')) as T;
  } catch {
    throw new CosmosAuthError('malformed token');
  }
}

/** The key id a token names, to pick the signing key. */
export function tokenKid(token: string): string | undefined {
  const kid = segment<{ kid?: unknown }>(token.split('.')[0] ?? '').kid;
  return typeof kid === 'string' ? kid : undefined;
}

/** Checks an RS256 JWT against a key set and the expected issuer, audience, time and nonce; returns
 *  its claims or throws CosmosAuthError. Pure: the keys and the clock come in. */
export function verifyIdToken(token: string, keys: Jwk[], options: VerifyOptions): IdClaims {
  const parts = token.split('.');
  if (parts.length !== 3) throw new CosmosAuthError('malformed token');
  const [h, p, s] = parts as [string, string, string];
  const header = segment<{ alg?: string; kid?: string }>(h);
  if (header.alg !== 'RS256') throw new CosmosAuthError('unexpected algorithm');
  const candidates = keys.filter((k) => k.kty === 'RSA' && (!k.use || k.use === 'sig') && (!k.alg || k.alg === 'RS256'));
  const jwk = header.kid ? candidates.find((k) => k.kid === header.kid) : candidates.length === 1 ? candidates[0] : undefined;
  if (!jwk) throw new CosmosAuthError('unknown signing key');
  const key = createPublicKey({ key: jwk, format: 'jwk' });
  if (!verify('RSA-SHA256', Buffer.from(`${h}.${p}`), key, Buffer.from(s, 'base64url'))) throw new CosmosAuthError('bad signature');
  const claims = segment<IdClaims>(p);
  const now = options.now ?? Math.floor(Date.now() / 1000);
  const leeway = options.leeway ?? 60;
  if (claims.iss !== options.issuer) throw new CosmosAuthError('unexpected issuer');
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(options.audience)) throw new CosmosAuthError('unexpected audience');
  if (typeof claims.exp !== 'number' || claims.exp + leeway < now) throw new CosmosAuthError('expired');
  if (typeof claims.nbf === 'number' && claims.nbf - leeway > now) throw new CosmosAuthError('not yet valid');
  if (typeof claims.iat === 'number' && claims.iat - leeway > now) throw new CosmosAuthError('issued in the future');
  if (claims.nonce !== options.nonce) throw new CosmosAuthError('nonce mismatch');
  if (typeof claims.sub !== 'string' || !claims.sub) throw new CosmosAuthError('no subject');
  return claims;
}

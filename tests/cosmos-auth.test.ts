import { createHash, createSign, generateKeyPairSync } from 'node:crypto';
import type { APIContext, AstroCookies } from 'astro';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Cosmos accounts configured for this file only (env.ts reads process.env when first imported).
vi.hoisted(() => {
  process.env.COSMOS_AUTH_ISSUER = 'https://auth.test/application/o/rampear/';
  process.env.COSMOS_AUTH_CLIENT_ID = 'rampear-client';
  process.env.COSMOS_AUTH_CLIENT_SECRET = 'client-secret';
  process.env.COSMOS_AUTH_SIGNUP_FLOW = 'cosmos-pay-enrollment';
  process.env.ADMIN_EMAILS = 'admin@rampear.example,jefa@rampear.example';
});

import { createSession, readSession } from '@/server/auth';
import { CosmosAccountError, userForCosmosAccount } from '@/server/domain/cosmos-account';
import { safeReturnPath } from '@/server/http';
import { resetCosmosAuthCache, signupUrl, verifyIdToken, type IdClaims, type Jwk } from '@/server/integrations/cosmos-auth';
import { createUser, findUserByAuthSub, getUser, markEmailVerified } from '@/server/repos/users';
import { GET as callback } from '@/pages/auth/callback';
import { GET as login } from '@/pages/auth/login';

vi.spyOn(console, 'error').mockImplementation(() => undefined);

const ISSUER = 'https://auth.test/application/o/rampear/';
const CLIENT = 'rampear-client';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
const JWK: Jwk = { ...(publicKey.export({ format: 'jwk' }) as Jwk), kid: 'k1', use: 'sig', alg: 'RS256' };

const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
function sign(claims: object, header: Record<string, unknown> = { alg: 'RS256', kid: 'k1', typ: 'JWT' }, key = privateKey): string {
  const body = `${b64(header)}.${b64(claims)}`;
  return `${body}.${createSign('RSA-SHA256').update(body).sign(key).toString('base64url')}`;
}
const nowS = () => Math.floor(Date.now() / 1000);
const claimsFor = (over: Partial<IdClaims> = {}): IdClaims => ({ iss: ISSUER, aud: CLIENT, sub: `sub-${++seq}`, exp: nowS() + 300, iat: nowS(), nonce: 'n1', ...over });
let seq = 0;

/* A tiny Authentik: discovery, keys and the token endpoint, which signs the claims set by the test. */
let tokenClaims: object = {};
const tokenRequests: URLSearchParams[] = [];
beforeEach(() => {
  resetCosmosAuthCache();
  tokenRequests.length = 0;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url === `${ISSUER}.well-known/openid-configuration`) {
      return Response.json({ issuer: ISSUER, authorization_endpoint: 'https://auth.test/application/o/authorize/', token_endpoint: 'https://auth.test/application/o/token/', jwks_uri: `${ISSUER}jwks/` });
    }
    if (url === `${ISSUER}jwks/`) return Response.json({ keys: [JWK] });
    if (url === 'https://auth.test/application/o/token/' && init?.method === 'POST') {
      const auth = new Headers(init.headers).get('authorization');
      if (auth !== `Basic ${Buffer.from(`${CLIENT}:client-secret`).toString('base64')}`) return Response.json({ error: 'invalid_client' }, { status: 401 });
      const body = new URLSearchParams(String(init.body));
      tokenRequests.push(body);
      return Response.json({ id_token: sign(tokenClaims), access_token: 'access', token_type: 'Bearer' });
    }
    return new Response('not found', { status: 404 });
  });
});

describe('ID token checks', () => {
  const keys = [JWK];
  const opts = { issuer: ISSUER, audience: CLIENT, nonce: 'n1' };

  it('accepts a token Authentik signed for Rampear', () => {
    expect(verifyIdToken(sign(claimsFor({ sub: 'abc' })), keys, opts).sub).toBe('abc');
  });

  it('refuses another key, issuer, audience, nonce, an expired token and other algorithms', () => {
    expect(() => verifyIdToken(sign(claimsFor(), undefined, other.privateKey), keys, opts)).toThrow('bad signature');
    expect(() => verifyIdToken(sign(claimsFor({ iss: 'https://evil.test/' })), keys, opts)).toThrow('unexpected issuer');
    expect(() => verifyIdToken(sign(claimsFor({ aud: 'explorer' })), keys, opts)).toThrow('unexpected audience');
    expect(() => verifyIdToken(sign(claimsFor({ nonce: 'n2' })), keys, opts)).toThrow('nonce mismatch');
    expect(() => verifyIdToken(sign(claimsFor({ exp: nowS() - 600 })), keys, opts)).toThrow('expired');
    const unsigned = `${b64({ alg: 'none' })}.${b64(claimsFor())}.`;
    expect(() => verifyIdToken(unsigned, keys, opts)).toThrow('unexpected algorithm');
    expect(() => verifyIdToken(sign(claimsFor(), { alg: 'RS256', kid: 'unknown' }), keys, opts)).toThrow('unknown signing key');
  });

  it('opens the sign-up flow with the authorization request as its next step', () => {
    const url = new URL(signupUrl('https://auth.test/application/o/authorize/?client_id=x&state=s', 'cosmos-pay-enrollment'));
    expect(url.origin + url.pathname).toBe('https://auth.test/if/flow/cosmos-pay-enrollment/');
    expect(url.searchParams.get('next')).toBe('/application/o/authorize/?client_id=x&state=s');
  });
});

describe('which Rampear user a Cosmos account is', () => {
  it('creates a user tied to the subject, with the email confirmed when Authentik says so', () => {
    const { user, outcome } = userForCosmosAccount(claimsFor({ sub: 'new-1', email: 'Ana@Example.com', email_verified: true, name: 'Ana Pérez' }), 'business');
    expect(outcome).toBe('created');
    expect(user).toMatchObject({ email: 'ana@example.com', authSub: 'new-1', accountType: 'business', name: 'Ana Pérez', role: 'user' });
    expect(user.emailVerifiedAt).not.toBeNull();
    expect(userForCosmosAccount(claimsFor({ sub: 'new-1', email: 'ana@example.com', email_verified: true }), 'person')).toMatchObject({ outcome: 'returning', user: { id: user.id } });
  });

  it('leaves an unverified email for Rampear to confirm, and never makes it an admin', () => {
    const { user } = userForCosmosAccount(claimsFor({ sub: 'new-2', email: 'admin@rampear.example', email_verified: false }), 'person');
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.role).toBe('user');
  });

  it('ties an existing password account only through a verified email', () => {
    const old = createUser({ email: 'lucia@example.com', passwordHash: 'scrypt$x', name: 'Lucía', country: 'AR', role: 'user' });
    expect(() => userForCosmosAccount(claimsFor({ email: 'lucia@example.com', email_verified: false }), 'person')).toThrow(CosmosAccountError);
    expect(getUser(old.id)!.authSub).toBeNull();
    const { user, outcome } = userForCosmosAccount(claimsFor({ sub: 'lucia-sub', email: 'lucia@example.com', email_verified: true }), 'person');
    expect(outcome).toBe('linked');
    expect(user.id).toBe(old.id);
    expect(findUserByAuthSub('lucia-sub')!.id).toBe(old.id);
    // A second Cosmos account with the same email cannot take it over.
    expect(() => userForCosmosAccount(claimsFor({ sub: 'intruder', email: 'lucia@example.com', email_verified: true }), 'person')).toThrow('email_taken');
  });

  it('refuses an account with no email', () => {
    expect(() => userForCosmosAccount(claimsFor({ email: undefined }), 'person')).toThrow('no_email');
  });
});

describe('admin by email', () => {
  it('needs the email confirmed', () => {
    const user = createUser({ email: 'jefa@rampear.example', passwordHash: 'x', name: 'Jefa', country: 'AR', role: 'user' });
    const cookies = jar();
    createSession(cookies, user.id);
    expect(readSession(cookies)!.role).toBe('user');
    markEmailVerified(user.id);
    expect(readSession(cookies)!.role).toBe('admin');
  });
});

describe('return paths', () => {
  it('keep same-site paths and refuse the rest', () => {
    expect(safeReturnPath('/app/operaciones?x=1')).toBe('/app/operaciones?x=1');
    for (const bad of ['//evil.example', '/\t/evil.example', '/\\evil.example', 'https://evil.example', '/\n/evil.example']) expect(safeReturnPath(bad)).toBe('/app');
  });
});

/* ---------------------------------------------------------------- the routes, end to end */

function jar(initial: Record<string, string> = {}): AstroCookies & { values: Map<string, string> } {
  const values = new Map(Object.entries(initial));
  return {
    values,
    get: (name: string) => (values.has(name) ? { value: values.get(name)! } : undefined),
    set: (name: string, value: string) => void values.set(name, value),
    delete: (name: string) => void values.delete(name),
    has: (name: string) => values.has(name),
  } as unknown as AstroCookies & { values: Map<string, string> };
}

function context(url: string, cookies: ReturnType<typeof jar>): APIContext {
  return {
    url: new URL(url),
    request: new Request(url),
    clientAddress: '127.0.0.1',
    cookies,
    redirect: (location: string, status = 302) => new Response(null, { status, headers: { location } }),
  } as unknown as APIContext;
}

async function startSignIn(path: string) {
  const cookies = jar();
  const res = await login(context(`http://localhost:4330${path}`, cookies));
  expect(res.status).toBe(302);
  return { cookies, location: new URL(res.headers.get('location')!) };
}

describe('sign-in routes', () => {
  it('signs in with PKCE, state and nonce, and starts a Rampear session', async () => {
    const { cookies, location } = await startSignIn('/auth/login?volver=%2Fapp%2Fvender');
    expect(location.origin + location.pathname).toBe('https://auth.test/application/o/authorize/');
    expect(location.searchParams.get('code_challenge_method')).toBe('S256');
    expect(location.searchParams.get('redirect_uri')).toBe('http://localhost:4330/auth/callback');
    const state = location.searchParams.get('state')!;
    tokenClaims = claimsFor({ sub: 'route-1', email: 'route1@example.com', email_verified: true, nonce: location.searchParams.get('nonce')! });

    const res = await callback(context(`http://localhost:4330/auth/callback?code=abc&state=${state}`, cookies));
    expect(res.headers.get('location')).toBe('/app/vender');
    // The verifier sent with the code matches the challenge of the authorization request.
    const verifier = tokenRequests[0]!.get('code_verifier')!;
    expect(createHash('sha256').update(verifier).digest('base64url')).toBe(location.searchParams.get('code_challenge'));
    expect(cookies.values.get('rp_session')).toBeTruthy();
    expect(findUserByAuthSub('route-1')!.email).toBe('route1@example.com');
    // The same state cannot be used twice.
    const again = await callback(context(`http://localhost:4330/auth/callback?code=abc&state=${state}`, jar({ rp_auth_state: state })));
    expect(again.headers.get('location')).toBe('/auth/error?motivo=vencido');
  });

  it('opens sign-up for a business and creates a business account', async () => {
    const { cookies, location } = await startSignIn('/auth/login?registro=1&tipo=empresa');
    expect(location.pathname).toBe('/if/flow/cosmos-pay-enrollment/');
    const authorize = new URL(location.searchParams.get('next')!, 'https://auth.test');
    tokenClaims = claimsFor({ sub: 'route-2', email: 'empresa@example.com', email_verified: true, nonce: authorize.searchParams.get('nonce')! });
    await callback(context(`http://localhost:4330/auth/callback?code=abc&state=${authorize.searchParams.get('state')}`, cookies));
    expect(findUserByAuthSub('route-2')!.accountType).toBe('business');
  });

  it('refuses a callback from another browser or with a token for another request', async () => {
    const { location } = await startSignIn('/auth/login');
    const state = location.searchParams.get('state')!;
    const stranger = await callback(context(`http://localhost:4330/auth/callback?code=abc&state=${state}`, jar()));
    expect(stranger.headers.get('location')).toBe('/auth/error?motivo=vencido');

    const second = await startSignIn('/auth/login');
    tokenClaims = claimsFor({ sub: 'route-3', email: 'route3@example.com', email_verified: true, nonce: 'someone-elses-nonce' });
    const res = await callback(context(`http://localhost:4330/auth/callback?code=abc&state=${second.location.searchParams.get('state')}`, second.cookies));
    expect(res.headers.get('location')).toBe('/auth/error?motivo=caido');
    expect(findUserByAuthSub('route-3')).toBeNull();
  });

  it('goes home when the person cancels at Authentik', async () => {
    const { cookies, location } = await startSignIn('/auth/login');
    const res = await callback(context(`http://localhost:4330/auth/callback?error=access_denied&state=${location.searchParams.get('state')}`, cookies));
    expect(res.headers.get('location')).toBe('/');
  });
});

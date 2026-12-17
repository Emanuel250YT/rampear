import { generateKeyPairSync, sign as edSign } from 'node:crypto';
import type { APIContext, AstroCookies } from 'astro';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Cosmos Pay Auth configured for this file only (env.ts reads process.env when first imported).
vi.hoisted(() => {
  process.env.COSMOS_WALLET_APP_ID = 'app_00112233445566778899aabb';
  process.env.COSMOS_GATEWAY_URL = 'https://api.cosmos.test/cosmos-api';
  process.env.APP_URL = 'http://localhost:4330';
});

import {
  addressesOf,
  deriveKeys,
  familyOf,
  isValidPhrase,
  linkMessage,
  newPhrase,
  openPhrase,
  sealPhrase,
  signInMessage,
  signMessage,
  verifyMessage,
  WALLET_FAMILIES,
  WrongPassword,
  type WalletFamily,
} from '@/lib/cosmos-wallet';
import { readSession, SESSION_COOKIE } from '@/server/auth';
import { env } from '@/server/env';
import { resetWalletKeys, verifyIdentityToken, walletPublicKey } from '@/server/integrations/cosmos-wallet';
import { createUser, findUserByAuthSub } from '@/server/repos/users';
import { ownAddressOn, ownWallet } from '@/server/repos/wallets';
import { POST as finishSignIn } from '@/pages/auth/cosmos';

vi.spyOn(console, 'error').mockImplementation(() => undefined);

const APP = 'app_00112233445566778899aabb';
const API = 'https://api.cosmos.test/cosmos-api';
const HARDHAT = 'test test test test test test test test test test test junk';

/* ---------------------------------------------------------------- the wallet */

describe('wallet keys and addresses', () => {
  it('derives the standard addresses other wallets show for the same words', () => {
    const hardhat = addressesOf(deriveKeys(HARDHAT));
    expect(hardhat.evm).toBe('0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266');
    expect(hardhat.tron).toBe('TWer2Ygk5TEheHp3TPuYeqxmB6SsGZmaL6');
    // SEP-0005 test vector 1, account 0.
    const sep5 = addressesOf(deriveKeys('illness spike retreat truth genius clock brain pass fit cave bargain toe'));
    expect(sep5.stellar).toBe('GDRXE2BQUC3AZNPVFSCEZ76NJ3WWL25FYFK6RGZGIEKWE4SOOHSUJUJ6');
    expect(hardhat.solana).toMatch(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
  });

  it('makes valid 12-word phrases and refuses broken ones', () => {
    const phrase = newPhrase();
    expect(phrase.split(' ')).toHaveLength(12);
    expect(isValidPhrase(phrase)).toBe(true);
    expect(isValidPhrase(`  ${phrase.toUpperCase()}  `)).toBe(true);
    // Broken phrases from BIP-39's own test vector: a random phrase reversed keeps a valid checksum
    // one time in sixteen, which made this test fail now and then.
    const vector = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
    expect(isValidPhrase(vector)).toBe(true);
    expect(isValidPhrase(vector.split(' ').reverse().join(' '))).toBe(false);
    expect(isValidPhrase(vector.replace(/about$/, 'abandon'))).toBe(false);
    expect(isValidPhrase(vector.split(' ').slice(1).join(' '))).toBe(false);
  });

  it('maps gateway networks to the address that receives on them', () => {
    expect(familyOf('tron')).toBe('tron');
    expect(familyOf('stellar')).toBe('stellar');
    expect(familyOf('solana')).toBe('solana');
    expect(familyOf('base')).toBe('evm');
    expect(familyOf('monad')).toBe('evm');
    expect(familyOf('btc')).toBeNull();
  });
});

describe('wallet signatures', () => {
  const keys = deriveKeys(HARDHAT);
  const addresses = addressesOf(keys);

  it('signs EIP-191 messages the way Ethereum wallets do', () => {
    const known = Uint8Array.from(Buffer.from('4c0883a69102937d6231471b5dbb6204fe5129617082792ae468d01a3f362318', 'hex'));
    expect(signMessage('evm', { ...keys, evm: known }, 'Some data')).toBe(
      '0xb91467e570a6466aa9e9876cbcd013baba02900b8979d43fe208a4a4f339f5fd6007e74cd82e037b800186422fc2da167c747ef045e5d18a5f5d4300f8e1a0291c',
    );
  });

  it.each(WALLET_FAMILIES)('verifies %s signatures and refuses changed messages or other addresses', (family: WalletFamily) => {
    const message = linkMessage('user-1', family, addresses[family], '2026-12-16T00:00:00.000Z');
    const signature = signMessage(family, keys, message);
    expect(verifyMessage(family, addresses[family], message, signature)).toBe(true);
    expect(verifyMessage(family, addresses[family], `${message}.`, signature)).toBe(false);
    const stranger = addressesOf(deriveKeys(newPhrase()))[family];
    expect(verifyMessage(family, stranger, message, signature)).toBe(false);
    expect(verifyMessage(family, addresses[family], message, 'garbage')).toBe(false);
  });

  it("writes Cosmos Pay's sign-in message byte for byte", () => {
    expect(signInMessage(APP, ' Ana@Example.COM ', 'GABC', '2026-12-16T03:00:00.000Z')).toBe(
      `Cosmos Pay Wallet sign-in\napp: ${APP}\nemail: ana@example.com\naccount: GABC\nat: 2026-12-16T03:00:00.000Z`,
    );
  });
});

describe('the sealed copy', () => {
  it('opens with its password only', async () => {
    const box = await sealPhrase(HARDHAT, 'clave segura 1');
    const parsed = JSON.parse(box);
    expect(parsed).toMatchObject({ v: 4, slots: [{ kind: 'password', kdf: 'argon2id', m: 65536, t: 3, p: 1 }] });
    expect(box).not.toContain('junk');
    expect(box.length).toBeLessThan(8192);
    expect(await openPhrase(box, 'clave segura 1')).toBe(HARDHAT);
    await expect(openPhrase(box, 'clave segura 2')).rejects.toBeInstanceOf(WrongPassword);
  }, 20_000);
});

/* ---------------------------------------------------------------- identity tokens */

const appKey = generateKeyPairSync('ed25519');
const otherKey = generateKeyPairSync('ed25519');
const JWK = { ...appKey.publicKey.export({ format: 'jwk' }), kid: 'k1', use: 'sig', alg: 'EdDSA' };
const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const nowS = () => Math.floor(Date.now() / 1000);

function token(claims: Record<string, unknown>, header: Record<string, unknown> = { alg: 'EdDSA', kid: 'k1', typ: 'JWT' }, key = appKey.privateKey): string {
  const body = `${b64(header)}.${b64(claims)}`;
  return `${body}.${edSign(null, Buffer.from(body), key).toString('base64url')}`;
}

let seq = 0;
const claimsFor = (over: Record<string, unknown> = {}) => ({
  iss: API,
  aud: APP,
  sub: `cm${++seq}`,
  iat: nowS(),
  exp: nowS() + 3600,
  email: `cliente${seq}@example.com`,
  email_verified: true,
  name: 'Cliente',
  picture: null,
  auth_method: 'google',
  wallets: [],
  ...over,
});

beforeEach(() => {
  resetWalletKeys();
  vi.stubGlobal('fetch', async (url: string) => {
    if (url === `${API}/v1/wallet-apps/jwks/${APP}`) return Response.json({ keys: [JWK] });
    return new Response('not found', { status: 404 });
  });
});

describe('the shared public key', () => {
  it('is read by the server, kept ten minutes, and the last good one survives a failed read', async () => {
    let calls = 0;
    let answer: () => Response = () => Response.json({ env: 'prod', apiKey: 'pk_one' });
    vi.stubGlobal('fetch', async (url: string) => {
      if (url !== `${API}/v1/public-key?env=prod`) return new Response('not found', { status: 404 });
      calls += 1;
      return answer();
    });
    const now = vi.spyOn(Date, 'now');
    try {
      now.mockReturnValue(1_000_000);
      expect(await walletPublicKey()).toBe('pk_one');
      answer = () => Response.json({ env: 'prod', apiKey: 'pk_two' });
      now.mockReturnValue(1_000_000 + 599_000);
      expect(await walletPublicKey()).toBe('pk_one');
      expect(calls).toBe(1);
      now.mockReturnValue(1_000_000 + 601_000);
      expect(await walletPublicKey()).toBe('pk_two');
      answer = () => new Response('busy', { status: 503 });
      now.mockReturnValue(1_000_000 + 1_300_000);
      expect(await walletPublicKey()).toBe('pk_two');
      expect(calls).toBe(3);
    } finally {
      now.mockRestore();
    }
  });

  it('is null when it was never read', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('network down');
    });
    expect(await walletPublicKey()).toBeNull();
  });
});

describe('identity token checks', () => {
  it('accepts a token Cosmos Pay signed for Rampear', async () => {
    const claims = await verifyIdentityToken(token(claimsFor({ sub: 'cm-ok' })));
    expect(claims.sub).toBe('cm-ok');
    expect(env.walletAuthEnabled).toBe(true);
    expect(env.cosmosAuthEnabled).toBe(false);
  });

  it('refuses another key, issuer, audience, an expired token, other algorithms and unproven emails', async () => {
    await expect(verifyIdentityToken(token(claimsFor(), undefined, otherKey.privateKey))).rejects.toThrow('bad signature');
    await expect(verifyIdentityToken(token(claimsFor({ iss: 'https://evil.test' })))).rejects.toThrow('wrong issuer');
    await expect(verifyIdentityToken(token(claimsFor({ aud: 'app_ffffffffffffffffffffffff' })))).rejects.toThrow('wrong audience');
    await expect(verifyIdentityToken(token(claimsFor({ exp: nowS() - 600 })))).rejects.toThrow('expired');
    await expect(verifyIdentityToken(token(claimsFor({ email_verified: false })))).rejects.toThrow('proven email');
    await expect(verifyIdentityToken(token(claimsFor(), { alg: 'HS256', kid: 'k1' }))).rejects.toThrow('algorithm');
    await expect(verifyIdentityToken(`${b64({ alg: 'none', kid: 'k1' })}.${b64(claimsFor())}.`)).rejects.toThrow();
    await expect(verifyIdentityToken(token(claimsFor(), { alg: 'EdDSA', kid: 'unknown' }))).rejects.toThrow('unknown signing key');
  });
});

/* ---------------------------------------------------------------- the session route, end to end */

function jar(): AstroCookies & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    get: (name: string) => (values.has(name) ? { value: values.get(name)! } : undefined),
    set: (name: string, value: string) => void values.set(name, value),
    delete: (name: string) => void values.delete(name),
    has: (name: string) => values.has(name),
  } as unknown as AstroCookies & { values: Map<string, string> };
}

function post(body: unknown, origin = 'http://localhost:4330'): { ctx: APIContext; cookies: ReturnType<typeof jar> } {
  const cookies = jar();
  const url = 'http://localhost:4330/auth/cosmos';
  const request = new Request(url, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { cookies, ctx: { url: new URL(url), request, clientAddress: `10.0.0.${++seq % 250}`, cookies } as unknown as APIContext };
}

/** What the sign-in page sends: the token and every address signed by its key. */
function signInBody(phrase: string, over: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
  const keys = deriveKeys(phrase);
  const addresses = addressesOf(keys);
  const claims = claimsFor({ wallets: [{ chain: 'stellar', address: addresses.stellar }], ...over });
  const signedAt = new Date().toISOString();
  const proofs = Object.fromEntries(
    WALLET_FAMILIES.map((f) => [f, { address: addresses[f], signature: signMessage(f, keys, linkMessage(claims.sub as string, f, addresses[f], signedAt)) }]),
  );
  return { body: { identityToken: token(claims), signedAt, proofs, terms: true, next: '/app/comprar', ...extra }, claims, addresses };
}

describe('POST /auth/cosmos', () => {
  it('creates the customer with their own wallet and starts a session', async () => {
    const phrase = newPhrase();
    const { body, claims, addresses } = signInBody(phrase, {}, { accountType: 'business' });
    const { ctx, cookies } = post(body);
    const res = await finishSignIn(ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ next: '/app/comprar', outcome: 'created' });
    const user = findUserByAuthSub(`cw:${claims.sub}`)!;
    expect(user).toMatchObject({ email: claims.email, accountType: 'business' });
    expect(user.emailVerifiedAt).toBeTruthy();
    expect(cookies.values.has(SESSION_COOKIE)).toBe(true);
    expect(readSession(cookies)!.id).toBe(user.id);
    expect(ownWallet(user.id)).toEqual(addresses);
    expect(ownAddressOn(user.id, 'base')).toBe(addresses.evm);
    expect(ownAddressOn(user.id, 'tron')).toBe(addresses.tron);

    // Signing in again finds the same customer.
    const again = signInBody(phrase, { sub: claims.sub, email: claims.email });
    const second = await finishSignIn(post({ ...again.body, terms: false }).ctx);
    expect(second.status).toBe(200);
    expect((await second.json()).outcome).toBe('returning');
  });

  it('asks a new customer to accept the terms', async () => {
    const { body } = signInBody(newPhrase(), {}, { terms: false });
    const res = await finishSignIn(post(body).ctx);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('terms');
  });

  it('links a password account with the same proven email', async () => {
    const holder = createUser({ email: 'previa@example.com', passwordHash: 'scrypt$x', name: 'Previa', country: 'AR', role: 'user' });
    const { body, claims } = signInBody(newPhrase(), { email: 'previa@example.com' }, { terms: false });
    const res = await finishSignIn(post(body).ctx);
    expect(res.status).toBe(200);
    expect((await res.json()).outcome).toBe('linked');
    expect(findUserByAuthSub(`cw:${claims.sub}`)?.id).toBe(holder.id);
  });

  it('refuses a missing or wrong signature, a wallet Cosmos Pay did not vouch for and a stale clock', async () => {
    const phrase = newPhrase();
    const { body } = signInBody(phrase);
    const tampered = { ...body, proofs: { ...body.proofs, evm: { ...body.proofs.evm!, signature: body.proofs.tron!.signature } } };
    expect((await finishSignIn(post(tampered).ctx)).status).toBe(400);
    const { tron: _, ...missing } = body.proofs;
    expect((await finishSignIn(post({ ...body, proofs: missing }).ctx)).status).toBe(400);
    const foreign = signInBody(phrase, { wallets: [{ chain: 'stellar', address: addressesOf(deriveKeys(newPhrase())).stellar }] });
    expect((await (await finishSignIn(post(foreign.body).ctx)).json()).error).toBe('proof');
    const stale = { ...body, signedAt: new Date(Date.now() - 30 * 60_000).toISOString() };
    expect((await (await finishSignIn(post(stale).ctx)).json()).error).toBe('clock');
  });

  it("refuses a wallet that is another customer's", async () => {
    const phrase = newPhrase();
    expect((await finishSignIn(post(signInBody(phrase).body).ctx)).status).toBe(200);
    const res = await finishSignIn(post(signInBody(phrase).body).ctx);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('address_taken');
  });

  it('only answers Rampear pages', async () => {
    const { body } = signInBody(newPhrase());
    expect((await finishSignIn(post(body, 'https://evil.example').ctx)).status).toBe(403);
  });
});

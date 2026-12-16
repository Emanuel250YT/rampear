import type { APIRoute } from 'astro';
import { linkMessage, verifyMessage, WALLET_FAMILIES, type WalletFamily } from '@/lib/cosmos-wallet';
import { allow, createSession } from '@/server/auth';
import { CosmosAccountError, userForIdentity } from '@/server/domain/cosmos-account';
import { env } from '@/server/env';
import { clientIp, json, safeReturnPath } from '@/server/http';
import { verifyIdentityToken, WalletAuthError } from '@/server/integrations/cosmos-wallet';
import { audit } from '@/server/repos/payments';
import { findUserByAuthSub, findUserByEmail } from '@/server/repos/users';
import { saveOwnWallet, type OwnWallet } from '@/server/repos/wallets';

export const prerender = false;

/** Cosmos Pay Auth subjects are kept apart from the Authentik ones in users.auth_sub. */
const WALLET_SUBJECT_PREFIX = 'cw:';

const PROBLEMS = {
  no_email: 'Tu cuenta no tiene un email confirmado.',
  email_unverified: 'Confirmá tu email para seguir.',
  email_taken: 'Ese email ya está vinculado a otra cuenta de Rampear.',
} as const;

interface Body {
  identityToken?: unknown;
  signedAt?: unknown;
  proofs?: Partial<Record<WalletFamily, { address?: unknown; signature?: unknown }>>;
  accountType?: unknown;
  terms?: unknown;
  next?: unknown;
}

const fail = (error: string, message: string, status = 400): Response => json({ error, message }, status);

/*
 * The end of a sign-in with Cosmos Pay Auth. The page has signed the person in (Google or an emailed
 * code), opened or made their wallet on the device and received an identity token; it sends that
 * token plus one signature per address of the wallet. Rampear checks the token against its app's
 * key set and each signature against its address, then the person is the token's subject: an
 * existing customer, a password account with the same proven email (linked once), or a new one.
 */
export const POST: APIRoute = async (ctx) => {
  if (!env.walletAuthEnabled) return fail('off', 'El ingreso con billetera no está activo.', 404);
  // Only Rampear's own pages: a JSON body cannot be sent cross-site without the browser asking first.
  const origin = ctx.request.headers.get('origin');
  const allowed = new Set([new URL(env.APP_URL).origin, ...(env.isProduction ? [] : [ctx.url.origin])]);
  if (!origin || !allowed.has(origin) || !ctx.request.headers.get('content-type')?.startsWith('application/json')) {
    return fail('origin', 'Pedido no válido.', 403);
  }
  if (!allow(`wallet-auth:${clientIp(ctx)}`, 30, 15 * 60_000)) return fail('busy', 'Demasiados intentos. Esperá unos minutos.', 429);

  let body: Body;
  try {
    body = (await ctx.request.json()) as Body;
  } catch {
    return fail('body', 'Pedido no válido.');
  }
  if (typeof body.identityToken !== 'string' || typeof body.signedAt !== 'string') return fail('body', 'Pedido no válido.');

  let claims;
  try {
    claims = await verifyIdentityToken(body.identityToken);
  } catch (error) {
    console.error('[auth] wallet token:', error instanceof Error ? error.message : error);
    return fail('token', 'No pudimos confirmar tu ingreso. Probá de nuevo.', 401);
  }

  // Every address of the wallet, each signed by its own key for this account at this moment.
  const signedAt = Date.parse(body.signedAt);
  if (!Number.isFinite(signedAt) || Math.abs(Date.now() - signedAt) > 10 * 60_000) return fail('clock', 'La hora de tu dispositivo no coincide. Revisala y probá de nuevo.');
  const addresses: OwnWallet = {};
  for (const family of WALLET_FAMILIES) {
    const proof = body.proofs?.[family];
    if (typeof proof?.address !== 'string' || typeof proof.signature !== 'string') return fail('proof', 'Faltan datos de tu billetera.');
    if (!verifyMessage(family, proof.address, linkMessage(claims.sub, family, proof.address, body.signedAt), proof.signature)) {
      return fail('proof', 'La firma de tu billetera no coincide.');
    }
    addresses[family] = proof.address;
  }
  // The Stellar address is the one Cosmos Pay vouches for in the token.
  if (!claims.wallets.some((w) => w.chain === 'stellar' && w.address === addresses.stellar)) return fail('proof', 'Esa billetera no es la de tu cuenta.');

  const subject = `${WALLET_SUBJECT_PREFIX}${claims.sub}`;
  const email = claims.email.trim().toLowerCase();
  const isNew = !findUserByAuthSub(subject) && !findUserByEmail(email);
  if (isNew && body.terms !== true) return fail('terms', 'Para crear la cuenta tenés que aceptar los términos.');
  const accountType = body.accountType === 'business' ? 'business' : 'person';

  try {
    const { user, outcome } = userForIdentity(
      { sub: subject, email, emailVerified: true, name: (claims.name?.trim() || email.split('@')[0] || 'Cliente').slice(0, 120) },
      accountType,
      'cosmos-wallet',
    );
    if (!saveOwnWallet(user.id, addresses)) return fail('address_taken', 'Esa billetera ya está en otra cuenta de Rampear.', 409);
    if (outcome !== 'returning') audit(user.id, 'user.wallet_saved', user.id, { addresses });
    createSession(ctx.cookies, user.id);
    const next = safeReturnPath(typeof body.next === 'string' ? body.next : null);
    return json({ next: user.role === 'admin' && next === '/app' ? '/admin' : next, outcome });
  } catch (error) {
    if (error instanceof CosmosAccountError) return fail(error.problem, PROBLEMS[error.problem], 409);
    if (error instanceof WalletAuthError) return fail('token', 'No pudimos confirmar tu ingreso. Probá de nuevo.', 401);
    throw error;
  }
};

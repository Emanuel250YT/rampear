import type { APIRoute } from 'astro';
import { createSession } from '@/server/auth';
import { now, one } from '@/server/db';
import { CosmosAccountError, userForCosmosAccount } from '@/server/domain/cosmos-account';
import { AUTH_STATE_COOKIE, CosmosAuthError, cosmosAuthConfig, discover, exchangeCode, sha256, signingKeys, tokenKid, verifyIdToken } from '@/server/integrations/cosmos-auth';
import type { AccountType } from '@/server/repos/users';

export const prerender = false;

const PROBLEM_REASONS = { no_email: 'sin-email', email_unverified: 'email-sin-confirmar', email_taken: 'email-en-uso' } as const;

/*
 * Where Authentik sends the browser back. The state must match this browser's cookie and a
 * pending request; the code is exchanged with the PKCE verifier and the ID token checked
 * (signature, issuer, audience, time, nonce). The person is then the token's subject, and a
 * Rampear session starts.
 */
export const GET: APIRoute = async (ctx) => {
  const config = cosmosAuthConfig();
  if (!config) return ctx.redirect('/ingresar', 302);
  const state = ctx.url.searchParams.get('state') ?? '';
  const code = ctx.url.searchParams.get('code') ?? '';
  const expected = ctx.cookies.get(AUTH_STATE_COOKIE)?.value ?? '';
  ctx.cookies.delete(AUTH_STATE_COOKIE, { path: '/auth' });
  if (!state || state !== expected) return ctx.redirect('/auth/error?motivo=vencido', 302);

  const request = one<{ verifier: string; nonce: string; next_path: string; account_type: AccountType }>(
    'DELETE FROM auth_requests WHERE state_hash = ? AND expires_at > ? RETURNING verifier, nonce, next_path, account_type',
    sha256(state),
    now(),
  );
  if (!request) return ctx.redirect('/auth/error?motivo=vencido', 302);
  // ?error= when the person cancelled or the request was refused. Never back to the page they came
  // from: a private page would start the sign-in again, in a loop.
  if (!code) {
    const error = (ctx.url.searchParams.get('error') ?? 'no_code').slice(0, 60);
    console.error('[auth] callback: the provider answered', error);
    return ctx.redirect(error === 'access_denied' ? '/' : '/auth/error?motivo=rechazado', 302);
  }

  try {
    const discovery = await discover(config.issuer);
    const tokens = await exchangeCode(discovery, config, code, request.verifier);
    const keys = await signingKeys(discovery, tokenKid(tokens.id_token));
    const claims = verifyIdToken(tokens.id_token, keys, { issuer: config.issuer, audience: config.clientId, nonce: request.nonce });
    const { user } = userForCosmosAccount(claims, request.account_type);
    createSession(ctx.cookies, user.id);
    if (!user.emailVerifiedAt) return ctx.redirect('/app/verificar-email', 302);
    return ctx.redirect(user.role === 'admin' && request.next_path === '/app' ? '/admin' : request.next_path, 302);
  } catch (error) {
    if (error instanceof CosmosAccountError) return ctx.redirect(`/auth/error?motivo=${PROBLEM_REASONS[error.problem]}`, 302);
    console.error('[auth] callback:', error instanceof CosmosAuthError ? error.message : error);
    return ctx.redirect('/auth/error?motivo=caido', 302);
  }
};

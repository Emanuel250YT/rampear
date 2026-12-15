import type { APIRoute } from 'astro';
import { allow } from '@/server/auth';
import { now, run } from '@/server/db';
import { env } from '@/server/env';
import { clientIp, safeReturnPath } from '@/server/http';
import { AUTH_STATE_COOKIE, authorizeUrl, cosmosAuthConfig, discover, randomToken, sha256, signupUrl } from '@/server/integrations/cosmos-auth';

export const prerender = false;

/*
 * Starts a sign-in (or, with ?registro, a sign-up) with a Cosmos account: stores the request
 * (state, PKCE verifier, nonce, where to return, the account type asked for), binds its state to
 * this browser with a short cookie and sends the browser to Authentik.
 */
export const GET: APIRoute = async (ctx) => {
  const config = cosmosAuthConfig();
  if (!config) return ctx.redirect('/ingresar', 302);
  if (!allow(`cosmos-auth:${clientIp(ctx)}`, 30, 15 * 60_000)) return ctx.redirect('/auth/error?motivo=muchos', 302);

  const next = safeReturnPath(ctx.url.searchParams.get('volver'));
  const accountType = ctx.url.searchParams.get('tipo') === 'empresa' ? 'business' : 'person';
  const state = randomToken(24);
  const verifier = randomToken(48);
  const nonce = randomToken(24);
  try {
    const discovery = await discover(config.issuer);
    run('DELETE FROM auth_requests WHERE expires_at < ?', now());
    run(
      'INSERT INTO auth_requests (state_hash, verifier, nonce, next_path, account_type, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
      sha256(state),
      verifier,
      nonce,
      next,
      accountType,
      now() + 10 * 60_000,
    );
    ctx.cookies.set(AUTH_STATE_COOKIE, state, { path: '/auth', httpOnly: true, sameSite: 'lax', secure: env.secureCookies, maxAge: 600 });
    const target = authorizeUrl(discovery, config, { state, nonce, verifier });
    const signup = ctx.url.searchParams.has('registro') && config.signupFlow;
    return ctx.redirect(signup ? signupUrl(target, config.signupFlow!) : target, 302);
  } catch (error) {
    console.error('[auth] login:', error instanceof Error ? error.message : error);
    return ctx.redirect('/auth/error?motivo=caido', 302);
  }
};

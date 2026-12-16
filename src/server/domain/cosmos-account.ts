import { transaction } from '@/server/db';
import { env } from '@/server/env';
import type { IdClaims } from '@/server/integrations/cosmos-auth';
import { audit } from '@/server/repos/payments';
import { createUser, findUserByAuthSub, findUserByEmail, getUser, linkAuthSub, markEmailVerified, syncCosmosProfile, type AccountType, type User } from '@/server/repos/users';

/*
 * Which Rampear user a Cosmos account signs in as. The account is the ID token's `sub`; an email
 * only counts when Authentik marks it verified (a past incident elsewhere: an unverified email
 * used as the identity let someone sign up with a victim's address and become them).
 *
 * 1. A user already tied to this `sub` is that user.
 * 2. Otherwise, a Rampear password account with the same email is tied to it once, and only when
 *    the email is verified and that account has no Cosmos account yet.
 * 3. Otherwise a new user is created. Its email counts as confirmed when Authentik says so;
 *    if not, Rampear asks for its own email code, as for a password account.
 */

export type CosmosAccountProblem = 'no_email' | 'email_unverified' | 'email_taken';

export class CosmosAccountError extends Error {
  constructor(readonly problem: CosmosAccountProblem) {
    super(`cosmos account: ${problem}`);
  }
}

export interface CosmosSignIn {
  user: User;
  outcome: 'returning' | 'linked' | 'created';
}

function profile(claims: IdClaims): Identity {
  const email = typeof claims.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claims.email.trim()) ? claims.email.trim().toLowerCase() : null;
  const emailVerified = email !== null && claims.email_verified === true;
  const name = (claims.name?.trim() || claims.preferred_username?.trim() || email?.split('@')[0] || 'Cliente').slice(0, 120);
  return { sub: claims.sub, email, emailVerified, name };
}

/** Who signed in, whatever proved it: an Authentik ID token or a Cosmos Pay Auth identity token. */
export interface Identity {
  /** Unique across both sign-ins (Cosmos Pay Auth subjects carry a prefix). */
  sub: string;
  email: string | null;
  emailVerified: boolean;
  name: string;
}

export function userForCosmosAccount(claims: IdClaims, accountType: AccountType): CosmosSignIn {
  return userForIdentity(profile(claims), accountType, 'cosmos');
}

export function userForIdentity(p: Identity, accountType: AccountType, via: 'cosmos' | 'cosmos-wallet'): CosmosSignIn {
  return transaction(() => {
    const known = findUserByAuthSub(p.sub);
    if (known) {
      syncCosmosProfile(known.id, p);
      return { user: getUser(known.id)!, outcome: 'returning' as const };
    }
    if (!p.email) throw new CosmosAccountError('no_email');

    const holder = findUserByEmail(p.email);
    if (holder) {
      if (holder.authSub) throw new CosmosAccountError('email_taken');
      if (!p.emailVerified) throw new CosmosAccountError('email_unverified');
      if (!linkAuthSub(holder.id, p.sub)) throw new CosmosAccountError('email_taken');
      if (!holder.emailVerifiedAt) markEmailVerified(holder.id);
      audit(holder.id, 'user.cosmos_linked', holder.id, { sub: p.sub, via });
      return { user: getUser(holder.id)!, outcome: 'linked' as const };
    }

    const user = createUser({
      email: p.email,
      // Cosmos accounts have no Rampear password: an empty hash never verifies.
      passwordHash: '',
      name: p.name,
      country: 'AR',
      accountType,
      role: p.emailVerified && env.ADMIN_EMAILS.includes(p.email) ? 'admin' : 'user',
      authSub: p.sub,
      emailVerified: p.emailVerified,
    });
    audit(user.id, 'user.created', user.id, { via, sub: p.sub, accountType });
    return { user, outcome: 'created' as const };
  });
}

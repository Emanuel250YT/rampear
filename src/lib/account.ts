import type { User } from '@/server/repos/users';

/* UI wording that changes with the account type: a person operates for themselves, a business for the company. */

type AccountLike = Pick<User, 'accountType' | 'kycFullName'>;

export function isBusiness(user: Pick<User, 'accountType'>): boolean {
  return user.accountType === 'business';
}

/** Page title and nav label of /app/identidad. */
export function identityTitle(user: Pick<User, 'accountType'>): string {
  return isBusiness(user) ? 'Datos de la empresa' : 'Tu identidad';
}

/** Link text that sends the user to /app/identidad, after "primero". */
export function verifyLinkText(user: Pick<User, 'accountType'>): string {
  return isBusiness(user) ? 'verificá los datos de la empresa' : 'verificá tu identidad';
}

/** Who bank accounts must belong to: "a tu nombre" or "a nombre de Acme S.A.". */
export function ownerPhrase(user: AccountLike): string {
  if (!isBusiness(user)) return 'a tu nombre';
  return user.kycFullName ? `a nombre de ${user.kycFullName}` : 'a nombre de la empresa';
}

/** Ends a sentence without doubling a period a legal name already has ("Acme S.A."). */
export function sentence(text: string): string {
  return text.endsWith('.') ? text : `${text}.`;
}

export function accountTypeLabel(user: Pick<User, 'accountType'>): string {
  return isBusiness(user) ? 'Empresa' : 'Persona';
}

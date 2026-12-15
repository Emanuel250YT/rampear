import { digitsOnly, isValidAlias, isValidCbu } from '@/server/domain/argentina';
import { UserError } from '@/server/domain/errors';
import { fiatRail, fiatRailConfigured, FiatRailError } from '@/server/integrations/fiat-rail';
import type { User } from '@/server/repos/users';

/*
 * Where a seller's pesos go. Payouts only go to an account in the seller's own name: an alias is
 * looked up and its holder's CUIT must be the seller's; a typed CBU/CVU is sent with the seller's
 * CUIT, which the receiving bank checks.
 */

export interface ArsPayout {
  cbu: string;
  alias: string | null;
  holder: string;
  taxId: string;
}

export async function lookupAlias(alias: string): Promise<{ cvu: string; holder: string; taxId: string }> {
  if (!fiatRailConfigured()) throw new UserError('La consulta de alias no está disponible ahora. Usá tu CBU o CVU.');
  try {
    const found = await fiatRail.aliasLookup(alias.trim().toLowerCase());
    return { cvu: digitsOnly(found.cvu), holder: found.nombre, taxId: digitsOnly(found.cuit) };
  } catch (error) {
    if (error instanceof FiatRailError && error.status >= 400 && error.status < 500) throw new UserError('No encontramos ese alias. Revisalo o usá tu CBU o CVU.');
    throw new UserError('No pudimos consultar el alias ahora. Probá de nuevo en unos minutos.');
  }
}

export async function resolveArsPayout(user: User, value: string): Promise<ArsPayout> {
  const business = user.accountType === 'business';
  if (!user.kycTaxId || !user.kycFullName) throw new UserError(business ? 'Primero verificá los datos de la empresa.' : 'Primero verificá tu identidad.');
  const input = value.trim();
  if (/^[\d\s-]+$/.test(input)) {
    if (!isValidCbu(input)) throw new UserError('Ese CBU o CVU no es válido. Son 22 números.');
    return { cbu: digitsOnly(input), alias: null, holder: user.kycFullName, taxId: user.kycTaxId };
  }
  if (!isValidAlias(input)) throw new UserError('Escribí un alias (6 a 20 letras, números o puntos), un CBU o un CVU.');
  const found = await lookupAlias(input);
  if (found.taxId !== user.kycTaxId) {
    throw new UserError(
      business
        ? `Esa cuenta no es de la empresa. Solo podés retirar a cuentas a nombre de ${user.kycFullName}.`
        : 'Esa cuenta está a nombre de otra persona. Solo podés retirar a una cuenta tuya.',
    );
  }
  return { cbu: found.cvu, alias: input.toLowerCase(), holder: found.holder, taxId: found.taxId };
}

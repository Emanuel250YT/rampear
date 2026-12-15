/* Argentine identifiers: CUIT/CUIL, DNI, CBU/CVU and alias. */

const CUIT_WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
const CUIT_PREFIXES = new Set(['20', '23', '24', '25', '26', '27', '30', '33', '34']);

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

export function isValidCuit(value: string): boolean {
  const cuit = digitsOnly(value);
  if (cuit.length !== 11 || !CUIT_PREFIXES.has(cuit.slice(0, 2))) return false;
  const sum = CUIT_WEIGHTS.reduce((acc, w, i) => acc + w * Number(cuit[i]), 0);
  let check = 11 - (sum % 11);
  if (check === 11) check = 0;
  if (check === 10) return false;
  return check === Number(cuit[10]);
}

/** Companies and other legal entities get CUITs starting with 30, 33 or 34; people never do. */
export function isCompanyCuit(value: string): boolean {
  return ['30', '33', '34'].includes(digitsOnly(value).slice(0, 2));
}

/** A person's CUIT/CUIL carries their DNI in digits 3 to 10. */
export function cuitMatchesDni(cuit: string, dni: string): boolean {
  const c = digitsOnly(cuit);
  const d = digitsOnly(dni).padStart(8, '0');
  return c.length === 11 && c.slice(2, 10) === d;
}

export function isValidDni(value: string): boolean {
  const dni = digitsOnly(value);
  return dni.length >= 7 && dni.length <= 8 && Number(dni) > 0;
}

export function formatCuit(value: string): string {
  const c = digitsOnly(value);
  return c.length === 11 ? `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}` : value;
}

/** "20-•••••678-9": enough to recognise one's own CUIT without printing it whole. */
export function maskCuit(value: string): string {
  const c = digitsOnly(value);
  return c.length === 11 ? `${c.slice(0, 2)}-•••••${c.slice(7, 10)}-${c.slice(10)}` : '•••';
}

function blockCheck(digits: string, weights: number[]): boolean {
  const body = digits.slice(0, -1);
  const sum = [...body].reduce((acc, d, i) => acc + Number(d) * weights[i % weights.length]!, 0);
  return (10 - (sum % 10)) % 10 === Number(digits.at(-1));
}

/** CBU and CVU share the 22-digit layout and both check digits. */
export function isValidCbu(value: string): boolean {
  const cbu = digitsOnly(value);
  if (cbu.length !== 22 || value.replace(/[\s-]/g, '').length !== 22) return false;
  return blockCheck(cbu.slice(0, 8), [7, 1, 3, 9, 7, 1, 3]) && blockCheck(cbu.slice(8), [3, 9, 7, 1, 3, 9, 7, 1, 3, 9, 7, 1, 3]);
}

/** A CVU (virtual wallet) starts with bank code 000. */
export function isCvu(value: string): boolean {
  return digitsOnly(value).startsWith('000');
}

/** Alias rules: 6 to 20 characters, letters, digits, dots and hyphens. */
export function isValidAlias(value: string): boolean {
  return /^[a-zA-Z0-9.-]{6,20}$/.test(value.trim()) && !/^\d+$/.test(value.trim());
}

export function maskAccount(value: string): string {
  const d = digitsOnly(value);
  return d.length === 22 ? `${d.slice(0, 4)}••••••••••••••${d.slice(18)}` : value;
}

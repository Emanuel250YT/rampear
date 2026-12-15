/*
 * Integer money. Fiat amounts are centavos, USDT amounts micro-USDT (6 decimals), prices fiat
 * centavos per 1 USDT. Conversions round in the house's favour by one minor unit at most:
 * a buyer gets the USDT floor, a seller gets the fiat floor.
 */

export const USDT_DECIMALS = 6;
const MICRO = 1_000_000n;

/** USDT (micro) a buyer receives for fiatMinor at price (fiat minor per USDT). */
export function usdtForFiat(fiatMinor: number, price: number): number {
  if (price <= 0) throw new Error('price must be positive');
  return Number((BigInt(fiatMinor) * MICRO) / BigInt(price));
}

/** Fiat (minor) a seller receives for usdtMicro at price (fiat minor per USDT). */
export function fiatForUsdt(usdtMicro: number, price: number): number {
  if (price <= 0) throw new Error('price must be positive');
  return Number((BigInt(usdtMicro) * BigInt(price)) / MICRO);
}

/** Fiat (minor) that buys exactly usdtMicro at price, rounded up so the house is never short. */
export function fiatToBuyUsdt(usdtMicro: number, price: number): number {
  if (price <= 0) throw new Error('price must be positive');
  return Number((BigInt(usdtMicro) * BigInt(price) + MICRO - 1n) / MICRO);
}

/** USDT (micro) a seller must send to receive exactly fiatMinor at price, rounded up likewise. */
export function usdtToReceiveFiat(fiatMinor: number, price: number): number {
  if (price <= 0) throw new Error('price must be positive');
  return Number((BigInt(fiatMinor) * MICRO + BigInt(price) - 1n) / BigInt(price));
}

/**
 * Parses a user-typed amount ("100.000,50", "100000.5", "1.250") into minor units with the given
 * decimals. Argentine input: a comma is the decimal mark; dots group thousands, except a single dot
 * followed by 1-2 digits (or up to `decimals` digits for crypto) which is read as the decimal mark.
 */
export function parseAmount(input: string, decimals: number): number | null {
  let text = input.trim().replace(/\s|\$|ARS|USDT|Bs\.?/gi, '');
  if (!text) return null;
  if (text.includes(',')) {
    text = text.replace(/\./g, '').replace(',', '.');
  } else {
    const dots = text.split('.').length - 1;
    if (dots > 1) text = text.replace(/\./g, '');
    else if (dots === 1) {
      const [, frac = ''] = text.split('.');
      // "1.250" with 2 fiat decimals is a thousands group; with crypto decimals it is a fraction.
      if (frac.length === 3 && decimals <= 2) text = text.replace('.', '');
    }
  }
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const [whole, frac = ''] = text.split('.');
  if (frac.length > decimals) return null;
  const minor = BigInt(whole!) * 10n ** BigInt(decimals) + BigInt(frac.padEnd(decimals, '0') || '0');
  if (minor > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(minor);
}

/**
 * A user-typed amount as a dot decimal string ("1.250,5" -> "1250.5"), kept as text so tokens with
 * 18 decimals never pass through a float. Null for anything that is not a positive amount.
 */
export function normalizeDecimal(input: string, maxDecimals: number): string | null {
  let text = input.trim().replace(/\s/g, '');
  if (!text) return null;
  if (text.includes(',')) text = text.replace(/\./g, '').replace(',', '.');
  else if ((text.match(/\./g) ?? []).length > 1) text = text.replace(/\./g, '');
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const [rawWhole, rawFrac = ''] = text.split('.');
  const whole = rawWhole!.replace(/^0+(?=\d)/, '');
  const frac = rawFrac.slice(0, maxDecimals).replace(/0+$/, '');
  if (!/[1-9]/.test(whole + frac)) return null;
  return frac ? `${whole}.${frac}` : whole;
}

/** Decimal string with a dot ("100.000437"), trailing zeros trimmed: what a wallet expects. */
export function toDecimal(minor: number, decimals: number): string {
  const sign = minor < 0 ? '-' : '';
  const abs = BigInt(Math.abs(minor));
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const frac = (abs % base).toString().padStart(decimals, '0').replace(/0+$/, '');
  return `${sign}${whole}${frac ? `.${frac}` : ''}`;
}

/** A decimal string ("12.5") back to minor units; null when it has more decimals than allowed. */
export function fromDecimal(value: string, decimals: number): number | null {
  if (!/^\d+(\.\d+)?$/.test(value.trim())) return null;
  const [whole, frac = ''] = value.trim().split('.');
  if (frac.length > decimals) {
    // Truncate extra precision (a quote may carry more digits than the ledger keeps).
    return fromDecimal(`${whole}.${frac.slice(0, decimals)}`, decimals);
  }
  return Number(BigInt(whole!) * 10n ** BigInt(decimals) + BigInt(frac.padEnd(decimals, '0') || '0'));
}

const groups = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatFiat(minor: number, currency: 'ARS' | 'BOB' = 'ARS'): string {
  const symbol = currency === 'ARS' ? '$' : 'Bs';
  return `${symbol} ${groups.format(minor / 100)}`;
}

/** "1.250,5" style for crypto: at least two decimals, up to the asset's own. */
export function formatCrypto(value: string | number, symbol: string, maxDecimals = USDT_DECIMALS): string {
  const n = typeof value === 'number' ? value / 10 ** USDT_DECIMALS : Number(value);
  const formatted = new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: Math.min(maxDecimals, 8),
  }).format(n);
  return `${formatted} ${symbol}`;
}

export function formatPrice(price: number, currency: 'ARS' | 'BOB' = 'ARS'): string {
  return formatFiat(price, currency);
}

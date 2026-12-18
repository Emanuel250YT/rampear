/*
 * What a Stellar account holds, read from Horizon's account record (GET /accounts/{id}): its XLM,
 * its USDC, and whether it can receive USDC at all. An account takes USDC only after it adds a
 * USDC trustline, so a buy to an account without one would never arrive.
 *
 * Pure functions only, so the browser and the tests share them.
 */

export interface HorizonBalance {
  asset_type: string;
  asset_code?: string;
  asset_issuer?: string;
  balance: string;
}

export interface StellarAsset {
  code: string;
  issuer: string;
}

export interface StellarAccountSummary {
  /** False when Horizon has no such account: it was never funded with XLM. */
  exists: boolean;
  /** XLM balance as Horizon spells it ("12.5000000"); "0" when the account does not exist. */
  xlm: string;
  /** USDC balance, or null when the account has no USDC trustline and cannot receive it. */
  usdc: string | null;
}

/** Summarizes Horizon's account record; pass null when Horizon answered 404. */
export function summarizeAccount(record: { balances?: HorizonBalance[] } | null, usdc: StellarAsset): StellarAccountSummary {
  if (!record) return { exists: false, xlm: '0', usdc: null };
  const balances = record.balances ?? [];
  const xlm = balances.find((b) => b.asset_type === 'native')?.balance ?? '0';
  const usdcLine = balances.find((b) => b.asset_code === usdc.code && b.asset_issuer === usdc.issuer);
  return { exists: true, xlm, usdc: usdcLine ? usdcLine.balance : null };
}

/** "1234.5000000" as "1.234,5" (es-AR, at most two decimals for USDC, up to seven for XLM). */
export function formatStellarAmount(amount: string, maxDecimals: number): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return amount;
  return new Intl.NumberFormat('es-AR', { maximumFractionDigits: maxDecimals }).format(value);
}

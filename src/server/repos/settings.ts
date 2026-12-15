import { z } from 'zod';
import { now, one, run } from '@/server/db';
import type { AccountType } from '@/server/repos/users';

/** The house keeps at least 2% of every operation (basis points: 100 = 1%), on top of the OTC desk's fees. */
export const MIN_MARGIN_BPS = 200;
/** The margin a fresh install starts with: 3.5% keeps the entry price close to the market. */
export const DEFAULT_MARGIN_BPS = 350;

const bps = (fallback: number) => z.number().int().min(0).max(3000).default(fallback);

/*
 * Operator settings, edited on /admin/ajustes and stored as one JSON row. ARS prices are not set
 * by hand: they come from the market rate less the deductions below (see domain/pricing). Bolivia
 * still uses manual prices, fiat centavos per 1 USDT.
 */
export const settingsSchema = z.object({
  paused: z.boolean().default(false),
  // What the OTC desk (the gateway that supplies the crypto) charges: 3% on money in (buys),
  // 0.5% on money out (sells), 0.5% weekly. Then the house margin on top of it.
  feeInBps: bps(300),
  feeOutBps: bps(50),
  feeWeeklyBps: bps(50),
  marginBps: z.number().int().min(MIN_MARGIN_BPS).max(3000).default(DEFAULT_MARGIN_BPS),
  // Where the owner's earnings are settled: USDT on Tron, or pesos to a CBU/CVU.
  ownerUsdtAddress: z.string().default(''),
  ownerCbu: z.string().default(''),
  ownerName: z.string().default(''),
  ownerCuit: z.string().default(''),
  buyPriceBob: z.number().int().min(0).default(0),
  sellPriceBob: z.number().int().min(0).default(0),
  minOrderArs: z.number().int().min(0).default(1_000_00),
  maxOrderArs: z.number().int().min(0).default(2_000_000_00),
  dailyLimitArs: z.number().int().min(0).default(5_000_000_00),
  minOrderUsdt: z.number().int().min(0).default(5_000_000),
  maxOrderUsdt: z.number().int().min(0).default(2_000_000_000),
  // Business accounts move larger amounts; the minimums are shared.
  maxOrderArsBusiness: z.number().int().min(0).default(20_000_000_00),
  dailyLimitArsBusiness: z.number().int().min(0).default(100_000_000_00),
  maxOrderUsdtBusiness: z.number().int().min(0).default(20_000_000_000),
  buyExpiryMinutes: z.number().int().min(5).max(24 * 60).default(30),
  sellExpiryMinutes: z.number().int().min(5).max(24 * 60).default(60),
  pricesUpdatedAt: z.number().int().nullable().default(null),
});

export type Settings = z.infer<typeof settingsSchema>;

export interface Limits {
  minOrderArs: number;
  maxOrderArs: number;
  dailyLimitArs: number;
  minOrderUsdt: number;
  maxOrderUsdt: number;
}

/** The order limits that apply to one account type. */
export function limitsFor(settings: Settings, accountType: AccountType): Limits {
  const business = accountType === 'business';
  return {
    minOrderArs: settings.minOrderArs,
    maxOrderArs: business ? settings.maxOrderArsBusiness : settings.maxOrderArs,
    dailyLimitArs: business ? settings.dailyLimitArsBusiness : settings.dailyLimitArs,
    minOrderUsdt: settings.minOrderUsdt,
    maxOrderUsdt: business ? settings.maxOrderUsdtBusiness : settings.maxOrderUsdt,
  };
}

const KEY = 'operator';

export function getSettings(): Settings {
  const row = one<{ value: string }>('SELECT value FROM settings WHERE key = ?', KEY);
  const stored = row ? (JSON.parse(row.value) as unknown) : {};
  return settingsSchema.parse(stored);
}

export function saveSettings(next: Settings): Settings {
  const value = settingsSchema.parse(next);
  run(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    KEY,
    JSON.stringify(value),
    now(),
  );
  return value;
}

/** Small key/value state the worker keeps (heartbeat, lease, cursors). */
export function getState(key: string): string | null {
  return one<{ value: string }>('SELECT value FROM settings WHERE key = ?', `state:${key}`)?.value ?? null;
}

export function setState(key: string, value: string): void {
  run(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    `state:${key}`,
    value,
    now(),
  );
}

/**
 * A lease so that only one worker moves money at a time. Returns true when `owner` holds it.
 * The write is one statement, so two workers racing for it cannot both win.
 */
export function acquireLease(name: string, owner: string, ttlMs: number): boolean {
  const t = now();
  const value = JSON.stringify({ owner, until: t + ttlMs });
  run(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
     WHERE json_extract(settings.value, '$.until') < ? OR json_extract(settings.value, '$.owner') = ?`,
    `lease:${name}`,
    value,
    t,
    t,
    owner,
  );
  const row = one<{ value: string }>('SELECT value FROM settings WHERE key = ?', `lease:${name}`);
  return row ? (JSON.parse(row.value) as { owner: string }).owner === owner : false;
}

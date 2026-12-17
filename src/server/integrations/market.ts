import { env, required } from '@/server/env';

/*
 * The real USDT/ARS rate: live quotes from Argentine exchanges, reduced to one reference. Each
 * exchange gives a mid price ((ask + bid) / 2); quotes older than 15 minutes, one-sided books and
 * prices more than 5% away from the median are dropped, and the median of the rest is the rate.
 * Prices here are ARS centavos per 1 USDT, like everywhere else in the app.
 */

export interface MarketRate {
  /** Reference mid rate, centavos per USDT. */
  rate: number;
  /** Median ask and bid of the exchanges used, for the operator's eyes. */
  ask: number;
  bid: number;
  sources: number;
  fetchedAt: number;
}

export class MarketError extends Error {}

const MAX_QUOTE_AGE_S = 15 * 60;
const OUTLIER = 0.05;
const MIN_SOURCES = 5;
const FRESH_MS = 60_000;
/** A cached rate older than this is never used: better to stop quoting than to quote blind. */
const STALE_LIMIT_MS = 5 * 60_000;

interface ExchangeQuote {
  ask: number;
  bid: number;
  time: number;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function isQuote(value: unknown): value is ExchangeQuote {
  const q = value as Partial<ExchangeQuote> | null;
  return typeof q?.ask === 'number' && typeof q.bid === 'number' && typeof q.time === 'number';
}

export function parseMarket(body: unknown, nowMs: number): MarketRate {
  if (!body || typeof body !== 'object') throw new MarketError('market answer is not an object');
  const fresh = Object.values(body as Record<string, unknown>)
    .filter(isQuote)
    .filter((q) => q.ask > 0 && q.bid > 0 && q.ask >= q.bid && nowMs / 1000 - q.time <= MAX_QUOTE_AGE_S);
  if (fresh.length < MIN_SOURCES) throw new MarketError(`only ${fresh.length} fresh market quotes`);
  const center = median(fresh.map((q) => (q.ask + q.bid) / 2));
  const kept = fresh.filter((q) => Math.abs((q.ask + q.bid) / 2 / center - 1) <= OUTLIER);
  if (kept.length < MIN_SOURCES) throw new MarketError(`only ${kept.length} market quotes near the median`);
  return {
    rate: Math.round(median(kept.map((q) => (q.ask + q.bid) / 2)) * 100),
    ask: Math.round(median(kept.map((q) => q.ask)) * 100),
    bid: Math.round(median(kept.map((q) => q.bid)) * 100),
    sources: kept.length,
    fetchedAt: nowMs,
  };
}

const holder = globalThis as unknown as { __rampearMarket?: { value: MarketRate | null; inflight: Promise<MarketRate> | null } };
const cache = (holder.__rampearMarket ??= { value: null, inflight: null });

async function fetchRate(): Promise<MarketRate> {
  const response = await fetch(required(env.MARKET_RATE_URL, 'MARKET_RATE_URL'), { headers: { accept: 'application/json', 'user-agent': 'rampear-pricing/1.0' }, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new MarketError(`market rate request failed with ${response.status}`);
  return parseMarket(await response.json(), Date.now());
}

/** The current reference rate: cached for a minute, never older than five. */
export async function usdtArsRate(): Promise<MarketRate> {
  const cached = cache.value;
  if (cached && Date.now() - cached.fetchedAt < FRESH_MS) return cached;
  cache.inflight ??= fetchRate()
    .then((value) => (cache.value = value))
    .finally(() => (cache.inflight = null));
  try {
    return await cache.inflight;
  } catch (error) {
    if (cached && Date.now() - cached.fetchedAt < STALE_LIMIT_MS) return cached;
    throw error;
  }
}

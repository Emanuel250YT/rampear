import { UserError } from '@/server/domain/errors';
import { fiatForUsdt, usdtForFiat } from '@/server/domain/money';
import { usdtArsRate, type MarketRate } from '@/server/integrations/market';
import type { Settings } from '@/server/repos/settings';

/*
 * ARS pricing. Every cost is a share of the operation's total and is deducted from it:
 *
 *   buy  (total = the pesos the customer pays):     customer gets (1 - d) * total in USDT at the market rate
 *   sell (total = the market value of their USDT):  customer gets (1 - d) * total in pesos
 *
 * where d = OTC desk, which is the gateway (3% in on buys, 0.5% out on sells) + its weekly 0.5% +
 * house margin (at least 2%). So buy price = rate / (1 - d) and sell price = rate * (1 - d). Prices
 * round against the customer and cost shares are truncated to the centavo, so the margin is never
 * below floor(total * margin%): every rounding lands in the house's favour.
 */

export type Side = 'buy' | 'sell';

/** Each deduction in basis points (100 = 1%). `gateway` and `weekly` are the OTC desk's fees. */
export interface Deductions {
  gateway: number;
  weekly: number;
  margin: number;
  total: number;
}

export function deductions(settings: Settings, side: Side): Deductions {
  const gateway = side === 'buy' ? settings.feeInBps : settings.feeOutBps;
  const parts = { gateway, weekly: settings.feeWeeklyBps, margin: settings.marginBps };
  return { ...parts, total: parts.gateway + parts.weekly + parts.margin };
}

/** ARS centavos per 1 USDT that the customer gets, from the market rate (also centavos per USDT). */
export function priceFromRate(rate: number, side: Side, settings: Settings): number {
  const keep = 10_000 - deductions(settings, side).total;
  if (keep <= 0) throw new Error('deductions add up to 100% or more');
  return side === 'buy' ? Math.ceil((rate * 10_000) / keep) : Math.floor((rate * keep) / 10_000);
}

/** Who gets what out of one order, in ARS centavos valued at the market rate. */
export interface Breakdown {
  refRate: number;
  feeGateway: number;
  feeWeekly: number;
  /** The house's take: what is left once the customer and every cost are paid. */
  margin: number;
  /** The same margin in micro-USDT at the market rate, for settling it in USDT. */
  marginUsdt: number;
}

export function breakdown(side: Side, settings: Settings, rate: number, fiatAmount: number, usdtAmount: number): Breakdown {
  const d = deductions(settings, side);
  const usdtValue = fiatForUsdt(usdtAmount, rate);
  const total = side === 'buy' ? fiatAmount : usdtValue;
  const customer = side === 'buy' ? usdtValue : fiatAmount;
  const share = (bps: number) => Math.floor((total * bps) / 10_000);
  const feeGateway = share(d.gateway);
  const feeWeekly = share(d.weekly);
  const margin = total - customer - feeGateway - feeWeekly;
  return { refRate: rate, feeGateway, feeWeekly, margin, marginUsdt: margin > 0 ? usdtForFiat(margin, rate) : 0 };
}

export interface ArsPrices {
  market: MarketRate;
  buy: number;
  sell: number;
}

/** Today's ARS prices from the live market rate; refuses to quote when the rate is unavailable. */
export async function arsPrices(settings: Settings): Promise<ArsPrices> {
  const market = await usdtArsRate().catch((error: unknown) => {
    console.warn('[pricing] market rate unavailable', error);
    throw new UserError('No pudimos obtener la cotización del dólar cripto. Probá en unos minutos.');
  });
  return { market, buy: priceFromRate(market.rate, 'buy', settings), sell: priceFromRate(market.rate, 'sell', settings) };
}

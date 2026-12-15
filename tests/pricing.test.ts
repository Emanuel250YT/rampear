import { describe, expect, it } from 'vitest';
import { fiatForUsdt, usdtForFiat } from '@/server/domain/money';
import { breakdown, deductions, priceFromRate } from '@/server/domain/pricing';
import { parseMarket } from '@/server/integrations/market';
import { settingsSchema } from '@/server/repos/settings';

const settings = settingsSchema.parse({});
const RATE = 176_000; // $ 1.760,00

describe('market rate', () => {
  const now = 1_800_000_000_000;
  const t = now / 1000 - 60;

  it('takes the median mid price of fresh two-sided quotes', () => {
    const market = parseMarket(
      {
        a: { ask: 1762, bid: 1760, time: t },
        b: { ask: 1764, bid: 1756, time: t },
        c: { ask: 1770, bid: 1750, time: t },
        d: { ask: 1758, bid: 1756, time: t },
        e: { ask: 1766, bid: 1754, time: t },
        stale: { ask: 1500, bid: 1490, time: t - 3600 },
        oneSided: { ask: 0, bid: 1330, time: t },
        outlier: { ask: 1900, bid: 1880, time: t },
        note: 'not a quote',
      },
      now,
    );
    expect(market.sources).toBe(5);
    expect(market.rate).toBe(176_000);
  });

  it('refuses to price with too few quotes', () => {
    expect(() => parseMarket({ a: { ask: 1762, bid: 1760, time: t } }, now)).toThrow(/fresh/);
  });
});

describe('prices', () => {
  it('deducts the OTC desk fees and the house margin from the total', () => {
    expect(deductions(settings, 'buy')).toEqual({ gateway: 300, weekly: 50, margin: 350, total: 700 });
    expect(deductions(settings, 'sell')).toEqual({ gateway: 50, weekly: 50, margin: 350, total: 450 });
    // Default 3.5% margin. Buy: 1760 / (1 - 0.07); sell: 1760 * (1 - 0.045).
    expect(priceFromRate(RATE, 'buy', settings)).toBe(189_248);
    expect(priceFromRate(RATE, 'sell', settings)).toBe(168_080);
  });

  it('splits a buy so the customer, costs and margin add up to what was paid', () => {
    const paid = 100_000_00;
    const usdt = usdtForFiat(paid, priceFromRate(RATE, 'buy', settings));
    const split = breakdown('buy', settings, RATE, paid, usdt);
    expect(fiatForUsdt(usdt, RATE) + split.feeGateway + split.feeWeekly + split.margin).toBe(paid);
    expect(split).toMatchObject({ feeGateway: 3_000_00, feeWeekly: 500_00 });
    expect(split.margin).toBeGreaterThanOrEqual(3_500_00);
    expect(split.margin).toBeLessThan(3_500_00 + 200);
  });

  it('never leaves the house under its margin, whatever the amounts', () => {
    for (let i = 0; i < 2000; i++) {
      const rate = 150_000 + Math.floor(Math.random() * 60_000);
      const usdt = 5_000_000 + Math.floor(Math.random() * 20_000_000_000);
      const sellArs = fiatForUsdt(usdt, priceFromRate(rate, 'sell', settings));
      const sell = breakdown('sell', settings, rate, sellArs, usdt);
      expect(sell.margin).toBeGreaterThanOrEqual(Math.floor((fiatForUsdt(usdt, rate) * settings.marginBps) / 10_000));
      const paid = 1_000_00 + Math.floor(Math.random() * 20_000_000_00);
      const buyUsdt = usdtForFiat(paid, priceFromRate(rate, 'buy', settings));
      const buy = breakdown('buy', settings, rate, paid, buyUsdt);
      expect(buy.margin).toBeGreaterThanOrEqual(Math.floor((paid * settings.marginBps) / 10_000));
    }
  });

  it('splits a sell on the market value of the USDT', () => {
    const usdt = 100_000_000;
    const paidOut = fiatForUsdt(usdt, priceFromRate(RATE, 'sell', settings));
    const split = breakdown('sell', settings, RATE, paidOut, usdt);
    expect(paidOut).toBe(168_080_00);
    expect(split).toMatchObject({ feeGateway: 880_00, feeWeekly: 880_00, margin: 6_160_00 });
    expect(split.marginUsdt).toBe(3_500_000);
  });
});

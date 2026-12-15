import { describe, expect, it } from 'vitest';
import { fiatForUsdt, formatFiat, fromDecimal, normalizeDecimal, parseAmount, toDecimal, usdtForFiat } from '@/server/domain/money';

describe('money', () => {
  it('converts fiat to USDT rounding down for the house', () => {
    // $ 100.000,00 at $ 1.150,00 per USDT = 86.956521 USDT (floor)
    expect(usdtForFiat(10_000_000, 115_000)).toBe(86_956_521);
    expect(fiatForUsdt(86_956_521, 115_000)).toBe(9_999_999);
  });

  it('parses Argentine and plain amounts', () => {
    expect(parseAmount('100.000,50', 2)).toBe(10_000_050);
    expect(parseAmount('100000.5', 2)).toBe(10_000_050);
    expect(parseAmount('1.250', 2)).toBe(125_000);
    expect(parseAmount('$ 1.250.000', 2)).toBe(125_000_000);
    expect(parseAmount('12.5', 6)).toBe(12_500_000);
    expect(parseAmount('1.250', 6)).toBe(1_250_000);
    expect(parseAmount('abc', 2)).toBeNull();
    expect(parseAmount('1,234', 2)).toBeNull();
  });

  it('normalizes token amounts without floats', () => {
    expect(normalizeDecimal('1.250,5', 18)).toBe('1250.5');
    expect(normalizeDecimal('0.000000000000000001', 18)).toBe('0.000000000000000001');
    expect(normalizeDecimal('123456789.123456789123456789', 18)).toBe('123456789.123456789123456789');
    expect(normalizeDecimal('0', 6)).toBeNull();
    expect(normalizeDecimal('-1', 6)).toBeNull();
  });

  it('round-trips decimals', () => {
    expect(toDecimal(100_000_437, 6)).toBe('100.000437');
    expect(toDecimal(5_000_000, 6)).toBe('5');
    expect(fromDecimal('100.000437', 6)).toBe(100_000_437);
    expect(fromDecimal('1.1234567', 6)).toBe(1_123_456);
  });

  it('formats fiat the Argentine way', () => {
    expect(formatFiat(10_000_037)).toBe('$ 100.000,37');
  });
});

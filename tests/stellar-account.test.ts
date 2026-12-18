import { describe, expect, it } from 'vitest';
import { formatStellarAmount, summarizeAccount } from '@/lib/stellar-account';

const USDC = { code: 'USDC', issuer: 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN' };

describe('stellar account summary', () => {
  it('reads XLM and USDC when the account trusts USDC', () => {
    const summary = summarizeAccount(
      {
        balances: [
          { asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: USDC.issuer, balance: '25.5000000' },
          { asset_type: 'native', balance: '3.2100000' },
        ],
      },
      USDC,
    );
    expect(summary).toEqual({ exists: true, xlm: '3.2100000', usdc: '25.5000000' });
  });

  it('reports no USDC trustline, and ignores a USDC from another issuer', () => {
    const summary = summarizeAccount(
      {
        balances: [
          { asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5', balance: '99.0000000' },
          { asset_type: 'native', balance: '10.0000000' },
        ],
      },
      USDC,
    );
    expect(summary).toEqual({ exists: true, xlm: '10.0000000', usdc: null });
  });

  it('marks an account Horizon does not know as not existing', () => {
    expect(summarizeAccount(null, USDC)).toEqual({ exists: false, xlm: '0', usdc: null });
  });

  it('formats amounts the Argentine way', () => {
    expect(formatStellarAmount('1234.5000000', 2)).toBe('1.234,5');
    expect(formatStellarAmount('0.0000100', 7)).toBe('0,00001');
    expect(formatStellarAmount('not a number', 2)).toBe('not a number');
  });
});

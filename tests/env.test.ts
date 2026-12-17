import { describe, expect, it, vi } from 'vitest';

// A server with no provider configured (env.ts reads process.env when first imported).
vi.hoisted(() => {
  process.env.FIAT_RAIL_WEBHOOK_SECRET = 'whsec_test';
  process.env.FIAT_RAIL_SIGNATURE_HEADERS = ' X-Signature , x-signature-alt,';
  process.env.KYC_API_KEY = 'key_test';
  process.env.TRON_API_KEY = 'key_test';
});

import { env, kycProblems, liveModeProblems, providerProblems, required } from '@/server/env';

describe('providers configured only through the environment', () => {
  it('turns every provider off when its endpoint is not set', () => {
    expect(env.fiatRailConfigured).toBe(false);
    expect(env.idCheckEnabled).toBe(false);
    expect(env.gatewayEnabled).toBe(false);
    expect(env.walletAuthEnabled).toBe(false);
    expect(env.tron.apiUrl).toBeUndefined();
  });

  it('lists what is missing on the admin overview', () => {
    const problems = providerProblems().join('\n');
    for (const name of ['MARKET_RATE_URL', 'FIAT_RAIL_API_URL', 'TRON_API_URL', 'TRON_API_KEY_HEADER', 'COSMOS_GATEWAY_URL']) expect(problems).toContain(name);
    expect(kycProblems().join('\n')).toContain('KYC_API_URL, KYC_API_KEY_HEADER, KYC_WORKFLOW_ID are missing');
  });

  it('reads the webhook signature headers as a lower-cased list', () => {
    expect(env.FIAT_RAIL_SIGNATURE_HEADERS).toEqual(['x-signature', 'x-signature-alt']);
    expect(liveModeProblems().join('\n')).not.toContain('FIAT_RAIL_SIGNATURE_HEADERS');
  });

  it('names the missing setting when a call needs it', () => {
    expect(() => required(env.MARKET_RATE_URL, 'MARKET_RATE_URL')).toThrow('MARKET_RATE_URL is not set');
    expect(required('https://rates.example', 'MARKET_RATE_URL')).toBe('https://rates.example');
  });

  it('uses generic names on the admin when no display name is set', () => {
    expect(env.fiatRailName).toBe('proveedor de pagos');
    expect(env.kycProviderName).toBe('proveedor de identidad');
  });
});

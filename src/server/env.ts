import { existsSync } from 'node:fs';
import { z } from 'zod';

/*
 * Server configuration, read once from process.env. The web server (Astro) and the worker (tsx)
 * both import this module, so it loads .env itself instead of relying on Vite's import.meta.env.
 * Nothing here may ever reach browser code: it holds the PSP key and the treasury key.
 */
if (!process.env.RAMPEAR_SKIP_ENV_FILE && !process.env.RAMPEAR_ENV_LOADED && existsSync('.env')) {
  process.loadEnvFile('.env');
  process.env.RAMPEAR_ENV_LOADED = '1';
}

const flag = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');
const optional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined));
const mode = z.enum(['dry-run', 'live']).default('dry-run');

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  APP_URL: z.url().default('http://localhost:4330'),
  DATABASE_PATH: z.string().default('data/rampear.db'),
  ADMIN_EMAILS: z
    .string()
    .optional()
    .transform((v) => (v ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)),

  FIAT_PAYOUTS: mode,
  CRYPTO_SENDS: mode,

  FIAT_RAIL_API_URL: z.url().default('https://fiat-rail.example/api/v1'),
  FIAT_RAIL_API_KEY: optional,
  FIAT_RAIL_ARS_ACCOUNT_ID: optional,
  FIAT_RAIL_WEBHOOK_SECRET: optional,
  BOLIVIA_ENABLED: flag,
  FIAT_RAIL_BOB_ACCOUNT_ID: optional,

  // Rampear runs on mainnet only; Nile stays available for the test suite.
  TRON_NETWORK: z.enum(['mainnet', 'nile']).default('mainnet'),
  TRON_TREASURY_PRIVATE_KEY: optional,
  TRON_API_KEY: optional,
  TRON_API_URL: optional,
  TRON_USDT_CONTRACT: optional,
  TRON_FEE_LIMIT_SUN: z.coerce.number().int().positive().default(40_000_000),

  COSMOS_GATEWAY_URL: z.url().default('https://api.cosmospay.lat/cosmos-api'),
  COSMOS_PAY_API_KEY: optional,

  // Identity checks (KYC) by KYC: document plus selfie on KYC's hosted page. Without a key and a
  // workflow the operator reviews identities by hand, as before. Keys: the identity provider's dashboard > Developers.
  KYC_API_URL: z.url().default('https://kyc.example'),
  KYC_API_KEY: optional,
  KYC_WORKFLOW_ID: optional,
  KYC_WEBHOOK_SECRET: optional,

  // Cosmos accounts: sign-in and sign-up through Cosmos's Authentik (OpenID Connect, confidential
  // client with PKCE). With issuer, client id and secret set, Rampear's own email-and-password
  // accounts are switched off. COSMOS_AUTH_SIGNUP_FLOW names the Authentik enrollment flow that
  // "Crear cuenta" opens directly; empty sends people to the sign-in page, which links to it.
  COSMOS_AUTH_ISSUER: z.url().optional(),
  COSMOS_AUTH_CLIENT_ID: optional,
  COSMOS_AUTH_CLIENT_SECRET: optional,
  COSMOS_AUTH_REDIRECT_URI: z.url().optional(),
  COSMOS_AUTH_SIGNUP_FLOW: optional,

  // Cosmos Pay Auth (dev.cosmospay.lat > Auth): sign-in with Google or an emailed code, and a wallet
  // the customer makes on their own device. COSMOS_WALLET_APP_ID is the app's public id; with it set,
  // accounts are made and opened there (it takes precedence over COSMOS_AUTH_*), and Rampear's own
  // email-and-password accounts are switched off. The API is the gateway's unless set apart.
  COSMOS_WALLET_APP_ID: optional.pipe(z.string().regex(/^app_[0-9a-f]{24}$/).optional()),
  COSMOS_WALLET_API_URL: z.url().optional(),
  COSMOS_WALLET_KEY_ENV: z.enum(['prod', 'dev']).default('prod'),

  // Live USDT/ARS quotes from Argentine exchanges: { [exchange]: { ask, bid, time } }. Read only.
  MARKET_RATE_URL: z.url().default('https://rates.example/usdt/ars'),

  SMTP_URL: optional,
  MAIL_FROM: z.string().default('Rampear <hola@rampear.example>'),

  WORKER_INTERVAL_MS: z.coerce.number().int().min(1000).default(10_000),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(`Invalid environment: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
}

const raw = parsed.data;

const TRON_DEFAULTS = {
  mainnet: { api: 'https://tron-api.example', usdt: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', explorer: 'https://tronscan.org/#/transaction/' },
  nile: { api: 'https://nile.tron-api.example', usdt: 'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf', explorer: 'https://nile.tronscan.org/#/transaction/' },
} as const;

export const env = {
  ...raw,
  isProduction: raw.NODE_ENV === 'production',
  secureCookies: raw.APP_URL.startsWith('https://'),
  boliviaEnabled: raw.BOLIVIA_ENABLED && Boolean(raw.FIAT_RAIL_BOB_ACCOUNT_ID),
  idCheckEnabled: Boolean(raw.KYC_API_KEY && raw.KYC_WORKFLOW_ID),
  walletAuthEnabled: Boolean(raw.COSMOS_WALLET_APP_ID),
  walletAuthApi: (raw.COSMOS_WALLET_API_URL ?? raw.COSMOS_GATEWAY_URL).replace(/\/+$/, ''),
  // The Authentik sign-in only when Cosmos Pay Auth is not configured.
  cosmosAuthEnabled: !raw.COSMOS_WALLET_APP_ID && Boolean(raw.COSMOS_AUTH_ISSUER && raw.COSMOS_AUTH_CLIENT_ID && raw.COSMOS_AUTH_CLIENT_SECRET),
  tron: {
    network: raw.TRON_NETWORK,
    apiUrl: (raw.TRON_API_URL ?? TRON_DEFAULTS[raw.TRON_NETWORK].api).replace(/\/+$/, ''),
    usdtContract: raw.TRON_USDT_CONTRACT ?? TRON_DEFAULTS[raw.TRON_NETWORK].usdt,
    explorerTx: TRON_DEFAULTS[raw.TRON_NETWORK].explorer,
  },
  // The gateway settles on mainnet only, so other networks are offered only with a mainnet treasury.
  gatewayEnabled: raw.TRON_NETWORK === 'mainnet',
};

export type Env = typeof env;

/** Problems that block live money movement; shown on the admin overview and enforced by the worker. */
export function liveModeProblems(): string[] {
  const problems: string[] = [];
  if (env.FIAT_PAYOUTS === 'live') {
    if (!env.FIAT_RAIL_API_KEY) problems.push('FIAT_PAYOUTS=live needs FIAT_RAIL_API_KEY');
    if (!env.FIAT_RAIL_ARS_ACCOUNT_ID) problems.push('FIAT_PAYOUTS=live needs FIAT_RAIL_ARS_ACCOUNT_ID');
  }
  if (env.CRYPTO_SENDS === 'live' && !env.TRON_TREASURY_PRIVATE_KEY) {
    problems.push('CRYPTO_SENDS=live needs TRON_TREASURY_PRIVATE_KEY');
  }
  if (env.isProduction && !env.FIAT_RAIL_WEBHOOK_SECRET) problems.push('Production needs FIAT_RAIL_WEBHOOK_SECRET');
  return problems;
}

/** Configuration gaps of the Cosmos accounts sign-in; shown on the admin overview. */
export function authProblems(): string[] {
  if (env.walletAuthEnabled) return [];
  const set = [env.COSMOS_AUTH_ISSUER, env.COSMOS_AUTH_CLIENT_ID, env.COSMOS_AUTH_CLIENT_SECRET].filter(Boolean).length;
  if (set > 0 && set < 3) return ['Cosmos accounts need COSMOS_AUTH_ISSUER, COSMOS_AUTH_CLIENT_ID and COSMOS_AUTH_CLIENT_SECRET: Rampear accounts with a password are used meanwhile'];
  if (!env.cosmosAuthEnabled && env.isProduction) return ['Cosmos accounts are not configured: people sign up with an email and password on Rampear'];
  return [];
}

/** Configuration gaps of the identity checks; shown on the admin overview, never blocking money. */
export function kycProblems(): string[] {
  const problems: string[] = [];
  if (env.KYC_API_KEY && !env.KYC_WORKFLOW_ID) problems.push('KYC_API_KEY is set but KYC_WORKFLOW_ID is missing: identities are reviewed by hand');
  if (env.idCheckEnabled && !env.KYC_WEBHOOK_SECRET) problems.push('KYC_WEBHOOK_SECRET is missing: KYC webhooks are refused in production and results arrive by polling only');
  return problems;
}

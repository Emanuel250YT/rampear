import { env, required } from '@/server/env';

/*
 * Cosmos Pay gateway: cross-chain swaps between USDT on Tron (the treasury's asset) and any asset
 * on the networks the gateway reaches. Buys swap treasury USDT into the user's asset; routed sells
 * give the user a one-off deposit address whose output lands in the treasury as USDT.
 * Quotes and swaps are always real (mainnet); the app only offers them with a mainnet treasury.
 */

export class GatewayError extends Error {
  constructor(message: string, readonly status: number, readonly code: string | null) {
    super(message);
    this.name = 'GatewayError';
  }
}

export interface GatewayAsset {
  chain: string;
  chainName: string;
  symbol: string;
  assetId: string;
  decimals: number;
  contract: string | null;
  priceUsd: number | null;
}

export interface SwapQuote {
  origin: { chain: string; asset: string; amount: string; amountUsd: string | null };
  destination: { chain: string; asset: string; amount: string; minimum: string; amountUsd: string | null };
  fee: { bps: number; amount: string; asset: string };
  slippageBps: number;
  timeEstimateSeconds: number;
}

export type SwapStatus = 'AWAITING_DEPOSIT' | 'DEPOSIT_DETECTED' | 'INCOMPLETE_DEPOSIT' | 'PROCESSING' | 'SUCCEEDED' | 'REFUNDED' | 'FAILED' | 'EXPIRED';

export interface Swap {
  id: string;
  status: SwapStatus;
  originChain: string;
  originAsset: string;
  destinationChain: string;
  destinationAsset: string;
  amountIn: string;
  amountOutEstimated: string;
  amountOutMin: string;
  amountOut: string | null;
  refundedAmount: string | null;
  recipient: string;
  refundTo: string;
  depositAddress: string;
  depositMemo: string | null;
  qr: string | null;
  destinationTxHashes: string[] | null;
  expiresAt: string;
  publicToken?: string;
}

export interface SwapRequest {
  originChain: string;
  originAsset: string;
  destinationChain: string;
  destinationAsset: string;
  amount: string;
  recipient?: string;
  refundTo?: string;
}

export const TREASURY_ASSET = { chain: 'tron', symbol: 'USDT', ref: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t' } as const;

let publicKeyPromise: Promise<string> | null = null;

/** The operator's own key, else the gateway's shared public key (fetched once). */
function apiKey(): Promise<string> {
  if (env.COSMOS_PAY_API_KEY) return Promise.resolve(env.COSMOS_PAY_API_KEY);
  publicKeyPromise ??= fetch(`${required(env.gatewayUrl, 'COSMOS_GATEWAY_URL')}/v1/public-key?env=prod`, { signal: AbortSignal.timeout(15_000) })
    .then(async (r) => {
      const j = (await r.json().catch(() => null)) as { apiKey?: string; data?: { apiKey?: string } } | null;
      const key = j?.data?.apiKey ?? j?.apiKey;
      if (!r.ok || !key) throw new GatewayError('The gateway gave no public key', r.status, null);
      return key;
    })
    .catch((error: unknown) => {
      publicKeyPromise = null;
      throw error;
    });
  return publicKeyPromise;
}

export const usingPublicKey = (): boolean => !env.COSMOS_PAY_API_KEY;

async function call<T>(method: 'GET' | 'POST', path: string, init: { body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {
  const response = await fetch(`${required(env.gatewayUrl, 'COSMOS_GATEWAY_URL')}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${await apiKey()}`,
      accept: 'application/json',
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...init.headers,
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(25_000),
  });
  const json = (await response.json().catch(() => null)) as { data?: T; message?: string; code?: string } | null;
  if (!response.ok) throw new GatewayError(json?.message ?? `Gateway ${method} ${path} failed with ${response.status}`, response.status, json?.code ?? null);
  return (json && 'data' in json && json.data !== undefined ? json.data : json) as T;
}

let assetsCache: { at: number; assets: GatewayAsset[] } | null = null;

export async function listAssets(): Promise<GatewayAsset[]> {
  if (assetsCache && Date.now() - assetsCache.at < 10 * 60_000) return assetsCache.assets;
  const assets = await call<GatewayAsset[]>('GET', '/v1/cross-chain-swaps/assets');
  assetsCache = { at: Date.now(), assets };
  return assets;
}

export async function findAsset(chain: string, ref: string): Promise<GatewayAsset | null> {
  const assets = await listAssets();
  return assets.find((a) => a.chain === chain && (a.contract ?? 'native') === ref) ?? null;
}

export function quoteSwap(req: SwapRequest): Promise<SwapQuote> {
  return call('POST', '/v1/cross-chain-swaps/quote', { body: req });
}

export function createSwap(req: Required<SwapRequest>, idempotencyKey: string): Promise<Swap> {
  return call('POST', '/v1/cross-chain-swaps', { body: req, headers: { 'idempotency-key': idempotencyKey } });
}

export function getSwap(id: string, publicToken: string | null): Promise<Swap> {
  return call('GET', `/v1/cross-chain-swaps/${encodeURIComponent(id)}`, { headers: publicToken ? { 'x-record-token': publicToken } : {} });
}

export function reportDeposit(id: string, txHash: string, publicToken: string | null): Promise<Swap> {
  return call('POST', `/v1/cross-chain-swaps/${encodeURIComponent(id)}/deposit`, {
    body: { txHash },
    headers: publicToken ? { 'x-record-token': publicToken } : {},
  });
}

export const SWAP_FINAL_OK: SwapStatus[] = ['SUCCEEDED'];
export const SWAP_FINAL_BAD: SwapStatus[] = ['REFUNDED', 'FAILED', 'INCOMPLETE_DEPOSIT'];

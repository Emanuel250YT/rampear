import { env } from '@/server/env';
import { listAssets, type GatewayAsset } from '@/server/integrations/gateway';
import { isTronAddress } from '@/server/integrations/tron';

/*
 * What a user can receive (buy) or send (sell). USDT on Tron is the default and moves straight
 * from or to the treasury; every other asset is routed through the gateway, and only offered
 * when the treasury is on mainnet.
 */

export interface AssetChoice {
  chain: string;
  chainName: string;
  symbol: string;
  /** The gateway's spelling: the token contract, or "native". */
  ref: string;
  decimals: number;
  direct: boolean;
}

export function defaultAsset(): AssetChoice {
  return { chain: 'tron', chainName: 'Tron', symbol: 'USDT', ref: env.tron.usdtContract, decimals: 6, direct: true };
}

export const assetKey = (a: { chain: string; ref: string }): string => `${a.chain}:${a.ref}`;

export function isDirect(chain: string, ref: string): boolean {
  return chain === 'tron' && ref === env.tron.usdtContract;
}

const POPULAR = ['tron:USDT', 'eth:USDT', 'eth:USDC', 'bsc:USDT', 'pol:USDT', 'pol:USDC', 'base:USDC', 'arb:USDC', 'solana:USDT', 'solana:USDC', 'ton:USDT', 'stellar:USDC', 'avax:USDC', 'op:USDC'];

/** Every asset on offer: USDT on Tron first, then popular stablecoins, then the rest by network. */
export async function assetChoices(): Promise<AssetChoice[]> {
  const direct = defaultAsset();
  if (!env.gatewayEnabled) return [direct];
  let assets: GatewayAsset[] = [];
  try {
    assets = await listAssets();
  } catch {
    return [direct];
  }
  const routed = assets
    .filter((a) => !(a.chain === 'tron' && a.symbol === 'USDT'))
    .map<AssetChoice>((a) => ({ chain: a.chain, chainName: a.chainName, symbol: a.symbol, ref: a.contract ?? 'native', decimals: a.decimals, direct: false }));
  const rank = (a: AssetChoice) => {
    const i = POPULAR.indexOf(`${a.chain}:${a.symbol}`);
    return i === -1 ? POPULAR.length : i;
  };
  routed.sort((a, b) => rank(a) - rank(b) || a.chainName.localeCompare(b.chainName) || a.symbol.localeCompare(b.symbol));
  return [direct, ...routed];
}

export async function findChoice(key: string): Promise<AssetChoice | null> {
  const [chain, ref] = splitKey(key);
  if (!chain || !ref) return null;
  if (isDirect(chain, ref)) return defaultAsset();
  return (await assetChoices()).find((a) => a.chain === chain && a.ref === ref) ?? null;
}

function splitKey(key: string): [string | undefined, string | undefined] {
  const i = key.indexOf(':');
  return i === -1 ? [undefined, undefined] : [key.slice(0, i), key.slice(i + 1)];
}

const EVM = new Set(['eth', 'base', 'arb', 'op', 'bsc', 'pol', 'avax', 'gnosis', 'bera', 'scroll', 'xlayer', 'abs', 'plasma', 'monad', 'hood', 'hypercore']);

/** A first check of an address's shape; the gateway checks it again when the swap is created. */
export function isPlausibleAddress(chain: string, address: string): boolean {
  const a = address.trim();
  if (chain === 'tron') return isTronAddress(a);
  if (EVM.has(chain)) return /^0x[0-9a-fA-F]{40}$/.test(a);
  if (chain === 'solana' || chain === 'fogo') return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
  if (chain === 'stellar') return /^G[A-Z2-7]{55}$/.test(a);
  if (chain === 'btc') return /^(bc1[02-9ac-hj-np-z]{11,71}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/.test(a);
  return /^[^\s]{20,128}$/.test(a);
}

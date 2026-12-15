import type { APIRoute } from 'astro';
import { assetChoices, assetKey } from '@/server/domain/assets';
import { preflight, publicGuard, publicJson } from '@/server/public-api';

export const prerender = false;

/** What can be bought or sold. `key` is what the quote and order endpoints take as `asset`. Open endpoint. */
export const GET: APIRoute = async (ctx) => {
  const refused = publicGuard(ctx);
  if (refused) return refused;
  const assets = await assetChoices();
  return publicJson({
    data: assets.map((a) => ({ key: assetKey(a), chain: a.chain, network: a.chainName, symbol: a.symbol, decimals: a.decimals, default: a.direct })),
  });
};

export const OPTIONS: APIRoute = () => preflight();

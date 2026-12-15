import type { APIRoute } from 'astro';
import { arsPrices } from '@/server/domain/pricing';
import { getSettings } from '@/server/repos/settings';
import { fiatDecimal, preflight, publicError, publicGuard, publicJson } from '@/server/public-api';

export const prerender = false;

/** Today's ARS prices per USDT: what a buyer pays and what a seller receives. Open endpoint. */
export const GET: APIRoute = async (ctx) => {
  const refused = publicGuard(ctx);
  if (refused) return refused;
  try {
    const prices = await arsPrices(getSettings());
    return publicJson({
      currency: 'ARS',
      asset: 'USDT',
      buy: fiatDecimal(prices.buy),
      sell: fiatDecimal(prices.sell),
      updatedAt: new Date(prices.market.fetchedAt).toISOString(),
    });
  } catch {
    return publicError(503, 'unavailable', 'No hay cotización ahora. Probá en unos minutos.');
  }
};

export const OPTIONS: APIRoute = () => preflight();

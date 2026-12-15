import type { APIRoute } from 'astro';
import { defaultAsset } from '@/server/domain/assets';
import { UserError } from '@/server/domain/errors';
import { normalizeDecimal, parseAmount, toDecimal, USDT_DECIMALS } from '@/server/domain/money';
import { quoteBuy, quoteBuyUsdt, quoteSell, quoteSellFiat, type Quote } from '@/server/domain/quotes';
import { apiAmountText, fiatDecimal, preflight, publicError, publicGuard, publicJson } from '@/server/public-api';

export const prerender = false;

/**
 * A quote without an account. side=buy|sell, amount, amountIn (buy: fiat|usdt, default fiat;
 * sell: usdt|fiat, default usdt), asset (a key from /api/v1/assets, default USDT on Tron).
 * Fixing the other side (USDT on a buy, pesos on a sell) works only for USDT on Tron.
 */
export const GET: APIRoute = async (ctx) => {
  const refused = publicGuard(ctx);
  if (refused) return refused;
  const params = ctx.url.searchParams;
  const side = params.get('side');
  if (side !== 'buy' && side !== 'sell') return publicError(400, 'invalid_request', 'side tiene que ser buy o sell.');
  const direct = defaultAsset();
  const asset = params.get('asset') || `${direct.chain}:${direct.ref}`;
  const amountIn = params.get('amountIn') || (side === 'buy' ? 'fiat' : 'usdt');
  if (amountIn !== 'fiat' && amountIn !== 'usdt') return publicError(400, 'invalid_request', 'amountIn tiene que ser fiat o usdt.');

  try {
    const text = apiAmountText(params.get('amount'));
    let quote: Quote;
    if (side === 'buy' && amountIn === 'usdt') {
      if (asset !== `${direct.chain}:${direct.ref}`) throw new UserError('amountIn=usdt solo funciona con USDT en Tron.');
      quote = await quoteBuyUsdt({ fiatCurrency: 'ARS', usdtAmount: amount(text, USDT_DECIMALS) });
    } else if (side === 'buy') {
      quote = await quoteBuy({ fiatCurrency: 'ARS', fiatAmount: amount(text, 2), assetKey: asset });
    } else if (amountIn === 'fiat') {
      if (asset !== `${direct.chain}:${direct.ref}`) throw new UserError('amountIn=fiat solo funciona con USDT en Tron.');
      quote = await quoteSellFiat({ fiatCurrency: 'ARS', fiatAmount: amount(text, 2) });
    } else {
      const assetAmount = normalizeDecimal(text, 18);
      if (!assetAmount) throw new UserError('Revisá el monto.');
      quote = await quoteSell({ fiatCurrency: 'ARS', assetAmount, assetKey: asset });
    }
    return publicJson({
      side,
      amountIn,
      fiat: { currency: 'ARS', amount: fiatDecimal(quote.fiatAmount) },
      usdt: toDecimal(quote.usdtAmount, USDT_DECIMALS),
      price: fiatDecimal(quote.price),
      asset: { key: `${quote.asset.chain}:${quote.asset.ref}`, chain: quote.asset.chain, symbol: quote.asset.symbol, amount: quote.assetAmount },
      estimated: quote.estimated,
      note: quote.estimated ? 'Estimación: el monto final se fija al crear la orden.' : null,
    });
  } catch (error) {
    if (error instanceof UserError) return publicError(400, 'invalid_request', error.message);
    console.error('[api] quote failed', error);
    return publicError(503, 'unavailable', 'No pudimos cotizar ahora. Probá en unos minutos.');
  }
};

function amount(text: string, decimals: number): number {
  const value = parseAmount(text, decimals);
  if (!value) throw new UserError(`Revisá el monto: hasta ${decimals} decimales.`);
  return value;
}

export const OPTIONS: APIRoute = () => preflight();

import type { APIRoute } from 'astro';
import { allow } from '@/server/auth';
import { defaultAsset } from '@/server/domain/assets';
import { userMessage } from '@/server/domain/errors';
import { formatCrypto, formatFiat, normalizeDecimal, parseAmount, USDT_DECIMALS } from '@/server/domain/money';
import { quoteBuy, quoteBuyUsdt, quoteSell, quoteSellFiat } from '@/server/domain/quotes';
import { json } from '@/server/http';

export const prerender = false;

/**
 * Live quote for the buy and sell forms; the order itself is quoted again on submit. `in` says
 * which side the typed amount is on: fiat or usdt.
 */
export const GET: APIRoute = async ({ url, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Ingresá para cotizar.' }, 401);
  if (!allow(`quote:${user.id}`, 120, 10 * 60_000)) return json({ error: 'Demasiadas consultas. Esperá un momento.' }, 429);

  const side = url.searchParams.get('side') === 'sell' ? 'sell' : 'buy';
  // Buys default to the fiat paid, sells to the asset sent; "other" fixes the opposite side.
  const fixesOther = url.searchParams.get('in') === (side === 'buy' ? 'usdt' : 'fiat');
  const currency = user.country === 'BO' ? 'BOB' : 'ARS';
  const direct = defaultAsset();
  const assetKey = url.searchParams.get('asset') || `${direct.chain}:${direct.ref}`;
  const amountText = url.searchParams.get('amount') ?? '';

  try {
    if (fixesOther && assetKey !== `${direct.chain}:${direct.ref}`) {
      return json({ error: side === 'buy' ? 'Para otras monedas, escribí cuánto pagás.' : 'Para otras monedas, escribí cuánto enviás.' }, 400);
    }
    if (side === 'buy' && fixesOther) {
      const usdtAmount = parseAmount(amountText, USDT_DECIMALS);
      if (!usdtAmount) return json({ error: 'Escribí cuántos USDT querés.' }, 400);
      const q = await quoteBuyUsdt({ fiatCurrency: currency, usdtAmount });
      return json({
        main: `≈ ${formatFiat(q.fiatAmount, currency)}`,
        meta: `${formatFiat(q.price, currency)} por USDT · recibís exactamente ${formatCrypto(q.assetAmount, 'USDT')}; el monto a transferir suma unos centavos para identificarte`,
      });
    }
    if (side === 'buy') {
      const fiatAmount = parseAmount(amountText, 2);
      if (!fiatAmount) return json({ error: 'Escribí un monto.' }, 400);
      const q = await quoteBuy({ fiatCurrency: currency, fiatAmount, assetKey });
      return json({
        main: `${q.estimated ? '≈ ' : ''}${formatCrypto(q.assetAmount, q.asset.symbol, Math.min(q.asset.decimals, 8))}`,
        meta: `${formatFiat(q.price, currency)} por USDT${q.minimum ? ` · mínimo ${formatCrypto(q.minimum, q.asset.symbol, Math.min(q.asset.decimals, 8))}` : ''}${q.estimated ? ' · el monto final se fija al confirmar' : ''}`,
      });
    }
    if (fixesOther) {
      const fiatAmount = parseAmount(amountText, 2);
      if (!fiatAmount) return json({ error: 'Escribí cuántos pesos querés recibir.' }, 400);
      const q = await quoteSellFiat({ fiatCurrency: currency, fiatAmount });
      return json({
        main: `≈ ${formatCrypto(q.assetAmount, 'USDT')}`,
        meta: `${formatFiat(q.price, currency)} por USDT · te transferimos exactamente ${formatFiat(q.fiatAmount, currency)}`,
      });
    }
    const assetAmount = normalizeDecimal(amountText, 18);
    if (!assetAmount) return json({ error: 'Escribí un monto.' }, 400);
    const q = await quoteSell({ fiatCurrency: currency, assetAmount, assetKey });
    return json({
      main: `${q.estimated ? '≈ ' : ''}${formatFiat(q.fiatAmount, currency)}`,
      meta: `${formatFiat(q.price, currency)} por USDT${q.asset.direct ? '' : ' · según lo que llegue tras la conversión'}`,
    });
  } catch (error) {
    return json({ error: userMessage(error, 'No pudimos cotizar ahora.') }, 400);
  }
};

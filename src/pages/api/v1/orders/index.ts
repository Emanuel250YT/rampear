import type { APIRoute } from 'astro';
import { allow } from '@/server/auth';
import { UserError } from '@/server/domain/errors';
import { createBuyOrder, createSellOrder } from '@/server/domain/orders';
import { apiAmountText, apiError, apiFailure, apiJson, authenticate, readJson, serializeOrder, str } from '@/server/public-api';
import { getUserOrderByRef, listOrders, type OrderStatus } from '@/server/repos/orders';

export const prerender = false;

const STATUSES: OrderStatus[] = ['awaiting_payment', 'paid', 'sending', 'swapping', 'awaiting_deposit', 'received', 'paying', 'payout_pending', 'completed', 'expired', 'cancelled', 'review'];

/** The account's orders, newest first. ?status=completed&limit=50 (up to 100). */
export const GET: APIRoute = async (ctx) => {
  const auth = authenticate(ctx);
  if (auth instanceof Response) return auth;
  const status = ctx.url.searchParams.get('status');
  if (status && !STATUSES.includes(status as OrderStatus)) return apiError(400, 'invalid_request', `status tiene que ser uno de: ${STATUSES.join(', ')}.`);
  const limit = Math.min(100, Math.max(1, Number(ctx.url.searchParams.get('limit')) || 50));
  const orders = listOrders({ userId: auth.user.id, status: status ? [status as OrderStatus] : undefined, limit });
  return apiJson({ data: await Promise.all(orders.map(serializeOrder)) });
};

/**
 * Creates an order. Buy: { side: "buy", amount, amountIn?: "fiat"|"usdt", asset?, wallet, reference? }.
 * Sell: { side: "sell", amount, amountIn?: "usdt"|"fiat", asset?, payout, refundAddress?, reference? }.
 * `reference` is the caller's own id: sending it again returns the order already created with it.
 */
export const POST: APIRoute = async (ctx) => {
  const auth = authenticate(ctx);
  if (auth instanceof Response) return auth;
  const { user } = auth;
  try {
    const body = await readJson(ctx.request);
    const reference = str(body.reference) || null;
    if (reference && !/^[A-Za-z0-9._:-]{1,64}$/.test(reference)) throw new UserError('reference: hasta 64 letras, números, punto, guion, dos puntos o guion bajo.');
    if (reference) {
      const existing = getUserOrderByRef(user.id, reference);
      if (existing) return apiJson(await serializeOrder(existing), 200);
    }
    if (!allow(`api-order:${user.id}`, 120, 60 * 60_000)) return apiError(429, 'rate_limited', 'Llegaste a 120 órdenes por hora. Esperá un rato.');

    const side = str(body.side);
    const amountText = apiAmountText(body.amount);
    const amountIn = str(body.amountIn);
    const assetKey = str(body.asset);
    const origin = { channel: 'api' as const, clientRef: reference };
    const fiatCurrency = user.country === 'BO' ? ('BOB' as const) : ('ARS' as const);

    if (side === 'buy') {
      if (amountIn && amountIn !== 'fiat' && amountIn !== 'usdt') throw new UserError('amountIn tiene que ser fiat o usdt.');
      const order = await createBuyOrder(user, { fiatCurrency, amountText, amountIn: amountIn === 'usdt' ? 'usdt' : 'fiat', assetKey, walletAddress: str(body.wallet), ...origin });
      return apiJson(await serializeOrder(order), 201);
    }
    if (side === 'sell') {
      if (amountIn && amountIn !== 'fiat' && amountIn !== 'usdt') throw new UserError('amountIn tiene que ser usdt o fiat.');
      const order = await createSellOrder(user, {
        fiatCurrency,
        amountText,
        amountIn: amountIn === 'fiat' ? 'fiat' : 'usdt',
        assetKey,
        payout: str(body.payout),
        refundAddress: str(body.refundAddress),
        ...origin,
      });
      return apiJson(await serializeOrder(order), 201);
    }
    throw new UserError('side tiene que ser buy o sell.');
  } catch (error) {
    // Two requests with the same new reference at once: the loser returns the winner's order.
    if (error instanceof Error && /UNIQUE constraint failed: orders\.user_id, orders\.client_ref/.test(error.message)) {
      return apiError(409, 'conflict', 'Ya hay una orden con esa reference.');
    }
    return apiFailure(error, 'create order');
  }
};

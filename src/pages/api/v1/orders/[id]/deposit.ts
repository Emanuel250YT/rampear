import type { APIRoute } from 'astro';
import { claimDepositTx } from '@/server/domain/orders';
import { apiError, apiFailure, apiJson, authenticate, readJson, serializeOrder, str } from '@/server/public-api';
import { getUserOrder } from '@/server/repos/orders';

export const prerender = false;

/**
 * For a direct USDT sell whose deposit did not match by itself (an exchange sent a different
 * amount): { txHash } of the transfer to the deposit address. It is checked on the chain.
 */
export const POST: APIRoute = async (ctx) => {
  const auth = authenticate(ctx);
  if (auth instanceof Response) return auth;
  const id = (ctx.params.id ?? '').toUpperCase();
  if (!getUserOrder(auth.user.id, id)) return apiError(404, 'not_found', 'No hay una orden con ese id en tu cuenta.');
  try {
    const body = await readJson(ctx.request);
    const order = await claimDepositTx(auth.user, id, str(body.txHash));
    return apiJson(await serializeOrder(order));
  } catch (error) {
    return apiFailure(error, 'claim deposit');
  }
};

import type { APIRoute } from 'astro';
import { cancelOrder } from '@/server/domain/orders';
import { apiError, apiJson, authenticate, serializeOrder } from '@/server/public-api';
import { getUserOrder } from '@/server/repos/orders';

export const prerender = false;

/** Cancels an order that is still waiting for the customer's money. */
export const POST: APIRoute = async (ctx) => {
  const auth = authenticate(ctx);
  if (auth instanceof Response) return auth;
  const order = getUserOrder(auth.user.id, (ctx.params.id ?? '').toUpperCase());
  if (!order) return apiError(404, 'not_found', 'No hay una orden con ese id en tu cuenta.');
  if (!cancelOrder(order, true)) return apiError(409, 'conflict', 'La orden ya no se puede cancelar: el dinero ya llegó o terminó.');
  return apiJson(await serializeOrder(getUserOrder(auth.user.id, order.id)!));
};

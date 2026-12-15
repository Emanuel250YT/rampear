import type { APIRoute } from 'astro';
import { apiError, apiJson, authenticate, serializeOrder } from '@/server/public-api';
import { getUserOrder } from '@/server/repos/orders';

export const prerender = false;

/** One order of the account, with its payment instructions while it is open. */
export const GET: APIRoute = async (ctx) => {
  const auth = authenticate(ctx);
  if (auth instanceof Response) return auth;
  const order = getUserOrder(auth.user.id, (ctx.params.id ?? '').toUpperCase());
  if (!order) return apiError(404, 'not_found', 'No hay una orden con ese id en tu cuenta.');
  return apiJson(await serializeOrder(order));
};

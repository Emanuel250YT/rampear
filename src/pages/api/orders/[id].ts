import type { APIRoute } from 'astro';
import { json } from '@/server/http';
import { getUserOrder } from '@/server/repos/orders';

export const prerender = false;

/** The order's status, for the detail page to notice changes. */
export const GET: APIRoute = ({ params, locals }) => {
  if (!locals.user) return json({ error: 'unauthorized' }, 401);
  const order = getUserOrder(locals.user.id, params.id ?? '');
  if (!order) return json({ error: 'not_found' }, 404);
  return json({ id: order.id, status: order.status, updatedAt: order.updatedAt });
};

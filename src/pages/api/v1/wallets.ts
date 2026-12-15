import type { APIRoute } from 'astro';
import { apiJson, authenticate } from '@/server/public-api';
import { listWallets } from '@/server/repos/wallets';

export const prerender = false;

/**
 * The account's authorized wallets: the only destinations an API purchase can use. They are
 * added and removed in the app (Billeteras autorizadas), never through the API.
 */
export const GET: APIRoute = (ctx) => {
  const auth = authenticate(ctx);
  if (auth instanceof Response) return auth;
  return apiJson({
    data: listWallets(auth.user.id).map((w) => ({ id: w.id, chain: w.chain, address: w.address, label: w.label, createdAt: new Date(w.createdAt).toISOString() })),
  });
};

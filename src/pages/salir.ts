import type { APIRoute } from 'astro';
import { destroySession } from '@/server/auth';
import { env } from '@/server/env';

export const prerender = false;

export const POST: APIRoute = ({ cookies, redirect }) => {
  destroySession(cookies);
  // Signing out ends the Rampear session only. With Cosmos accounts, /ingresar would sign straight
  // back in through the still open Cosmos session, so the landing is the way out.
  return redirect(env.cosmosAuthEnabled ? '/' : '/ingresar');
};

import { defineMiddleware } from 'astro:middleware';
import { readSession } from '@/server/auth';

/*
 * Reads the session on every server-rendered request and guards the private areas:
 * /app needs a signed-in user, /admin an admin (anyone else gets a 404, not a hint).
 * The prerendered landing never reaches this code at runtime.
 */
export const onRequest = defineMiddleware(async (context, next) => {
  if (context.isPrerendered) return next();
  context.locals.user = readSession(context.cookies);
  const path = context.url.pathname;

  if (path === '/app' || path.startsWith('/app/')) {
    if (!context.locals.user) return context.redirect(`/ingresar?volver=${encodeURIComponent(path)}`);
    if (!context.locals.user.emailVerifiedAt && path !== '/app/verificar-email') return context.redirect('/app/verificar-email');
  }
  if (path === '/admin' || path.startsWith('/admin/')) {
    if (context.locals.user?.role !== 'admin' || !context.locals.user.emailVerifiedAt) return new Response('Not found', { status: 404 });
  }

  const response = await next();
  if (!path.startsWith('/api/webhooks')) {
    response.headers.set('x-frame-options', 'DENY');
    response.headers.set('referrer-policy', 'same-origin');
    response.headers.set('x-content-type-options', 'nosniff');
    if (path.startsWith('/app') || path.startsWith('/admin')) response.headers.set('cache-control', 'no-store');
  }
  return response;
});

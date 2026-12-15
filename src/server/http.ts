import type { APIContext, AstroGlobal } from 'astro';

/** A trimmed form field ("" when missing). */
export function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

export function clientIp(ctx: Pick<APIContext, 'request' | 'clientAddress'> | AstroGlobal): string {
  const forwarded = ctx.request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded) return forwarded;
  try {
    return ctx.clientAddress;
  } catch {
    return 'unknown';
  }
}

/**
 * Only same-site paths, so "?volver=" cannot send anyone to another site. Control characters and
 * backslashes are refused (browsers drop tabs and newlines from a URL and read a backslash as "/",
 * so "/<tab>/evil.example" would become "//evil.example"), and the rest must resolve on this site;
 * the path is rebuilt from the parsed URL.
 */
export function safeReturnPath(value: string | null | undefined, fallback = '/app'): string {
  if (!value || value.length > 512 || !value.startsWith('/') || /[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  const base = 'https://placeholder.invalid';
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    return fallback;
  }
  if (url.origin !== base || url.pathname.startsWith('//')) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

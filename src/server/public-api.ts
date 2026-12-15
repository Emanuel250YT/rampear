import type { APIContext } from 'astro';
import { allow } from '@/server/auth';
import { UserError } from '@/server/domain/errors';
import { toDecimal, USDT_DECIMALS } from '@/server/domain/money';
import { clientIp } from '@/server/http';
import { depositAccount } from '@/server/integrations/fiat-rail';
import { findActiveKey, type ApiKey } from '@/server/repos/api-keys';
import type { Order } from '@/server/repos/orders';
import { getUser, type User } from '@/server/repos/users';

/*
 * Public API v1 (/api/v1/*). Prices, assets and quotes are open, limited per IP and readable from
 * a browser (CORS). Everything about an account takes an API key in `Authorization: Bearer rmp_…`,
 * is meant for servers (no CORS), and follows the web app's rules: pesos go to the one collection
 * account and are paid out only to accounts in the holder's name, and USDT goes out only to the
 * account's authorized wallets. Amounts are decimal strings with a dot ("100000.50").
 */

export type ApiErrorCode = 'invalid_request' | 'unauthorized' | 'not_found' | 'rate_limited' | 'conflict' | 'unavailable' | 'internal';

const PUBLIC_CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'content-type' };

export function apiJson(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });
}

export function apiError(status: number, code: ApiErrorCode, message: string, extra: Record<string, string> = {}): Response {
  return apiJson({ error: { code, message } }, status, extra);
}

/** Open endpoints: CORS for browsers, 120 calls a minute per IP. Returns a response when refused. */
export function publicGuard(ctx: APIContext): Response | null {
  if (!allow(`api-ip:${clientIp(ctx)}`, 120, 60_000)) return apiError(429, 'rate_limited', 'Demasiadas consultas. Esperá un minuto.', PUBLIC_CORS);
  return null;
}

export const publicJson = (data: unknown, status = 200) => apiJson(data, status, PUBLIC_CORS);
export const publicError = (status: number, code: ApiErrorCode, message: string) => apiError(status, code, message, PUBLIC_CORS);
export const preflight = () => new Response(null, { status: 204, headers: PUBLIC_CORS });

/** The account behind the request's API key, or the response to send instead. */
export function authenticate(ctx: APIContext): { user: User; key: ApiKey } | Response {
  const header = ctx.request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match) return apiError(401, 'unauthorized', 'Falta la clave: mandala en el encabezado Authorization: Bearer <clave>.');
  if (!allow(`api-auth:${clientIp(ctx)}`, 600, 60_000)) return apiError(429, 'rate_limited', 'Demasiadas consultas. Esperá un minuto.');
  const key = findActiveKey(match[1]!);
  const user = key ? getUser(key.userId) : null;
  if (!key || !user) return apiError(401, 'unauthorized', 'La clave no existe o fue revocada.');
  if (!allow(`api-key:${key.id}`, 300, 60_000)) return apiError(429, 'rate_limited', 'Llegaste a 300 consultas por minuto con esta clave. Esperá un minuto.');
  return { user, key };
}

/** Reads a JSON body; a UserError explains what is wrong with it. */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (!(request.headers.get('content-type') ?? '').includes('application/json')) throw new UserError('Mandá el cuerpo en JSON, con Content-Type: application/json.');
  const text = await request.text();
  if (text.length > 16_384) throw new UserError('El cuerpo es demasiado grande.');
  try {
    const body: unknown = JSON.parse(text);
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // Falls through to the error below.
  }
  throw new UserError('El cuerpo no es un objeto JSON válido.');
}

export const str = (value: unknown): string => (typeof value === 'string' ? value.trim() : typeof value === 'number' && Number.isFinite(value) ? String(value) : '');

/**
 * An API amount is a plain decimal with a dot ("1250.5"). The app's parser reads Argentine input
 * (a dot groups thousands), so the dot becomes a comma before it gets there.
 */
export function apiAmountText(value: unknown): string {
  const text = str(value);
  if (!/^\d+(\.\d+)?$/.test(text)) throw new UserError('El monto tiene que ser un número decimal con punto, por ejemplo "100000.50".');
  return text.replace('.', ',');
}

const iso = (ms: number | null) => (ms ? new Date(ms).toISOString() : null);
/** Fiat minor units as a decimal string, always with two decimals: 19868100 -> "198681.00". */
export const fiatDecimal = (minor: number): string => `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, '0')}`;
const fiat = fiatDecimal;

/** An order as the API shows it, with what the customer has to do next while it is open. */
export async function serializeOrder(order: Order): Promise<Record<string, unknown>> {
  let payment: Record<string, unknown> | null = null;
  if (order.side === 'buy' && order.status === 'awaiting_payment' && order.fiatCurrency === 'ARS') {
    const account = await depositAccount();
    payment = {
      method: 'bank_transfer',
      currency: order.fiatCurrency,
      amount: fiat(order.fiatAmount),
      alias: account?.alias ?? null,
      cvu: account?.cvu ?? account?.cbu ?? null,
      holder: account?.company ?? account?.name ?? null,
      note: 'Transferí el monto exacto, centavos incluidos, desde una cuenta a nombre del titular de la cuenta Rampear.',
      expiresAt: iso(order.expiresAt),
    };
  } else if (order.side === 'sell' && order.status === 'awaiting_deposit') {
    payment = {
      method: 'crypto_deposit',
      chain: order.assetChain,
      asset: order.assetSymbol,
      amount: order.assetAmount,
      address: order.depositAddress,
      memo: order.depositMemo,
      note: 'Enviá el monto exacto: con él identificamos tu depósito.',
      expiresAt: iso(order.expiresAt),
    };
  }
  return {
    id: order.id,
    reference: order.clientRef,
    side: order.side,
    status: order.status,
    fiat: { currency: order.fiatCurrency, amount: fiat(order.fiatAmount) },
    usdt: toDecimal(order.usdtAmount, USDT_DECIMALS),
    price: fiat(order.price),
    asset: { chain: order.assetChain, symbol: order.assetSymbol, amount: order.assetAmount },
    destination:
      order.side === 'buy'
        ? { wallet: order.walletAddress }
        : { alias: order.payoutAlias, cbu: order.payoutCbu, holder: order.payoutHolder, refundAddress: order.walletAddress },
    payment,
    txHash: order.txHash,
    destinationTxHash: order.destTxHash,
    payoutReference: order.side === 'sell' ? order.fiatRef : null,
    note: order.note,
    demo: order.demo,
    createdAt: iso(order.createdAt),
    updatedAt: iso(order.updatedAt),
    expiresAt: iso(order.expiresAt),
    completedAt: iso(order.completedAt),
  };
}

/** Maps a thrown error to an API response: user errors explain themselves, the rest is logged. */
export function apiFailure(error: unknown, scope: string): Response {
  if (error instanceof UserError) return apiError(400, 'invalid_request', error.message);
  console.error(`[api] ${scope} failed`, error);
  return apiError(500, 'internal', 'Algo falló de nuestro lado. Probá de nuevo en unos minutos.');
}

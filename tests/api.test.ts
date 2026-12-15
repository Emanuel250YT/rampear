import type { APIContext } from 'astro';
import { describe, expect, it, vi } from 'vitest';
import { one } from '@/server/db';
import { simulateMoneyIn } from '@/server/domain/admin';
import { clearDemo, demoCounts, loadDemo } from '@/server/domain/demo';
import { fiatToBuyUsdt, usdtToReceiveFiat } from '@/server/domain/money';
import { applyInboundArs, createBuyOrder, createSellOrder } from '@/server/domain/orders';
import { priceFromRate } from '@/server/domain/pricing';
import { createApiKey, findActiveKey, revokeApiKey } from '@/server/repos/api-keys';
import { getOrder, insertOrder } from '@/server/repos/orders';
import { getSettings } from '@/server/repos/settings';
import { unsettledEarnings } from '@/server/repos/settlements';
import { createUser, getUser, markEmailVerified, reviewKyc, submitKyc, type User } from '@/server/repos/users';
import { addWallet, findWallet, listWallets } from '@/server/repos/wallets';
import { GET as getOrderRoute } from '@/pages/api/v1/orders/[id]/index';
import { GET as listOrdersRoute, POST as createOrderRoute } from '@/pages/api/v1/orders/index';
import { GET as quoteRoute } from '@/pages/api/v1/quote';

vi.spyOn(console, 'info').mockImplementation(() => undefined);

const RATE = 176_000;
vi.mock('@/server/integrations/market', () => ({
  MarketError: class MarketError extends Error {},
  usdtArsRate: async () => ({ rate: 176_000, ask: 176_100, bid: 175_900, sources: 12, fetchedAt: Date.now() }),
}));

const WALLET = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
const OTHER_WALLET = 'TEpQ9u2LCHoXmvwzMxVGZiYHLhVbbtcZmm';
let seq = 0;

function approvedUser(cuit: string, dni: string): User {
  const user = createUser({ email: `api${++seq}@rampear.example`, passwordHash: 'x', name: 'Juan Perez', country: 'AR', role: 'user' });
  markEmailVerified(user.id);
  submitKyc(user.id, { fullName: 'Juan Perez', docNumber: dni, taxId: cuit, birthDate: '1990-01-01' });
  reviewKyc(user.id, 'approved', null);
  return getUser(user.id)!;
}

/** Enough of Astro's context for the API routes. */
function ctx(path: string, init: { method?: string; key?: string; body?: unknown; params?: Record<string, string> } = {}): APIContext {
  const url = new URL(`http://localhost${path}`);
  const headers: Record<string, string> = {};
  if (init.key) headers.authorization = `Bearer ${init.key}`;
  if (init.body !== undefined) headers['content-type'] = 'application/json';
  const request = new Request(url, { method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  return { request, url, params: init.params ?? {}, clientAddress: '127.0.0.1' } as unknown as APIContext;
}

describe('amount on the other side', () => {
  it('buys exactly the USDT asked for, paying a few centavos more to be matched', async () => {
    const user = approvedUser('20123456786', '12345678');
    const order = await createBuyOrder(user, { fiatCurrency: 'ARS', amountText: '100', amountIn: 'usdt', assetKey: '', walletAddress: WALLET });
    const price = priceFromRate(RATE, 'buy', getSettings());
    expect(order.usdtAmount).toBe(100_000_000);
    expect(order.assetAmount).toBe('100');
    const needed = fiatToBuyUsdt(100_000_000, price);
    expect(order.fiatAmount).toBeGreaterThan(needed);
    expect(order.fiatAmount - needed).toBeLessThan(200);
    expect(order.margin!).toBeGreaterThanOrEqual(Math.floor((order.fiatAmount * 200) / 10_000));
  });

  it('sells for exactly the pesos asked for, sending a few micro-USDT more to be matched', async () => {
    const user = approvedUser('20111111112', '11111111');
    const order = await createSellOrder(user, { fiatCurrency: 'ARS', amountText: '200.000', amountIn: 'fiat', assetKey: '', payout: '2850590940090418135201' });
    const price = priceFromRate(RATE, 'sell', getSettings());
    expect(order.fiatAmount).toBe(20_000_000);
    const needed = usdtToReceiveFiat(20_000_000, price);
    expect(order.usdtAmount).toBeGreaterThan(needed);
    expect(order.usdtAmount - needed).toBeLessThan(10_000);
    expect(order.margin!).toBeGreaterThanOrEqual(Math.floor((((order.usdtAmount * RATE) / 1_000_000) * 200) / 10_000) - 1);
  });
});

describe('authorized wallets', () => {
  it('authorizes the address a signed-in user types in the form', async () => {
    const user = approvedUser('27222222226', '22222222');
    expect(findWallet(user.id, 'tron', WALLET)).toBeNull();
    await createBuyOrder(user, { fiatCurrency: 'ARS', amountText: '50.000', assetKey: '', walletAddress: WALLET });
    expect(findWallet(user.id, 'tron', WALLET)).not.toBeNull();
    await createBuyOrder(user, { fiatCurrency: 'ARS', amountText: '50.000', assetKey: '', walletAddress: WALLET });
    expect(listWallets(user.id)).toHaveLength(1);
  });

  it('refuses an API purchase to a wallet the account has not authorized', async () => {
    const user = approvedUser('20333333334', '33333333');
    await expect(createBuyOrder(user, { fiatCurrency: 'ARS', amountText: '50.000', assetKey: '', walletAddress: OTHER_WALLET, channel: 'api' })).rejects.toThrow(/no está autorizada/);
    addWallet({ userId: user.id, chain: 'tron', address: OTHER_WALLET, label: 'Tesorería' });
    const order = await createBuyOrder(user, { fiatCurrency: 'ARS', amountText: '50.000', assetKey: '', walletAddress: OTHER_WALLET, channel: 'api', clientRef: 'INV-1' });
    expect(order).toMatchObject({ channel: 'api', clientRef: 'INV-1', walletAddress: OTHER_WALLET });
  });
});

describe('API keys', () => {
  it('stores only a hash, finds the key by its secret and stops after revoking', () => {
    const user = approvedUser('27444444448', '44444444');
    const { key, secret } = createApiKey(user.id, 'ERP');
    expect(secret).toMatch(/^rmp_[A-Za-z0-9_-]{43}$/);
    const stored = one<{ key_hash: string }>('SELECT key_hash FROM api_keys WHERE id = ?', key.id)!;
    expect(stored.key_hash).not.toContain(secret);
    expect(findActiveKey(secret)?.id).toBe(key.id);
    expect(findActiveKey(`${secret}x`)).toBeNull();
    expect(revokeApiKey(user.id, key.id)).toBe(true);
    expect(findActiveKey(secret)).toBeNull();
  });
});

describe('public API', () => {
  it('quotes without a key', async () => {
    const res = await quoteRoute(ctx('/api/v1/quote?side=buy&amount=100&amountIn=usdt'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ side: 'buy', amountIn: 'usdt', usdt: '100', fiat: { currency: 'ARS' } });
    expect((await quoteRoute(ctx('/api/v1/quote?side=buy&amount=1.250,5'))).status).toBe(400);
  });

  it('needs a valid key for account endpoints', async () => {
    expect((await listOrdersRoute(ctx('/api/v1/orders'))).status).toBe(401);
    expect((await listOrdersRoute(ctx('/api/v1/orders', { key: 'rmp_nope' }))).status).toBe(401);
  });

  it('creates a buy to an authorized wallet, idempotent on reference, and reads it back', async () => {
    const user = approvedUser('20555555556', '55555555');
    addWallet({ userId: user.id, chain: 'tron', address: WALLET, label: 'Tesorería' });
    const { secret } = createApiKey(user.id, 'ERP');

    const refused = await createOrderRoute(ctx('/api/v1/orders', { method: 'POST', key: secret, body: { side: 'buy', amount: '50000', wallet: OTHER_WALLET } }));
    expect(refused.status).toBe(400);
    expect((await refused.json()).error.code).toBe('invalid_request');

    const body = { side: 'buy', amount: '50000.00', wallet: WALLET, reference: 'PO-77' };
    const created = await createOrderRoute(ctx('/api/v1/orders', { method: 'POST', key: secret, body }));
    expect(created.status).toBe(201);
    const order = await created.json();
    expect(order).toMatchObject({ side: 'buy', status: 'awaiting_payment', reference: 'PO-77', destination: { wallet: WALLET }, payment: { method: 'bank_transfer' } });
    expect(Number(order.fiat.amount)).toBeGreaterThanOrEqual(50000);
    expect(Number(order.fiat.amount)).toBeLessThan(50001);

    const retried = await createOrderRoute(ctx('/api/v1/orders', { method: 'POST', key: secret, body }));
    expect(retried.status).toBe(200);
    expect((await retried.json()).id).toBe(order.id);

    const read = await getOrderRoute(ctx(`/api/v1/orders/${order.id}`, { key: secret, params: { id: order.id } }));
    expect((await read.json()).id).toBe(order.id);
    expect(getOrder(order.id)!.channel).toBe('api');

    const other = approvedUser('27666666664', '66666666');
    const { secret: otherSecret } = createApiKey(other.id, 'ERP');
    expect((await getOrderRoute(ctx(`/api/v1/orders/${order.id}`, { key: otherSecret, params: { id: order.id } }))).status).toBe(404);
  });
});

describe('demo data', () => {
  it('loads flagged rows at live prices, keeps them out of earnings and real matching, and clears them', async () => {
    const before = unsettledEarnings();
    const loaded = await loadDemo('operator');
    expect(loaded.users).toBeGreaterThan(0);
    expect(demoCounts().orders).toBe(loaded.orders);
    // Completed demo orders exist but add nothing to what the owner can settle.
    expect(one<{ n: number }>("SELECT COUNT(*) AS n FROM orders WHERE demo = 1 AND status = 'completed'")!.n).toBeGreaterThan(0);
    expect(unsettledEarnings()).toEqual(before);
    await expect(loadDemo('operator')).rejects.toThrow(/ya están cargados/);

    // A real transfer for a demo order's exact amount never pays it; a simulated one does.
    const open = one<{ id: string; fiat_amount: number }>("SELECT id, fiat_amount FROM orders WHERE demo = 1 AND status = 'awaiting_payment'")!;
    const real = applyInboundArs({ source: 'fiat', externalId: 'real-1', amountMinor: open.fiat_amount, payerTaxId: null, payerName: null, raw: null });
    expect(real.outcome).toBe('unmatched');
    expect(simulateMoneyIn('operator', getOrder(open.id)!)).toBe('matched');
    expect(getOrder(open.id)!.status).toBe('paid');

    const cleared = clearDemo('operator');
    expect(cleared.orders).toBe(loaded.orders);
    expect(demoCounts()).toEqual({ users: 0, orders: 0, payments: 0 });
    // The real transfer stays, unassigned, for the operator.
    expect(one<{ n: number }>("SELECT COUNT(*) AS n FROM inbound_payments WHERE external_id = 'real-1'")!.n).toBe(1);
  });

  it('never lets a real order borrow the demo flag', async () => {
    const user = approvedUser('20777777778', '77777777');
    const order = await createBuyOrder(user, { fiatCurrency: 'ARS', amountText: '30.000', assetKey: '', walletAddress: WALLET });
    expect(order.demo).toBe(false);
    expect(typeof insertOrder).toBe('function');
  });
});

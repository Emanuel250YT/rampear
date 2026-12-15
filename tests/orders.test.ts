import { describe, expect, it, vi } from 'vitest';
import { run } from '@/server/db';
import { simulateMoneyIn } from '@/server/domain/admin';
import { applyInboundArs, applyInboundUsdt, cancelOrder, createBuyOrder, createSellOrder } from '@/server/domain/orders';
import { treasuryAddress } from '@/server/integrations/tron';
import { expireOrders } from '@/server/jobs';
import { confirmDirectSends, deliverPaidBuys } from '@/server/jobs/buy';
import { followPayouts, payReceivedSells } from '@/server/jobs/sell';
import { getOrder, listEvents } from '@/server/repos/orders';
import { findInbound } from '@/server/repos/payments';
import { priceFromRate } from '@/server/domain/pricing';
import { settleEarnings } from '@/server/domain/settlements';
import { getSettings, limitsFor, saveSettings } from '@/server/repos/settings';
import { listSettlements, unsettledEarnings } from '@/server/repos/settlements';
import { createUser, getUser, markEmailVerified, reviewKyc, setAccountType, submitBusinessKyc, submitKyc, type User } from '@/server/repos/users';

vi.spyOn(console, 'info').mockImplementation(() => undefined);

// A fixed market rate: $ 1.760,00 per USDT.
const RATE = 176_000;
vi.mock('@/server/integrations/market', () => ({
  MarketError: class MarketError extends Error {},
  usdtArsRate: async () => ({ rate: 176_000, ask: 176_100, bid: 175_900, sources: 12, fetchedAt: Date.now() }),
}));

const WALLET = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
let seq = 0;

function approvedUser(cuit: string, dni: string): User {
  const user = createUser({ email: `u${++seq}@rampear.example`, passwordHash: 'x', name: 'Juan Perez', country: 'AR', role: 'user' });
  markEmailVerified(user.id);
  submitKyc(user.id, { fullName: 'Juan Perez', docNumber: dni, taxId: cuit, birthDate: '1990-01-01' });
  reviewKyc(user.id, 'approved', null);
  return getUser(user.id)!;
}

function approvedBusiness(cuit: string): User {
  const user = createUser({ email: `b${++seq}@rampear.example`, passwordHash: 'x', name: 'Ana Gomez', country: 'AR', role: 'user', accountType: 'business' });
  markEmailVerified(user.id);
  submitBusinessKyc(user.id, { legalName: 'Acme Insumos S.A.', taxId: cuit, repName: 'Ana Gomez', repDocNumber: '28123456', repRole: 'Presidenta' });
  reviewKyc(user.id, 'approved', null);
  return getUser(user.id)!;
}

const age = (id: string) => run('UPDATE orders SET updated_at = updated_at - 60000 WHERE id = ?', id);

describe('buy', () => {
  it('gets unique centavos, matches the buyer’s own transfer and delivers in dry-run', async () => {
    const user = approvedUser('20123456786', '12345678');
    const a = await createBuyOrder(user, { fiatCurrency: 'ARS', amountText: '100.000', assetKey: '', walletAddress: WALLET });
    const b = await createBuyOrder(user, { fiatCurrency: 'ARS', amountText: '100.000', assetKey: '', walletAddress: WALLET });
    expect(a.status).toBe('awaiting_payment');
    expect(a.fiatAmount).toBeGreaterThan(10_000_000);
    expect(a.fiatAmount).toBeLessThan(10_000_100);
    expect(b.fiatAmount).not.toBe(a.fiatAmount);
    expect(a.price).toBe(priceFromRate(RATE, 'buy', getSettings()));
    expect(a.usdtAmount).toBe(Math.floor((a.fiatAmount * 1_000_000) / a.price));
    // The OTC desk's 3% in + 0.5% weekly out of the total, and at least the 2% floor left for the house.
    expect(a.refRate).toBe(RATE);
    expect(a.feeGateway).toBe(Math.floor((a.fiatAmount * 300) / 10_000));
    expect(a.feeWeekly).toBe(Math.floor((a.fiatAmount * 50) / 10_000));
    expect(a.margin!).toBeGreaterThanOrEqual(Math.floor((a.fiatAmount * 200) / 10_000));

    const thirdParty = applyInboundArs({ source: 'fiat', externalId: 'm1', amountMinor: a.fiatAmount, payerTaxId: '27111111112', payerName: 'Otra', raw: null });
    expect(thirdParty.outcome).toBe('third_party');
    expect(getOrder(a.id)!.status).toBe('awaiting_payment');

    const own = applyInboundArs({ source: 'fiat', externalId: 'm2', amountMinor: a.fiatAmount, payerTaxId: '20123456786', payerName: 'Juan', raw: null });
    expect(own).toMatchObject({ outcome: 'matched', orderId: a.id });
    expect(getOrder(a.id)!.status).toBe('paid');

    const again = applyInboundArs({ source: 'fiat', externalId: 'm2', amountMinor: a.fiatAmount, payerTaxId: '20123456786', payerName: 'Juan', raw: null });
    expect(again.outcome).toBe('duplicate');

    await deliverPaidBuys();
    const sending = getOrder(a.id)!;
    expect(sending.status).toBe('sending');
    expect(sending.txHash).toMatch(/^dry_/);

    age(a.id);
    await confirmDirectSends();
    expect(getOrder(a.id)!.status).toBe('completed');
    expect(listEvents(a.id).map((e) => e.type)).toEqual(['created', 'third_party_payment', 'paid', 'sending', 'sent', 'completed']);
  });

  it('sends a late payment for an expired order to review', async () => {
    const user = approvedUser('20222222223', '22222222');
    const order = await createBuyOrder(user, { fiatCurrency: 'ARS', amountText: '50.000', assetKey: '', walletAddress: WALLET });
    run('UPDATE orders SET expires_at = ? WHERE id = ?', Date.now() - 1000, order.id);
    expireOrders();
    expect(getOrder(order.id)!.status).toBe('expired');
    const late = applyInboundArs({ source: 'fiat', externalId: 'late-1', amountMinor: order.fiatAmount, payerTaxId: '20222222223', payerName: null, raw: null });
    expect(late.outcome).toBe('late');
    expect(getOrder(order.id)!.status).toBe('review');
  });

  it('refuses orders before KYC, outside limits or to a bad wallet', async () => {
    const fresh = createUser({ email: 'nokyc@rampear.example', passwordHash: 'x', name: 'Ana', country: 'AR', role: 'user' });
    markEmailVerified(fresh.id);
    await expect(createBuyOrder(getUser(fresh.id)!, { fiatCurrency: 'ARS', amountText: '100.000', assetKey: '', walletAddress: WALLET })).rejects.toThrow(/identidad/);
    const user = approvedUser('20333333334', '33333333');
    await expect(createBuyOrder(user, { fiatCurrency: 'ARS', amountText: '10', assetKey: '', walletAddress: WALLET })).rejects.toThrow(/mínimo/);
    await expect(createBuyOrder(user, { fiatCurrency: 'ARS', amountText: '100.000', assetKey: '', walletAddress: '0x123' })).rejects.toThrow(/dirección/);
  });

  it('lets the buyer cancel only while waiting for the payment', async () => {
    const user = approvedUser('20444444445', '44444444');
    const order = await createBuyOrder(user, { fiatCurrency: 'ARS', amountText: '20.000', assetKey: '', walletAddress: WALLET });
    expect(cancelOrder(order, true)).toBe(true);
    expect(cancelOrder(getOrder(order.id)!, true)).toBe(false);
  });
});

describe('sell', () => {
  it('pays a CBU in the seller’s name once the exact USDT arrives (dry-run)', async () => {
    const user = approvedUser('20555555556', '55555555');
    const order = await createSellOrder(user, { fiatCurrency: 'ARS', amountText: '50', assetKey: '', payout: '2850590940090418135201' });
    expect(order.status).toBe('awaiting_deposit');
    expect(order.depositAddress).toBe(treasuryAddress());
    expect(order.usdtAmount).toBeGreaterThan(50_000_000);
    expect(order.usdtAmount).toBeLessThan(50_010_000);
    expect(order.payoutTaxId).toBe('20555555556');
    expect(order.price).toBe(priceFromRate(RATE, 'sell', getSettings()));
    expect(order.fiatAmount).toBe(Math.floor((order.usdtAmount * order.price) / 1_000_000));
    const value = Math.floor((order.usdtAmount * RATE) / 1_000_000);
    expect(order.feeGateway).toBe(Math.floor((value * 50) / 10_000));
    expect(order.margin!).toBeGreaterThanOrEqual(Math.floor((value * 200) / 10_000));

    const wrong = applyInboundUsdt({ source: 'tron', txId: 'a'.repeat(64), from: 'Tsender', amountMicro: order.usdtAmount + 1 });
    expect(wrong.outcome).toBe('unmatched');
    expect(findInbound('tron', 'a'.repeat(64))?.status).toBe('unmatched');

    const right = applyInboundUsdt({ source: 'tron', txId: 'b'.repeat(64), from: 'Tsender', amountMicro: order.usdtAmount });
    expect(right).toMatchObject({ outcome: 'matched', orderId: order.id });
    expect(getOrder(order.id)!.status).toBe('received');

    await payReceivedSells();
    expect(getOrder(order.id)!.status).toBe('payout_pending');
    age(order.id);
    await followPayouts();
    expect(getOrder(order.id)!.status).toBe('completed');
  });

  it('refuses an invalid CBU', async () => {
    const user = approvedUser('20666666667', '66666666');
    await expect(createSellOrder(user, { fiatCurrency: 'ARS', amountText: '50', assetKey: '', payout: '2850590940090418135202' })).rejects.toThrow(/CBU/);
  });

  it('simulates the deposit from the operator panel in dry-run', async () => {
    const user = approvedUser('20777777778', '77777777');
    const order = await createSellOrder(user, { fiatCurrency: 'ARS', amountText: '75', assetKey: '', payout: '2850590940090418135201' });
    expect(simulateMoneyIn('admin', order)).toBe('matched');
    expect(getOrder(order.id)!.status).toBe('received');
  });
});

describe('business accounts', () => {
  it('stores the company as the account holder and the representative apart', () => {
    const company = approvedBusiness('30712345671');
    expect(company).toMatchObject({
      accountType: 'business',
      kycStatus: 'approved',
      kycFullName: 'Acme Insumos S.A.',
      kycTaxId: '30712345671',
      kycDocNumber: null,
      kycRepName: 'Ana Gomez',
      kycRepDocNumber: '28123456',
    });
  });

  it('keeps each kind of data on its own account type', () => {
    const person = createUser({ email: 'switch@rampear.example', passwordHash: 'x', name: 'Leo', country: 'AR', role: 'user' });
    submitBusinessKyc(person.id, { legalName: 'Otra S.R.L.', taxId: '33712345670', repName: 'Leo Diaz', repDocNumber: '30111222', repRole: 'Socio gerente' });
    expect(getUser(person.id)!.kycStatus).toBe('none');
    setAccountType(person.id, 'business');
    submitBusinessKyc(person.id, { legalName: 'Otra S.R.L.', taxId: '33712345670', repName: 'Leo Diaz', repDocNumber: '30111222', repRole: 'Socio gerente' });
    expect(getUser(person.id)).toMatchObject({ accountType: 'business', kycStatus: 'pending' });
    setAccountType(person.id, 'person');
    expect(getUser(person.id)!.accountType).toBe('business');
  });

  it('accepts a payment only from the company’s CUIT, not the representative’s', async () => {
    const company = approvedBusiness('30700000016');
    const order = await createBuyOrder(company, { fiatCurrency: 'ARS', amountText: '500.000', assetKey: '', walletAddress: WALLET });
    const fromRep = applyInboundArs({ source: 'fiat', externalId: 'biz-1', amountMinor: order.fiatAmount, payerTaxId: '27281234566', payerName: 'Ana Gomez', raw: null });
    expect(fromRep.outcome).toBe('third_party');
    const fromCompany = applyInboundArs({ source: 'fiat', externalId: 'biz-2', amountMinor: order.fiatAmount, payerTaxId: '30700000016', payerName: 'Acme Insumos S.A.', raw: null });
    expect(fromCompany).toMatchObject({ outcome: 'matched', orderId: order.id });
  });

  it('applies the business limits instead of the personal ones', async () => {
    const settings = getSettings();
    expect(limitsFor(settings, 'business').maxOrderArs).toBe(settings.maxOrderArsBusiness);
    const person = approvedUser('20888888889', '88888888');
    const company = approvedBusiness('34700000011');
    const big = { fiatCurrency: 'ARS' as const, amountText: '3.000.000', assetKey: '', walletAddress: WALLET };
    await expect(createBuyOrder(person, big)).rejects.toThrow(/máximo/);
    expect((await createBuyOrder(company, big)).status).toBe('awaiting_payment');
  });

  it('pays sells to an account with the company’s CUIT and legal name', async () => {
    const company = approvedBusiness('30715555553');
    const order = await createSellOrder(company, { fiatCurrency: 'ARS', amountText: '50', assetKey: '', payout: '2850590940090418135201' });
    expect(order).toMatchObject({ payoutTaxId: '30715555553', payoutHolder: 'Acme Insumos S.A.' });
  });
});

describe('earnings', () => {
  it('settles the margin of completed orders once, in USDT', async () => {
    const pending = unsettledEarnings();
    expect(pending.orders).toBeGreaterThan(0);
    expect(pending.margin).toBeGreaterThan(0);
    await expect(settleEarnings('admin', 'USDT')).rejects.toThrow(/dirección/);

    saveSettings({ ...getSettings(), ownerUsdtAddress: WALLET });
    const settlement = await settleEarnings('admin', 'USDT');
    expect(settlement).toMatchObject({ status: 'sent', currency: 'USDT', amount: pending.marginUsdt, margin: pending.margin, ordersCount: pending.orders });
    expect(settlement.reference).toMatch(/^dry_/);
    expect(unsettledEarnings().orders).toBe(0);
    await expect(settleEarnings('admin', 'USDT')).rejects.toThrow(/No hay ganancias/);
    expect(listSettlements()[0]!.id).toBe(settlement.id);
  });

  it('refuses a pesos settlement without a valid account', async () => {
    saveSettings({ ...getSettings(), ownerCbu: '2850590940090418135201', ownerName: '', ownerCuit: '' });
    await expect(settleEarnings('admin', 'ARS')).rejects.toThrow(/titular/);
  });
});

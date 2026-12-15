import { randomBytes, randomUUID } from 'node:crypto';
import { all, now, one, run, transaction } from '@/server/db';
import { hashPassword } from '@/server/auth';
import { defaultAsset } from '@/server/domain/assets';
import { UserError } from '@/server/domain/errors';
import { fiatForUsdt, toDecimal, usdtForFiat, USDT_DECIMALS } from '@/server/domain/money';
import { arsPrices, breakdown } from '@/server/domain/pricing';
import { env } from '@/server/env';
import { addressFromPrivateKey, treasuryAddress } from '@/server/integrations/tron';
import { addEvent, insertOrder, newOrderId, type OrderStatus } from '@/server/repos/orders';
import { audit, recordInbound, settleInbound } from '@/server/repos/payments';
import { getSettings } from '@/server/repos/settings';
import { addWallet } from '@/server/repos/wallets';

/*
 * Demo data, loaded only when the operator asks for it (Ajustes → Datos demo). Every row is
 * flagged demo: the worker simulates demo orders in every mode, real payments never match them,
 * they never count as earnings, and one click removes them all. Prices come from the live market,
 * so the numbers look like a real day. Loading is refused in live mode.
 */

export const DEMO_PASSWORD = 'DemoRampear2026';
const HOUR = 60 * 60_000;

export function demoAllowed(): boolean {
  return env.FIAT_PAYOUTS !== 'live' && env.CRYPTO_SENDS !== 'live';
}

export function demoCounts(): { users: number; orders: number; payments: number } {
  return {
    users: one<{ n: number }>('SELECT COUNT(*) AS n FROM users WHERE demo = 1')!.n,
    orders: one<{ n: number }>('SELECT COUNT(*) AS n FROM orders WHERE demo = 1')!.n,
    payments: one<{ n: number }>('SELECT COUNT(*) AS n FROM inbound_payments WHERE demo = 1')!.n,
  };
}

/** A valid CUIT for the given prefix and DNI; the DNI is bumped until the check digit is a digit. */
function cuit(prefix: string, dni: number): string {
  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  for (let n = dni; ; n++) {
    const base = `${prefix}${String(n).padStart(8, '0')}`;
    const sum = [...base].reduce((acc, d, i) => acc + Number(d) * weights[i]!, 0);
    const check = 11 - (sum % 11);
    if (check === 10) continue;
    return `${base}${check === 11 ? 0 : check}`;
  }
}

const fakeHash = () => `dry_${randomBytes(32).toString('hex')}`;
const demoWallet = () => addressFromPrivateKey(randomBytes(32).toString('hex'));

interface DemoPerson {
  key: string;
  email: string;
  name: string;
  type: 'person' | 'business';
  kyc: 'approved' | 'pending';
  legalName: string;
  taxId: string;
  doc: string | null;
  rep?: { name: string; doc: string; role: string };
}

// DNIs in the 1,000,000 range: structurally valid, and far from anyone who would sign up.
const PEOPLE: DemoPerson[] = [
  { key: 'lucia', email: 'demo.lucia@rampear.example', name: 'Lucía Fernández', type: 'person', kyc: 'approved', legalName: 'Lucía Fernández', taxId: cuit('27', 1_000_101), doc: null },
  { key: 'martin', email: 'demo.martin@rampear.example', name: 'Martín Sosa', type: 'person', kyc: 'approved', legalName: 'Martín Sosa', taxId: cuit('20', 1_000_202), doc: null },
  {
    key: 'andes',
    email: 'demo.empresa@rampear.example',
    name: 'Carolina Ruiz',
    type: 'business',
    kyc: 'approved',
    legalName: 'Andes Logística S.A.',
    taxId: cuit('30', 1_000_303),
    doc: null,
    rep: { name: 'Carolina Ruiz', doc: '1000404', role: 'Apoderada' },
  },
  { key: 'pablo', email: 'demo.pablo@rampear.example', name: 'Pablo Giménez', type: 'person', kyc: 'pending', legalName: 'Pablo Giménez', taxId: cuit('20', 1_000_505), doc: null },
  {
    key: 'norte',
    email: 'demo.norte@rampear.example',
    name: 'Diego Paz',
    type: 'business',
    kyc: 'pending',
    legalName: 'Norte Agro S.R.L.',
    taxId: cuit('30', 1_000_606),
    doc: null,
    rep: { name: 'Diego Paz', doc: '1000707', role: 'Socio gerente' },
  },
];

export async function loadDemo(actorId: string): Promise<{ users: number; orders: number }> {
  if (!demoAllowed()) throw new UserError('Los datos demo solo se cargan en modo de prueba.');
  if (demoCounts().users > 0) throw new UserError('Los datos demo ya están cargados. Borralos primero si querés cargarlos de nuevo.');
  const settings = getSettings();
  const prices = await arsPrices(settings);
  const rate = prices.market.rate;
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const asset = defaultAsset();
  const treasury = treasuryAddress() ?? 'dry-run-treasury';
  const t = now();

  return transaction(() => {
    const ids: Record<string, string> = {};
    const wallets: Record<string, string> = {};
    for (const p of PEOPLE) {
      const id = randomUUID();
      ids[p.key] = id;
      const dni = p.type === 'person' ? p.taxId.slice(2, 10).replace(/^0+/, '') : null;
      run(
        `INSERT INTO users (id, email, password_hash, name, country, account_type, role, email_verified_at, kyc_status, kyc_full_name,
           kyc_doc_number, kyc_tax_id, kyc_birth_date, kyc_submitted_at, kyc_reviewed_at, kyc_rep_name, kyc_rep_doc_number, kyc_rep_role, demo, created_at)
         VALUES (?, ?, ?, ?, 'AR', ?, 'user', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        id,
        p.email,
        passwordHash,
        p.name,
        p.type,
        t - 30 * 24 * HOUR,
        p.kyc,
        p.legalName,
        dni,
        p.taxId,
        p.type === 'person' ? '1990-05-14' : null,
        t - 20 * HOUR,
        p.kyc === 'approved' ? t - 19 * HOUR : null,
        p.rep?.name ?? null,
        p.rep?.doc ?? null,
        p.rep?.role ?? null,
        t - 30 * 24 * HOUR,
      );
      if (p.kyc === 'approved') {
        wallets[p.key] = demoWallet();
        addWallet({ userId: id, chain: 'tron', address: wallets[p.key]!, label: p.type === 'business' ? 'Tesorería de la empresa' : 'Mi billetera' });
      }
    }

    let count = 0;
    const buy = (who: string, pesos: number, status: OrderStatus, agoHours: number, extra: { note?: string } = {}) => {
      const p = PEOPLE.find((x) => x.key === who)!;
      const fiatAmount = pesos * 100 + 1 + Math.floor(Math.random() * 98);
      const usdtAmount = usdtForFiat(fiatAmount, prices.buy);
      const createdAt = t - agoHours * HOUR;
      const done = status === 'completed';
      const paid = done || status === 'review';
      const id = newOrderId();
      insertOrder({
        id,
        userId: ids[who]!,
        side: 'buy',
        status,
        fiatCurrency: 'ARS',
        fiatAmount,
        usdtAmount,
        price: prices.buy,
        assetChain: asset.chain,
        assetSymbol: asset.symbol,
        assetRef: asset.ref,
        assetAmount: toDecimal(usdtAmount, USDT_DECIMALS),
        walletAddress: wallets[who]!,
        depositAddress: null,
        depositMemo: null,
        payoutCbu: null,
        payoutAlias: null,
        payoutHolder: null,
        payoutTaxId: null,
        payoutBankCode: null,
        payoutAccount: null,
        gatewaySwapId: null,
        gatewayToken: null,
        gatewayStatus: null,
        txHash: done ? fakeHash() : null,
        destTxHash: null,
        fiatRef: null,
        fiatQr: null,
        note: extra.note ?? null,
        ...breakdown('buy', settings, rate, fiatAmount, usdtAmount),
        demo: true,
        channel: who === 'andes' ? 'api' : 'web',
        clientRef: who === 'andes' ? `INV-${2040 + count}` : null,
        createdAt,
        paidAt: paid ? createdAt + 6 * 60_000 : null,
        completedAt: done ? createdAt + 8 * 60_000 : null,
        expiresAt: status === 'awaiting_payment' ? t + settings.buyExpiryMinutes * 60_000 : createdAt + settings.buyExpiryMinutes * 60_000,
      });
      if (paid) {
        const inbound = recordInbound({
          source: 'simulated',
          externalId: `demo_${id}`,
          currency: 'ARS',
          amount: fiatAmount,
          payerName: status === 'review' ? 'Transportes del Valle SRL' : p.legalName,
          payerRef: status === 'review' ? cuit('30', 1_000_808) : p.taxId,
          raw: JSON.stringify({ demo: true }),
          demo: true,
          createdAt: createdAt + 6 * 60_000,
        })!;
        settleInbound(inbound.id, status === 'review' ? 'review' : 'matched', id);
        addEvent(id, status === 'review' ? 'third_party_payment' : 'paid', { demo: true });
      }
      if (done) addEvent(id, 'completed', { demo: true });
      count++;
    };

    const sell = (who: string, usdt: number, status: OrderStatus, agoHours: number) => {
      const p = PEOPLE.find((x) => x.key === who)!;
      const usdtAmount = usdt * 1_000_000 + 1 + Math.floor(Math.random() * 9_998);
      const fiatAmount = fiatForUsdt(usdtAmount, prices.sell);
      const createdAt = t - agoHours * HOUR;
      const done = status === 'completed';
      const id = newOrderId();
      insertOrder({
        id,
        userId: ids[who]!,
        side: 'sell',
        status,
        fiatCurrency: 'ARS',
        fiatAmount,
        usdtAmount,
        price: prices.sell,
        assetChain: asset.chain,
        assetSymbol: asset.symbol,
        assetRef: asset.ref,
        assetAmount: toDecimal(usdtAmount, USDT_DECIMALS),
        walletAddress: null,
        depositAddress: treasury,
        depositMemo: null,
        payoutCbu: null,
        payoutAlias: `${who}.demo.cuenta`,
        payoutHolder: p.legalName,
        payoutTaxId: p.taxId,
        payoutBankCode: null,
        payoutAccount: null,
        gatewaySwapId: null,
        gatewayToken: null,
        gatewayStatus: null,
        txHash: done ? fakeHash().slice(4) : null,
        destTxHash: null,
        fiatRef: done ? `dry_tx_${randomBytes(6).toString('hex')}` : null,
        fiatQr: null,
        note: null,
        ...breakdown('sell', settings, rate, fiatAmount, usdtAmount),
        demo: true,
        channel: who === 'andes' ? 'api' : 'web',
        clientRef: who === 'andes' ? `INV-${2040 + count}` : null,
        createdAt,
        paidAt: done ? createdAt + 4 * 60_000 : null,
        completedAt: done ? createdAt + 7 * 60_000 : null,
        expiresAt: status === 'awaiting_deposit' ? t + settings.sellExpiryMinutes * 60_000 : createdAt + settings.sellExpiryMinutes * 60_000,
      });
      if (done) {
        const inbound = recordInbound({
          source: 'simulated',
          externalId: `demo_${id}`,
          currency: 'USDT',
          amount: usdtAmount,
          payerName: null,
          payerRef: demoWallet(),
          raw: null,
          demo: true,
          createdAt: createdAt + 4 * 60_000,
        })!;
        settleInbound(inbound.id, 'matched', id);
        addEvent(id, 'received', { demo: true });
        addEvent(id, 'completed', { demo: true });
      }
      count++;
    };

    buy('lucia', 250_000, 'completed', 6);
    buy('andes', 3_500_000, 'completed', 5);
    sell('martin', 150, 'completed', 4);
    buy('martin', 120_000, 'completed', 3);
    sell('andes', 2_000, 'completed', 2);
    buy('andes', 1_200_000, 'review', 1.5, { note: 'El pago llegó desde otro CUIT. Revisar antes de enviar.' });
    buy('lucia', 80_000, 'awaiting_payment', 0.1);
    sell('martin', 60, 'awaiting_deposit', 0.05);
    buy('lucia', 45_000, 'expired', 26);
    buy('martin', 300_000, 'cancelled', 28);

    // A transfer nobody's order explains: shows up in Pagos for the operator to assign or ignore.
    recordInbound({
      source: 'simulated',
      externalId: `demo_unmatched_${randomBytes(4).toString('hex')}`,
      currency: 'ARS',
      amount: 6_000_000 + 37,
      payerName: 'Juan Pérez',
      payerRef: cuit('20', 1_000_909),
      raw: JSON.stringify({ demo: true }),
      demo: true,
      createdAt: t - 40 * 60_000,
    });

    audit(actorId, 'demo.load', null, { users: PEOPLE.length, orders: count });
    return { users: PEOPLE.length, orders: count };
  });
}

/** Removes every demo row: payments, order history, orders, and the demo accounts with their sessions and keys. */
export function clearDemo(actorId: string): { users: number; orders: number } {
  return transaction(() => {
    const before = demoCounts();
    const orderIds = all<{ id: string }>('SELECT id FROM orders WHERE demo = 1').map((r) => r.id);
    run('DELETE FROM inbound_payments WHERE demo = 1 OR order_id IN (SELECT id FROM orders WHERE demo = 1)');
    run('DELETE FROM order_events WHERE order_id IN (SELECT id FROM orders WHERE demo = 1)');
    run('UPDATE orders SET settlement_id = NULL WHERE demo = 1');
    run('DELETE FROM orders WHERE demo = 1');
    // Sessions, email tokens, wallets and API keys go with their user (ON DELETE CASCADE), but
    // foreign keys may be off on this connection, so they are deleted explicitly too.
    for (const table of ['sessions', 'email_tokens', 'wallets', 'api_keys']) {
      run(`DELETE FROM ${table} WHERE user_id IN (SELECT id FROM users WHERE demo = 1)`);
    }
    run('DELETE FROM users WHERE demo = 1');
    if (orderIds.length) run(`DELETE FROM audit_log WHERE target IN (${orderIds.map(() => '?').join(', ')})`, ...orderIds);
    audit(actorId, 'demo.clear', null, before);
    return { users: before.users, orders: before.orders };
  });
}

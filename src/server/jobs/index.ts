import { now, run } from '@/server/db';
import { env, liveModeProblems } from '@/server/env';
import { confirmDirectSends, deliverPaidBuys, followBoCharges, followBuySwaps } from '@/server/jobs/buy';
import { followIdentityChecks } from '@/server/domain/kyc';
import { detectTreasuryDeposits, followPayouts, followSellSwaps, payReceivedSells } from '@/server/jobs/sell';
import { addEvent } from '@/server/repos/orders';
import { all } from '@/server/db';
import { setState } from '@/server/repos/settings';

/*
 * One worker tick. Each job is isolated: one failing (a node timeout, an API hiccup) is logged
 * and the rest still run. Money-moving jobs are skipped while live mode is misconfigured.
 */

export function expireOrders(): number {
  const t = now();
  const due = all<{ id: string; side: string }>(
    `SELECT id, side FROM orders WHERE status IN ('awaiting_payment', 'awaiting_deposit') AND expires_at < ?
       AND (gateway_status IS NULL OR gateway_status IN ('AWAITING_DEPOSIT', 'EXPIRED'))`,
    t,
  );
  for (const o of due) {
    const result = run(`UPDATE orders SET status = 'expired', updated_at = ? WHERE id = ? AND status IN ('awaiting_payment', 'awaiting_deposit')`, t, o.id);
    if (result.changes === 1) addEvent(o.id, 'expired');
  }
  return due.length;
}

type Job = [name: string, fn: () => unknown, movesMoney: boolean];

const JOBS: Job[] = [
  ['expire', expireOrders, false],
  ['bo-charges', followBoCharges, false],
  ['treasury-deposits', detectTreasuryDeposits, false],
  ['sell-swaps', followSellSwaps, false],
  ['deliver-buys', deliverPaidBuys, true],
  ['confirm-sends', confirmDirectSends, false],
  ['buy-swaps', followBuySwaps, false],
  ['pay-sells', payReceivedSells, true],
  ['payouts', followPayouts, false],
  ['identity-checks', followIdentityChecks, false],
];

export async function runTick(log: (message: string) => void = console.error): Promise<void> {
  const blocked = liveModeProblems().length > 0 && (env.FIAT_PAYOUTS === 'live' || env.CRYPTO_SENDS === 'live');
  for (const [name, fn, movesMoney] of JOBS) {
    if (movesMoney && blocked) continue;
    try {
      await fn();
    } catch (error) {
      log(`[worker] ${name} failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  setState('worker_heartbeat', String(now()));
}

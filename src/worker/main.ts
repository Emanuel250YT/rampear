import { randomUUID } from 'node:crypto';
import { env, liveModeProblems } from '@/server/env';
import { runTick } from '@/server/jobs';
import { acquireLease } from '@/server/repos/settings';

/*
 * The background worker: expires orders, notices money arriving, sends crypto and pays pesos.
 * Run exactly one per database (`npm run worker`); a lease in the database stops a second copy
 * from moving money even if one is started by mistake.
 */
const owner = `worker-${randomUUID().slice(0, 8)}`;
let stopping = false;

async function loop(): Promise<void> {
  console.info(`[worker] ${owner} started: fiat payouts ${env.FIAT_PAYOUTS}, crypto sends ${env.CRYPTO_SENDS}, Tron ${env.TRON_NETWORK}`);
  for (const problem of liveModeProblems()) console.warn(`[worker] ${problem}: money jobs are paused`);
  while (!stopping) {
    if (acquireLease('money', owner, env.WORKER_INTERVAL_MS * 3)) await runTick();
    await new Promise((resolve) => setTimeout(resolve, env.WORKER_INTERVAL_MS));
  }
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    stopping = true;
    console.info(`[worker] ${owner} stopping`);
    setTimeout(() => process.exit(0), 500);
  });
}

void loop();

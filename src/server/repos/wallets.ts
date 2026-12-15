import { randomUUID } from 'node:crypto';
import { all, now, one, run } from '@/server/db';

/*
 * Authorized wallets: the addresses an account has approved, signed in, as destinations for its
 * purchases. API orders can only send to these, so a leaked API key cannot redirect funds; the
 * web form authorizes a new address when the signed-in user types it.
 */

export interface Wallet {
  id: string;
  userId: string;
  chain: string;
  address: string;
  label: string;
  createdAt: number;
}

interface WalletRow {
  id: string;
  user_id: string;
  chain: string;
  address: string;
  label: string;
  created_at: number;
}

const toWallet = (r: WalletRow): Wallet => ({ id: r.id, userId: r.user_id, chain: r.chain, address: r.address, label: r.label, createdAt: r.created_at });

export const MAX_WALLETS = 50;

/** EVM addresses are case-insensitive (checksum casing only); every other chain is compared as typed. */
export function normalizeAddress(chain: string, address: string): string {
  const a = address.trim();
  return /^0x[0-9a-fA-F]{40}$/.test(a) ? a.toLowerCase() : a;
}

export function listWallets(userId: string, chain?: string): Wallet[] {
  const rows = chain
    ? all<WalletRow>('SELECT * FROM wallets WHERE user_id = ? AND chain = ? ORDER BY created_at ASC', userId, chain)
    : all<WalletRow>('SELECT * FROM wallets WHERE user_id = ? ORDER BY created_at ASC', userId);
  return rows.map(toWallet);
}

export function findWallet(userId: string, chain: string, address: string): Wallet | null {
  const row = one<WalletRow>('SELECT * FROM wallets WHERE user_id = ? AND chain = ? AND address = ?', userId, chain, normalizeAddress(chain, address));
  return row ? toWallet(row) : null;
}

export function countWallets(userId: string): number {
  return one<{ n: number }>('SELECT COUNT(*) AS n FROM wallets WHERE user_id = ?', userId)?.n ?? 0;
}

/** Adds the wallet, or returns the one already authorized with that address. */
export function addWallet(input: { userId: string; chain: string; address: string; label: string }): Wallet {
  const existing = findWallet(input.userId, input.chain, input.address);
  if (existing) return existing;
  const id = randomUUID();
  run(
    'INSERT INTO wallets (id, user_id, chain, address, label, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    id,
    input.userId,
    input.chain,
    normalizeAddress(input.chain, input.address),
    input.label.trim(),
    now(),
  );
  return toWallet(one<WalletRow>('SELECT * FROM wallets WHERE id = ?', id)!);
}

export function removeWallet(userId: string, id: string): boolean {
  return run('DELETE FROM wallets WHERE id = ? AND user_id = ?', id, userId).changes === 1;
}

import { secp256k1 } from '@noble/curves/secp256k1.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { keccak_256 } from '@noble/hashes/sha3.js';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';
import { createBase58check } from '@scure/base';
import { env, required } from '@/server/env';

/*
 * The Tron treasury: USDT (TRC-20) in and out. Transactions are built by the node
 * (triggersmartcontract), checked against what we asked for, signed here with the treasury key
 * and broadcast. Reads use a Tron full node's HTTP API (TRON_API_URL). No TronWeb: its dependency tree carries open
 * advisories, and this is the only part of it the app needs.
 */

const base58check = createBase58check(sha256);
const TRANSFER_SELECTOR = 'a9059cbb'; // transfer(address,uint256)
const TRANSFER_TOPIC = 'ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'; // Transfer(address,address,uint256)

export class TronError extends Error {
  constructor(message: string, readonly code: string | null = null) {
    super(message);
    this.name = 'TronError';
  }
}

/* ---------------------------------------------------------------- addresses */

/** 21-byte hex ("41…") to base58 ("T…"). */
export function hexToAddress(hex: string): string {
  const clean = hex.replace(/^0x/, '').toLowerCase();
  const full = clean.length === 40 ? `41${clean}` : clean;
  return base58check.encode(hexToBytes(full));
}

/** Base58 ("T…") to 21-byte hex ("41…"). Throws on a bad checksum. */
export function addressToHex(address: string): string {
  const bytes = base58check.decode(address);
  if (bytes.length !== 21 || bytes[0] !== 0x41) throw new TronError('Not a Tron address');
  return bytesToHex(bytes);
}

export function isTronAddress(address: string): boolean {
  if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address)) return false;
  try {
    addressToHex(address);
    return true;
  } catch {
    return false;
  }
}

export function addressFromPrivateKey(privateKeyHex: string): string {
  const pub = secp256k1.getPublicKey(hexToBytes(privateKeyHex.replace(/^0x/, '')), false); // 65 bytes, 0x04 prefix
  const hash = keccak_256(pub.subarray(1));
  return hexToAddress(`41${bytesToHex(hash.subarray(12))}`);
}

export function treasuryAddress(): string | null {
  return env.TRON_TREASURY_PRIVATE_KEY ? addressFromPrivateKey(env.TRON_TREASURY_PRIVATE_KEY) : null;
}

/* ---------------------------------------------------------------- signing */

/** Tron signature: r || s || v (v = recovery + 27), over the 32-byte txID. */
export function signTxId(txIdHex: string, privateKeyHex: string): string {
  const sig = secp256k1.sign(hexToBytes(txIdHex), hexToBytes(privateKeyHex.replace(/^0x/, '')), { prehash: false, format: 'recovered' });
  const recovery = sig[0]!;
  return bytesToHex(sig.subarray(1)) + (recovery + 27).toString(16).padStart(2, '0');
}

export function encodeTransfer(toAddress: string, amount: bigint): string {
  const to = addressToHex(toAddress).slice(2).padStart(64, '0');
  const value = amount.toString(16).padStart(64, '0');
  return to + value;
}

/* ---------------------------------------------------------------- node calls */

async function node<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${required(env.tron.apiUrl, 'TRON_API_URL')}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      accept: 'application/json',
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(env.TRON_API_KEY && env.TRON_API_KEY_HEADER ? { [env.TRON_API_KEY_HEADER]: env.TRON_API_KEY } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new TronError(`Tron node ${path} answered ${response.status}`);
  return (await response.json()) as T;
}

interface UnsignedTx {
  txID: string;
  raw_data: Record<string, unknown>;
  raw_data_hex: string;
  visible?: boolean;
}

/**
 * Builds a USDT transfer from `from` and checks it before anyone signs it: the txID must be the
 * hash of raw_data_hex, and the hex must hold our call data, contract and owner.
 */
export async function buildUsdtTransfer(from: string, to: string, amountMicro: number): Promise<UnsignedTx> {
  const parameter = encodeTransfer(to, BigInt(amountMicro));
  const res = await node<{ result?: { result?: boolean; message?: string; code?: string }; transaction?: UnsignedTx }>('/wallet/triggersmartcontract', {
    owner_address: from,
    contract_address: env.tron.usdtContract,
    function_selector: 'transfer(address,uint256)',
    parameter,
    fee_limit: env.TRON_FEE_LIMIT_SUN,
    call_value: 0,
    visible: true,
  });
  const tx = res.transaction;
  if (!res.result?.result || !tx) {
    const message = res.result?.message ? Buffer.from(res.result.message, 'hex').toString('utf8') : 'unknown error';
    throw new TronError(`Could not build the USDT transfer: ${message}`, res.result?.code ?? null);
  }
  const hex = tx.raw_data_hex.toLowerCase();
  if (bytesToHex(sha256(hexToBytes(hex))) !== tx.txID.toLowerCase()) throw new TronError('The node returned a transaction whose id does not match its body');
  if (!hex.includes(TRANSFER_SELECTOR + parameter)) throw new TronError('The node returned a transaction with other call data');
  if (!hex.includes(addressToHex(env.tron.usdtContract))) throw new TronError('The node returned a transaction for another contract');
  if (!hex.includes(addressToHex(from))) throw new TronError('The node returned a transaction from another owner');
  return tx;
}

export async function broadcast(tx: UnsignedTx, signature: string): Promise<void> {
  const res = await node<{ result?: boolean; code?: string; message?: string; txid?: string }>('/wallet/broadcasttransaction', {
    ...tx,
    visible: true,
    signature: [signature],
  });
  if (!res.result) {
    const message = res.message ? Buffer.from(res.message, 'hex').toString('utf8') : res.code ?? 'rejected';
    throw new TronError(`Broadcast rejected: ${message}`, res.code ?? null);
  }
}

export type TxOutcome =
  | { state: 'unknown' }
  | { state: 'pending' }
  | { state: 'failed'; reason: string }
  | { state: 'confirmed'; transfers: { from: string; to: string; contract: string; amount: bigint }[]; blockNumber: number };

interface TxInfo {
  id?: string;
  blockNumber?: number;
  contract_address?: string;
  receipt?: { result?: string };
  result?: string;
  resMessage?: string;
  log?: { address: string; topics: string[]; data: string }[];
}

/** Reads a transaction from the solidified chain (about a minute behind, irreversible). */
export async function transactionOutcome(txId: string): Promise<TxOutcome> {
  const info = await node<TxInfo>('/walletsolidity/gettransactioninfobyid', { value: txId });
  if (!info.id) {
    const pending = await node<{ txID?: string }>('/wallet/gettransactionbyid', { value: txId });
    return pending.txID ? { state: 'pending' } : { state: 'unknown' };
  }
  if (info.result === 'FAILED' || (info.receipt?.result && info.receipt.result !== 'SUCCESS')) {
    const reason = info.resMessage ? Buffer.from(info.resMessage, 'hex').toString('utf8') : info.receipt?.result ?? 'FAILED';
    return { state: 'failed', reason };
  }
  const transfers = (info.log ?? [])
    .filter((l) => l.topics?.[0]?.toLowerCase() === TRANSFER_TOPIC && l.topics.length >= 3)
    .map((l) => ({
      contract: hexToAddress(`41${l.address.replace(/^41/, '').slice(-40)}`),
      from: hexToAddress(`41${l.topics[1]!.slice(-40)}`),
      to: hexToAddress(`41${l.topics[2]!.slice(-40)}`),
      amount: BigInt(`0x${l.data || '0'}`),
    }));
  return { state: 'confirmed', transfers, blockNumber: info.blockNumber ?? 0 };
}

export interface Trc20Transfer {
  txId: string;
  from: string;
  to: string;
  amount: bigint;
  timestamp: number;
}

/** Confirmed USDT transfers into `address` since `sinceMs`, newest first. */
export async function incomingUsdt(address: string, sinceMs: number): Promise<Trc20Transfer[]> {
  const params = new URLSearchParams({
    only_to: 'true',
    only_confirmed: 'true',
    limit: '200',
    contract_address: env.tron.usdtContract,
    min_timestamp: String(Math.max(0, sinceMs)),
  });
  const res = await node<{ success?: boolean; data?: { transaction_id: string; from: string; to: string; value: string; block_timestamp: number; type?: string }[] }>(
    `/v1/accounts/${address}/transactions/trc20?${params}`,
  );
  return (res.data ?? [])
    .filter((t) => (t.type ?? 'Transfer') === 'Transfer' && t.to === address)
    .map((t) => ({ txId: t.transaction_id, from: t.from, to: t.to, amount: BigInt(t.value), timestamp: t.block_timestamp }));
}

export interface TreasuryBalances {
  address: string;
  trxSun: number;
  usdtMicro: number;
}

export async function balances(address: string): Promise<TreasuryBalances> {
  const res = await node<{ data?: { balance?: number; trc20?: Record<string, string>[] }[] }>(`/v1/accounts/${address}`);
  const account = res.data?.[0];
  const usdt = account?.trc20?.find((entry) => entry[env.tron.usdtContract] !== undefined)?.[env.tron.usdtContract];
  return { address, trxSun: account?.balance ?? 0, usdtMicro: usdt ? Number(usdt) : 0 };
}

/** Signs and broadcasts a USDT transfer from the treasury; returns the txID before broadcasting it. */
export async function sendUsdtFromTreasury(to: string, amountMicro: number, onSigned: (txId: string) => void): Promise<string> {
  const key = env.TRON_TREASURY_PRIVATE_KEY;
  if (!key) throw new TronError('TRON_TREASURY_PRIVATE_KEY is not set');
  const from = addressFromPrivateKey(key);
  const tx = await buildUsdtTransfer(from, to, amountMicro);
  const signature = signTxId(tx.txID, key);
  // Record the id first: if the process dies after broadcasting, the order still knows its tx.
  onSigned(tx.txID);
  await broadcast(tx, signature);
  return tx.txID;
}

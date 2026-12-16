import { ed25519 } from '@noble/curves/ed25519.js';
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { argon2idAsync } from '@noble/hashes/argon2.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import { keccak_256 } from '@noble/hashes/sha3.js';
import { base32nopad, base58, createBase58check } from '@scure/base';
import { HDKey } from '@scure/bip32';
import { generateMnemonic, mnemonicToSeedSync, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import type { WalletFamily } from '@/lib/wallet-families';

/*
 * The customer's wallet, made on their device (Cosmos Pay Auth, "one wallet per app"): a 12-word
 * recovery phrase from which every address derives on the standard paths, so the same words open it
 * in any other wallet:
 *   Stellar  m/44'/148'/0'        (SEP-0005, Ed25519)
 *   Solana   m/44'/501'/0'/0'     (Ed25519, as Phantom and Solflare)
 *   EVM      m/44'/60'/0'/0/0     (secp256k1, one address on every EVM network)
 *   Tron     m/44'/195'/0'/0/0    (secp256k1)
 * The phrase never leaves the device in clear: the cloud copy is the sealed box of Cosmos Pay's
 * backups (v4: AES-256-GCM under a random data key, that key under Argon2id of the password).
 *
 * Pure functions only (no DOM, no fetch), so the browser and the server share them.
 */

export { EVM_CHAINS, familyOf, WALLET_FAMILIES, type WalletFamily } from '@/lib/wallet-families';

/* ---------------------------------------------------------------- phrase and keys */

export const newPhrase = (): string => generateMnemonic(wordlist, 128);
export const normalizePhrase = (phrase: string): string => phrase.trim().toLowerCase().split(/\s+/).join(' ');
export const isValidPhrase = (phrase: string): boolean => validateMnemonic(normalizePhrase(phrase), wordlist);

/** SLIP-0010 for Ed25519: hardened steps only. */
function slip10Ed25519(seed: Uint8Array, path: number[]): Uint8Array {
  let node = hmac(sha512, new TextEncoder().encode('ed25519 seed'), seed);
  for (const index of path) {
    const data = new Uint8Array(37);
    data.set(node.slice(0, 32), 1);
    new DataView(data.buffer).setUint32(33, (index | 0x80000000) >>> 0);
    const chainCode = node.slice(32);
    node = hmac(sha512, chainCode, data);
  }
  return node.slice(0, 32);
}

export interface WalletKeys {
  stellar: Uint8Array;
  solana: Uint8Array;
  evm: Uint8Array;
  tron: Uint8Array;
}

export function deriveKeys(phrase: string): WalletKeys {
  const seed = mnemonicToSeedSync(normalizePhrase(phrase));
  const hd = HDKey.fromMasterSeed(seed);
  const secp = (path: string): Uint8Array => {
    const key = hd.derive(path).privateKey;
    if (!key) throw new Error('derivation failed');
    return key;
  };
  return {
    stellar: slip10Ed25519(seed, [44, 148, 0]),
    solana: slip10Ed25519(seed, [44, 501, 0, 0]),
    evm: secp("m/44'/60'/0'/0/0"),
    tron: secp("m/44'/195'/0'/0/0"),
  };
}

/* ---------------------------------------------------------------- addresses */

function crc16xmodem(bytes: Uint8Array): number {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

/** A Stellar account id (G…) from an Ed25519 public key. */
export function stellarAddress(publicKey: Uint8Array): string {
  const payload = new Uint8Array(33);
  payload[0] = 6 << 3;
  payload.set(publicKey, 1);
  const crc = crc16xmodem(payload);
  const full = new Uint8Array(35);
  full.set(payload);
  full[33] = crc & 0xff;
  full[34] = crc >> 8;
  return base32nopad.encode(full);
}

/** The Ed25519 public key inside a Stellar account id, or null when the id is not valid. */
export function stellarPublicKey(address: string): Uint8Array | null {
  if (!/^G[A-Z2-7]{55}$/.test(address)) return null;
  let raw: Uint8Array;
  try {
    raw = base32nopad.decode(address);
  } catch {
    return null;
  }
  if (raw.length !== 35 || raw[0] !== 6 << 3) return null;
  const crc = crc16xmodem(raw.slice(0, 33));
  if (raw[33] !== (crc & 0xff) || raw[34] !== crc >> 8) return null;
  return raw.slice(1, 33);
}

const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** The 20-byte account of a secp256k1 public key (any encoding). */
function ethAccount(publicKey: Uint8Array): Uint8Array {
  const uncompressed = secp256k1.Point.fromBytes(publicKey).toBytes(false);
  return keccak_256(uncompressed.slice(1)).slice(12);
}

/** EIP-55 checksum casing. */
export function checksumAddress(account: Uint8Array): string {
  const lower = hex(account);
  const hash = hex(keccak_256(new TextEncoder().encode(lower)));
  let out = '0x';
  for (let i = 0; i < 40; i++) out += parseInt(hash[i], 16) >= 8 ? lower[i].toUpperCase() : lower[i];
  return out;
}

const base58check = createBase58check(sha256);

export function tronAddress(account: Uint8Array): string {
  const payload = new Uint8Array(21);
  payload[0] = 0x41;
  payload.set(account, 1);
  return base58check.encode(payload);
}

export type WalletAddresses = Record<WalletFamily, string>;

export function addressesOf(keys: WalletKeys): WalletAddresses {
  return {
    stellar: stellarAddress(ed25519.getPublicKey(keys.stellar)),
    solana: base58.encode(ed25519.getPublicKey(keys.solana)),
    evm: checksumAddress(ethAccount(secp256k1.getPublicKey(keys.evm, true))),
    tron: tronAddress(ethAccount(secp256k1.getPublicKey(keys.tron, true))),
  };
}

/* ---------------------------------------------------------------- signatures */

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);
const toBase64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/** EIP-191 personal_sign digest. */
function personalDigest(message: string): Uint8Array {
  const body = utf8(message);
  const prefix = utf8(`\x19Ethereum Signed Message:\n${body.length}`);
  const all = new Uint8Array(prefix.length + body.length);
  all.set(prefix);
  all.set(body, prefix.length);
  return keccak_256(all);
}

/** Signs a text message the way each network's wallets do: Ed25519 in base64, or EIP-191 in 0x hex. */
export function signMessage(family: WalletFamily, keys: WalletKeys, message: string): string {
  if (family === 'stellar' || family === 'solana') return toBase64(ed25519.sign(utf8(message), keys[family]));
  const recovered = secp256k1.sign(personalDigest(message), keys[family], { prehash: false, format: 'recovered' });
  const out = new Uint8Array(65);
  out.set(recovered.slice(1), 0);
  out[64] = 27 + recovered[0];
  return `0x${hex(out)}`;
}

/** Checks a signature made by `signMessage` against the address it claims. */
export function verifyMessage(family: WalletFamily, address: string, message: string, signature: string): boolean {
  try {
    if (family === 'stellar' || family === 'solana') {
      const publicKey = family === 'stellar' ? stellarPublicKey(address) : base58.decode(address);
      if (!publicKey || publicKey.length !== 32) return false;
      return ed25519.verify(fromBase64(signature), utf8(message), publicKey);
    }
    if (!/^0x[0-9a-f]{130}$/i.test(signature)) return false;
    const raw = Uint8Array.from(signature.slice(2).match(/../g)!, (b) => parseInt(b, 16));
    const v = raw[64] >= 27 ? raw[64] - 27 : raw[64];
    if (v !== 0 && v !== 1) return false;
    const recovered = new Uint8Array(65);
    recovered[0] = v;
    recovered.set(raw.slice(0, 64), 1);
    const publicKey = secp256k1.recoverPublicKey(recovered, personalDigest(message), { prehash: false });
    const account = ethAccount(publicKey);
    return family === 'evm' ? checksumAddress(account).toLowerCase() === address.toLowerCase() : tronAddress(account) === address;
  } catch {
    return false;
  }
}

/* ---------------------------------------------------------------- messages */

/** Cosmos Pay's sign-in message for a Stellar wallet, byte for byte (no chain line on Stellar). */
export function signInMessage(appId: string, email: string, address: string, signedAt: string): string {
  return ['Cosmos Pay Wallet sign-in', `app: ${appId}`, `email: ${email.trim().toLowerCase()}`, `account: ${address}`, `at: ${signedAt}`].join('\n');
}

/** Rampear's own proof that one account holds each of its addresses. */
export function linkMessage(subject: string, family: WalletFamily, address: string, signedAt: string): string {
  return ['Rampear wallet', `account: ${subject}`, `network: ${family}`, `address: ${address}`, `at: ${signedAt}`].join('\n');
}

/* ---------------------------------------------------------------- the sealed box */

const ARGON2 = { m: 65536, t: 3, p: 1 } as const;

type Sealed = { iv: string; data: string };

async function seal(plain: Uint8Array, rawKey: Uint8Array): Promise<Sealed> {
  const key = await crypto.subtle.importKey('raw', rawKey as Uint8Array<ArrayBuffer>, 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain as Uint8Array<ArrayBuffer>));
  return { iv: toBase64(iv), data: toBase64(data) };
}

async function open(sealed: Sealed, rawKey: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', rawKey as Uint8Array<ArrayBuffer>, 'AES-GCM', false, ['decrypt']);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(sealed.iv) }, key, fromBase64(sealed.data)));
}

const passwordKey = (password: string, salt: Uint8Array, cost: { m: number; t: number; p: number }): Promise<Uint8Array> =>
  argon2idAsync(utf8(password), salt, { ...cost, dkLen: 32 });

/** Seals the phrase under the password: the box Cosmos Pay keeps and cannot open. */
export async function sealPhrase(phrase: string, password: string): Promise<string> {
  const dataKey = crypto.getRandomValues(new Uint8Array(32));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const slot = { kind: 'password', kdf: 'argon2id', salt: toBase64(salt), ...ARGON2, ...(await seal(dataKey, await passwordKey(password, salt, ARGON2))) };
  const secret = utf8(JSON.stringify({ v: 1, phrase: normalizePhrase(phrase) }));
  return JSON.stringify({ v: 4, ...(await seal(secret, dataKey)), slots: [slot] });
}

export class WrongPassword extends Error {}

/** Opens a box with the password; throws WrongPassword when it does not open it. */
export async function openPhrase(box: string, password: string): Promise<string> {
  const parsed = JSON.parse(box) as Sealed & { slots: Array<Sealed & { kind: string; salt: string; m: number; t: number; p: number }> };
  const slot = parsed.slots.find((s) => s.kind === 'password');
  if (!slot) throw new WrongPassword('no password slot');
  let dataKey: Uint8Array;
  try {
    dataKey = await open(slot, await passwordKey(password, fromBase64(slot.salt), { m: slot.m, t: slot.t, p: slot.p }));
  } catch {
    throw new WrongPassword('wrong password');
  }
  const inner = JSON.parse(new TextDecoder().decode(await open(parsed, dataKey))) as { phrase?: string };
  if (!inner.phrase || !isValidPhrase(inner.phrase)) throw new Error('the box holds no recovery phrase');
  return inner.phrase;
}

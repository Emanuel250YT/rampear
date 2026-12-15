import { randomBytes } from 'node:crypto';
import { utils } from 'tronweb';
import { describe, expect, it } from 'vitest';
import { addressFromPrivateKey, addressToHex, encodeTransfer, hexToAddress, isTronAddress, signTxId } from '@/server/integrations/tron';

// TronWeb is a dev dependency only: the app signs with @noble, and these tests hold it to TronWeb's output.
describe('tron keys and signatures', () => {
  it('derives the same address as TronWeb', () => {
    for (let i = 0; i < 5; i++) {
      const key = randomBytes(32).toString('hex');
      expect(addressFromPrivateKey(key)).toBe(utils.crypto.pkToAddress(key));
    }
  });

  it('knows the address of private key 1', () => {
    // Ethereum's well-known address for key 1 (0x7E5F…Bdf) with Tron's 0x41 prefix.
    const key = '0'.repeat(63) + '1';
    expect(addressToHex(addressFromPrivateKey(key))).toBe('417e5f4552091a69125d5dfcb7b8c2659029395bdf');
  });

  it('signs a txID exactly like TronWeb', () => {
    for (let i = 0; i < 5; i++) {
      const key = randomBytes(32).toString('hex');
      const txId = randomBytes(32).toString('hex');
      const theirs = utils.crypto.ECKeySign(utils.code.hexStr2byteArray(txId), utils.code.hexStr2byteArray(key));
      // TronWeb prints the recovery byte in upper case; nodes read hex case-insensitively.
      expect(signTxId(txId, key)).toBe(theirs.toLowerCase());
    }
  });

  it('validates and converts addresses', () => {
    const usdt = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
    expect(isTronAddress(usdt)).toBe(true);
    expect(isTronAddress(usdt.replace(/t$/, 'u'))).toBe(false);
    expect(hexToAddress(addressToHex(usdt))).toBe(usdt);
  });

  it('ABI-encodes a USDT transfer', () => {
    const to = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
    const data = encodeTransfer(to, 1_500_000n);
    expect(data).toHaveLength(128);
    expect(data.slice(24, 64)).toBe(addressToHex(to).slice(2));
    expect(BigInt(`0x${data.slice(64)}`)).toBe(1_500_000n);
  });
});

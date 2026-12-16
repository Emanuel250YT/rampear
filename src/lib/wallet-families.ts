/*
 * The customer's wallet has one address per network family: Stellar, Solana, Tron, and one EVM
 * address that receives on every EVM network of the gateway. Kept apart from cosmos-wallet.ts so
 * pages that only need the mapping do not load the cryptography.
 */

export type WalletFamily = 'stellar' | 'solana' | 'evm' | 'tron';
export const WALLET_FAMILIES: readonly WalletFamily[] = ['stellar', 'solana', 'tron', 'evm'];

/** The gateway's EVM networks: one EVM address receives on all of them. */
export const EVM_CHAINS = new Set(['eth', 'base', 'arb', 'op', 'bsc', 'pol', 'avax', 'gnosis', 'bera', 'scroll', 'xlayer', 'abs', 'plasma', 'monad', 'hood', 'hypercore']);

/** Which of the wallet's addresses receives on a gateway network, or null when it has none there. */
export function familyOf(chain: string): WalletFamily | null {
  if (chain === 'stellar' || chain === 'tron') return chain;
  if (chain === 'solana' || chain === 'sol') return 'solana';
  return EVM_CHAINS.has(chain) ? 'evm' : null;
}

/*
 * The networks a customer can receive on or send from: every network the conversions reach (the
 * Cosmos Pay gateway's swap networks, `NETWORK_NAMES` in its developer platform, src/lib/chains.ts),
 * in that order, Stellar first. Logos in public/logos/networks (sources in its SOURCES.md).
 */
export interface Network {
  id: string;
  name: string;
  logo: string;
}

const svg = new Set(['stellar', 'sol']);
const entries: Array<[string, string]> = [
  ['stellar', 'Stellar'], ['sol', 'Solana'], ['monad', 'Monad'],
  ['eth', 'Ethereum'], ['base', 'Base'], ['arb', 'Arbitrum'], ['op', 'Optimism'], ['bsc', 'BNB Chain'], ['pol', 'Polygon'],
  ['avax', 'Avalanche'], ['gnosis', 'Gnosis'], ['bera', 'Berachain'], ['scroll', 'Scroll'], ['xlayer', 'X Layer'],
  ['abs', 'Abstract'], ['plasma', 'Plasma'], ['hood', 'Robinhood Chain'], ['hypercore', 'Hyperliquid'],
  ['btc', 'Bitcoin'], ['ltc', 'Litecoin'], ['doge', 'Dogecoin'], ['bch', 'Bitcoin Cash'], ['dash', 'Dash'], ['zec', 'Zcash'],
  ['xrp', 'XRP Ledger'], ['tron', 'Tron'], ['ton', 'TON'], ['near', 'NEAR'], ['sui', 'Sui'], ['aptos', 'Aptos'],
  ['movement', 'Movement'], ['starknet', 'Starknet'], ['cardano', 'Cardano'], ['aleo', 'Aleo'], ['fogo', 'Fogo'],
];

export const networks: readonly Network[] = entries.map(([id, name]) => ({
  id,
  name,
  logo: `/logos/networks/${id}.${svg.has(id) ? 'svg' : 'webp'}`,
}));

/** How many networks the copy counts ("35 redes"). */
export const networkCount = networks.length;

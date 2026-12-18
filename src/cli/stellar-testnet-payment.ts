import { WebClient, type WalletAdapter } from '@cosmosapp/pay_sdk/web';
import { Keypair, TransactionBuilder } from '@stellar/stellar-sdk';

/*
 * One payment on Stellar testnet, made with Cosmos Pay's SDK: its web client turns a SEP-7 "pay"
 * request into a Stellar transaction (through the Stellar SDK), has the wallet sign it and submits
 * it to Horizon. The wallet here is a testnet key held by this process: STELLAR_TESTNET_SECRET, or a
 * new key funded by friendbot. The payee is the address given as the first argument, or a new
 * friendbot account. Testnet only: nothing here can touch mainnet money.
 *
 *   npm run stellar:testnet [-- G…payee]
 */

const TESTNET_PASSPHRASE = 'Test SDF Network ; September 2015';
const HORIZON = 'https://horizon-testnet.stellar.org';
const FRIENDBOT = 'https://friendbot.stellar.org';
const AMOUNT = '10';
const MEMO = 'Rampear testnet';

async function exists(address: string): Promise<boolean> {
  const response = await fetch(`${HORIZON}/accounts/${address}`);
  if (response.status === 404) return false;
  if (!response.ok) throw new Error(`Horizon answered ${response.status} for ${address}`);
  return true;
}

/** Friendbot creates the account with testnet XLM; an account that already exists is left alone. */
async function ensureFunded(address: string): Promise<void> {
  if (await exists(address)) return;
  const response = await fetch(`${FRIENDBOT}?addr=${encodeURIComponent(address)}`);
  if (!response.ok) throw new Error(`Friendbot answered ${response.status} for ${address}`);
}

/** A wallet for Cosmos Pay's web client that signs with a key held by this process. */
function keySigner(keypair: Keypair): WalletAdapter {
  return {
    id: 'rampear-testnet-key',
    name: 'Rampear testnet key',
    isAvailable: async () => true,
    getPublicKey: async () => keypair.publicKey(),
    signTransaction: async (xdr, { networkPassphrase }) => {
      const transaction = TransactionBuilder.fromXdr(xdr, networkPassphrase);
      transaction.sign(keypair);
      return transaction.toXdr();
    },
  };
}

async function main(): Promise<void> {
  const secret = process.env.STELLAR_TESTNET_SECRET?.trim();
  const payer = secret ? Keypair.fromSecret(secret) : Keypair.random();
  const payee = process.argv[2]?.trim() || Keypair.random().publicKey();

  await ensureFunded(payer.publicKey());
  await ensureFunded(payee);

  const client = new WebClient({ wallets: [keySigner(payer)], network: 'testnet', horizonUrl: HORIZON });
  const result = await client.pay({
    operation: 'pay',
    destination: payee,
    amount: AMOUNT,
    memo: MEMO,
    memoType: 'MEMO_TEXT',
    networkPassphrase: TESTNET_PASSPHRASE,
  });

  console.info(`Paid ${AMOUNT} XLM on Stellar testnet`);
  console.info(`  from ${result.account}`);
  console.info(`  to   ${payee}`);
  console.info(`  https://stellar.expert/explorer/testnet/tx/${result.txHash}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

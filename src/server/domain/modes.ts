import { env } from '@/server/env';

/*
 * Whether an order's money really moves. Demo orders (the operator's demo data) are simulated in
 * every mode, so loading demo data can never send USDT or pesos, even after going live.
 */
export const liveCrypto = (order: { demo: boolean }): boolean => env.CRYPTO_SENDS === 'live' && !order.demo;
export const liveFiat = (order: { demo: boolean }): boolean => env.FIAT_PAYOUTS === 'live' && !order.demo;

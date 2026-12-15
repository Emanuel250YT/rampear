import { defaultAsset, findChoice, type AssetChoice } from '@/server/domain/assets';
import { UserError } from '@/server/domain/errors';
import { fiatForUsdt, fiatToBuyUsdt, fromDecimal, toDecimal, usdtForFiat, usdtToReceiveFiat, USDT_DECIMALS } from '@/server/domain/money';
import { arsPrices } from '@/server/domain/pricing';
import { findAsset, quoteSwap, TREASURY_ASSET, type SwapQuote } from '@/server/integrations/gateway';
import { treasuryAddress } from '@/server/integrations/tron';
import type { FiatCurrency } from '@/server/repos/orders';
import { getSettings } from '@/server/repos/settings';

/*
 * ARS prices come from the live market rate less the OTC desk's fees and the house margin (see
 * domain/pricing); BOB prices from the operator's settings (fiat centavos per USDT). Buys convert fiat to treasury
 * USDT, then, for any other asset, quote the gateway from USDT on Tron into it. Sells do the
 * reverse: the gateway quotes the user's asset into USDT on Tron, which is then priced in fiat.
 */

export interface Quote {
  side: 'buy' | 'sell';
  fiatCurrency: FiatCurrency;
  fiatAmount: number;
  price: number;
  /** The market rate the ARS price came from (centavos per USDT); null for manual BOB prices. */
  refRate: number | null;
  usdtAmount: number;
  asset: AssetChoice;
  /** In the user's asset: what a buyer receives, or what a seller sends. */
  assetAmount: string;
  /** Buy: the least the user receives after slippage. Sell: the least USDT the treasury gets. */
  minimum: string | null;
  etaSeconds: number | null;
  /** True when the gateway amount is an estimate from reference prices, not a firm quote. */
  estimated: boolean;
}

/*
 * The gateway quotes only with both addresses (recipient and refund). Until the user has typed
 * theirs, the forms show an estimate from the gateway's reference prices, less a 1% allowance for
 * its commission and slippage; the order is always created on a firm quote.
 */
async function estimate(from: { chain: string; ref: string }, to: { chain: string; ref: string }, amount: string): Promise<string> {
  const [a, b] = await Promise.all([findAsset(from.chain, from.ref), findAsset(to.chain, to.ref)]);
  if (!a?.priceUsd || !b?.priceUsd) throw new UserError('No pudimos cotizar esa moneda ahora. Probá con USDT en Tron.');
  const value = (Number(amount) * a.priceUsd * 0.99) / b.priceUsd;
  return value.toFixed(Math.min(b.decimals, 8));
}

async function firmQuote(req: Parameters<typeof quoteSwap>[0]): Promise<SwapQuote> {
  return quoteSwap(req).catch((error: unknown) => {
    const minimum = error instanceof Error ? /minimum swap amount is \$?([\d.,]+)/i.exec(error.message)?.[1] : undefined;
    if (minimum) throw new UserError(`Para otras monedas y redes el mínimo es de USD ${minimum}. Para montos menores usá USDT en Tron.`);
    throw new UserError('No pudimos cotizar esa moneda ahora. Revisá la dirección o probá con USDT en Tron.');
  });
}

export async function priceFor(side: 'buy' | 'sell', currency: FiatCurrency): Promise<{ price: number; refRate: number | null }> {
  const s = getSettings();
  if (currency === 'ARS') {
    const prices = await arsPrices(s);
    return { price: side === 'buy' ? prices.buy : prices.sell, refRate: prices.market.rate };
  }
  const price = side === 'buy' ? s.buyPriceBob : s.sellPriceBob;
  if (!price) throw new UserError('Todavía no hay precio cargado. Probá en unos minutos.');
  return { price, refRate: null };
}

async function resolveAsset(key: string): Promise<AssetChoice> {
  const asset = await findChoice(key);
  if (!asset) throw new UserError('Elegí una moneda y una red de la lista.');
  return asset;
}

export async function quoteBuy(input: { fiatCurrency: FiatCurrency; fiatAmount: number; assetKey: string; recipient?: string }): Promise<Quote> {
  const asset = await resolveAsset(input.assetKey);
  const { price, refRate } = await priceFor('buy', input.fiatCurrency);
  const usdtAmount = usdtForFiat(input.fiatAmount, price);
  const base = { side: 'buy' as const, fiatCurrency: input.fiatCurrency, fiatAmount: input.fiatAmount, price, refRate, usdtAmount, asset };
  if (asset.direct) return { ...base, assetAmount: toDecimal(usdtAmount, USDT_DECIMALS), minimum: null, etaSeconds: 60, estimated: false };
  const treasury = treasuryAddress();
  const usdt = toDecimal(usdtAmount, USDT_DECIMALS);
  if (!input.recipient || !treasury) {
    const amount = await estimate({ chain: TREASURY_ASSET.chain, ref: TREASURY_ASSET.ref }, asset, usdt);
    return { ...base, assetAmount: amount, minimum: null, etaSeconds: null, estimated: true };
  }
  const q = await firmQuote({
    originChain: TREASURY_ASSET.chain,
    originAsset: TREASURY_ASSET.ref,
    destinationChain: asset.chain,
    destinationAsset: asset.ref,
    amount: usdt,
    recipient: input.recipient,
    refundTo: treasury,
  });
  return { ...base, assetAmount: q.destination.amount, minimum: q.destination.minimum, etaSeconds: 60 + q.timeEstimateSeconds, estimated: false };
}

/*
 * The amount can also be fixed on the other side: a buyer who wants exactly N USDT, or a seller who
 * wants exactly N pesos. Only for USDT on Tron, where nothing but our price stands in between.
 */

/** Buy with the USDT fixed: what the buyer pays to receive exactly usdtAmount. */
export async function quoteBuyUsdt(input: { fiatCurrency: FiatCurrency; usdtAmount: number }): Promise<Quote> {
  const asset = defaultAsset();
  const { price, refRate } = await priceFor('buy', input.fiatCurrency);
  return {
    side: 'buy',
    fiatCurrency: input.fiatCurrency,
    fiatAmount: fiatToBuyUsdt(input.usdtAmount, price),
    price,
    refRate,
    usdtAmount: input.usdtAmount,
    asset,
    assetAmount: toDecimal(input.usdtAmount, USDT_DECIMALS),
    minimum: null,
    etaSeconds: 60,
    estimated: false,
  };
}

/** Sell with the fiat fixed: the USDT a seller sends to receive exactly fiatAmount. */
export async function quoteSellFiat(input: { fiatCurrency: FiatCurrency; fiatAmount: number }): Promise<Quote> {
  const asset = defaultAsset();
  const { price, refRate } = await priceFor('sell', input.fiatCurrency);
  const usdtAmount = usdtToReceiveFiat(input.fiatAmount, price);
  return {
    side: 'sell',
    fiatCurrency: input.fiatCurrency,
    fiatAmount: input.fiatAmount,
    price,
    refRate,
    usdtAmount,
    asset,
    assetAmount: toDecimal(usdtAmount, USDT_DECIMALS),
    minimum: null,
    etaSeconds: 120,
    estimated: false,
  };
}

export async function quoteSell(input: { fiatCurrency: FiatCurrency; assetAmount: string; assetKey: string; refundTo?: string }): Promise<Quote> {
  const asset = await resolveAsset(input.assetKey);
  const { price, refRate } = await priceFor('sell', input.fiatCurrency);
  if (asset.direct) {
    const usdtAmount = fromDecimal(input.assetAmount, USDT_DECIMALS);
    if (usdtAmount === null) throw new UserError('Revisá el monto.');
    return {
      side: 'sell',
      fiatCurrency: input.fiatCurrency,
      fiatAmount: fiatForUsdt(usdtAmount, price),
      price,
      refRate,
      usdtAmount,
      asset,
      assetAmount: toDecimal(usdtAmount, USDT_DECIMALS),
      minimum: null,
      etaSeconds: 120,
      estimated: false,
    };
  }
  const treasury = treasuryAddress();
  let usdtOut: string;
  let minimum: string | null = null;
  let etaSeconds: number | null = null;
  let estimated = false;
  if (!input.refundTo || !treasury) {
    usdtOut = await estimate(asset, { chain: TREASURY_ASSET.chain, ref: TREASURY_ASSET.ref }, input.assetAmount);
    estimated = true;
  } else {
    const q = await firmQuote({
      originChain: asset.chain,
      originAsset: asset.ref,
      destinationChain: TREASURY_ASSET.chain,
      destinationAsset: TREASURY_ASSET.ref,
      amount: input.assetAmount,
      recipient: treasury,
      refundTo: input.refundTo,
    });
    usdtOut = q.destination.amount;
    minimum = q.destination.minimum;
    etaSeconds = 120 + q.timeEstimateSeconds;
  }
  const usdtAmount = fromDecimal(usdtOut, USDT_DECIMALS) ?? 0;
  return {
    side: 'sell',
    fiatCurrency: input.fiatCurrency,
    fiatAmount: fiatForUsdt(usdtAmount, price),
    price,
    refRate,
    usdtAmount,
    asset,
    assetAmount: input.assetAmount,
    minimum,
    etaSeconds,
    estimated,
  };
}

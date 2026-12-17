import { env, required } from '@/server/env';

/*
 * The fiat rail's API client (FIAT_RAIL_API_URL): ARS accounts and transfers, alias lookup, and the
 * Bolivia rail (BOB charges by QR and bank payouts). Server-side only: the bearer key never leaves
 * this process.
 */

export class FiatRailError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null,
    readonly details: unknown,
  ) {
    super(message);
    this.name = 'FiatRailError';
  }
}

export interface FiatRailAccount {
  id: string;
  name: string;
  number: string | null;
  alias: string | null;
  cbu: string | null;
  cvu: string | null;
  currency: 'ARS' | 'BOB' | string;
  provider: string | null;
  status: string;
  balance: number;
  pendingFees: number;
  netBalance: number;
  platform: string | null;
  company: string | null;
}

export interface FiatRailBalance {
  id: string;
  balance: number;
  currency: string;
  provider: string | null;
  pendingFees: number;
  netBalance: number;
  status: string;
}

export interface TransferRequest {
  id: string;
  externalID: string | null;
  createdAt: string;
  status: string;
}

export interface TransferStatus {
  id: string;
  externalID: string | null;
  status: 'PENDING' | 'PROCESSING' | 'DONE' | 'ERROR' | 'CANCELLED' | string;
  errorMessage: string | null;
  errorCode: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AliasLookup {
  alias: string;
  cuit: string;
  cvu: string;
  nombre: string;
  tipoPersona: 'FISICA' | 'JURIDICA' | string;
}

export interface BoPayout {
  id: string;
  externalID: string | null;
  amount: number;
  currency: 'BOB';
  status: string;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BoCharge extends BoPayout {
  qrCode?: string;
  description?: string;
}

export function fiatRailConfigured(): boolean {
  return env.fiatRailConfigured;
}

async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  if (!env.FIAT_RAIL_API_KEY || !env.FIAT_RAIL_API_URL) {
    throw new FiatRailError(`${env.FIAT_RAIL_API_URL ? 'FIAT_RAIL_API_KEY' : 'FIAT_RAIL_API_URL'} is not set`, 0, 'NOT_CONFIGURED', null);
  }
  const response = await fetch(`${required(env.FIAT_RAIL_API_URL, 'FIAT_RAIL_API_URL').replace(/\/+$/, '')}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${env.FIAT_RAIL_API_KEY}`,
      accept: 'application/json',
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!response.ok) {
    const j = (json ?? {}) as { message?: string; error?: string; code?: string; details?: unknown };
    throw new FiatRailError(j.message ?? j.error ?? `Fiat rail ${method} ${path} failed with ${response.status}`, response.status, j.code ?? null, j.details ?? null);
  }
  return json as T;
}

/** Pesos (or bolivianos) as the API takes them: a number with at most two decimals. */
const major = (minor: number) => Math.round(minor) / 100;

export const fiatRail = {
  async accounts(): Promise<FiatRailAccount[]> {
    const res = await request<{ data: FiatRailAccount[] }>('GET', '/accounts');
    return res.data ?? [];
  },

  balance(accountId: string): Promise<FiatRailBalance> {
    return request('GET', `/account/${encodeURIComponent(accountId)}/balance`);
  },

  /** An ARS transfer to a CBU or CVU. `externalID` is our order id, so a retry can be traced. */
  createTransfer(input: { accountId: string; amountMinor: number; toCbu: string; toName: string; toCuit: string; concept: string; externalId: string }): Promise<TransferRequest> {
    return request('POST', '/transactions', {
      accountId: input.accountId,
      amount: major(input.amountMinor),
      toCBU: input.toCbu,
      toName: input.toName,
      toCUIT: input.toCuit,
      concept: input.concept,
      externalID: input.externalId,
    });
  },

  transferStatus(requestId: string): Promise<TransferStatus> {
    return request('GET', `/transaction/${encodeURIComponent(requestId)}/status`);
  },

  aliasLookup(alias: string): Promise<AliasLookup> {
    return request('POST', '/alias-lookup', { alias });
  },

  async boBanks(accountId: string): Promise<{ code: string; name: string }[]> {
    const res = await request<{ banks: { code: string; name: string }[] }>('GET', `/bo/banks?accountId=${encodeURIComponent(accountId)}`);
    return res.banks ?? [];
  },

  createBoPayout(input: {
    accountId: string;
    amountMinor: number;
    firstName: string;
    lastName: string;
    documentNumber: string;
    bankCode: string;
    destinationAccount: string;
    description: string;
    externalId: string;
  }): Promise<BoPayout> {
    return request('POST', '/bo/payouts', {
      accountId: input.accountId,
      amount: major(input.amountMinor),
      firstName: input.firstName,
      lastName: input.lastName,
      documentType: 'national_id',
      documentNumber: input.documentNumber,
      entityType: 'individual',
      bankCode: input.bankCode,
      destinationAccount: input.destinationAccount,
      description: input.description,
      externalID: input.externalId,
    });
  },

  boPayout(id: string): Promise<BoPayout> {
    return request('GET', `/bo/payouts/${encodeURIComponent(id)}`);
  },

  createBoCharge(input: { accountId: string; amountMinor: number; description: string; externalId: string }): Promise<BoCharge> {
    return request('POST', '/bo/charges', {
      accountId: input.accountId,
      amount: major(input.amountMinor),
      description: input.description,
      externalID: input.externalId,
    });
  },

  boCharge(id: string): Promise<BoCharge> {
    return request('GET', `/bo/charges/${encodeURIComponent(id)}`);
  },
};

/** Statuses that mean the money moved, or that it never will. */
export const FIAT_RAIL_DONE = new Set(['DONE', 'COMPLETED', 'PAID', 'SUCCESS']);
export const FIAT_RAIL_FAILED = new Set(['ERROR', 'CANCELLED', 'FAILED', 'REJECTED', 'EXPIRED']);

let depositAccountCache: { at: number; account: FiatRailAccount | null } | null = null;

/**
 * The ARS account buyers transfer to, read from the API (alias, CVU and holder are whatever the
 * account really shows) and cached for ten minutes.
 */
export async function depositAccount(): Promise<FiatRailAccount | null> {
  if (!env.FIAT_RAIL_API_KEY || !env.FIAT_RAIL_ARS_ACCOUNT_ID) return null;
  if (depositAccountCache && Date.now() - depositAccountCache.at < 10 * 60_000) return depositAccountCache.account;
  try {
    const accounts = await fiatRail.accounts();
    const account = accounts.find((a) => a.id === env.FIAT_RAIL_ARS_ACCOUNT_ID) ?? null;
    depositAccountCache = { at: Date.now(), account };
    return account;
  } catch {
    return depositAccountCache?.account ?? null;
  }
}

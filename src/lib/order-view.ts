import type { Order, OrderStatus } from '@/server/repos/orders';

/* How an order reads to the person who placed it: status words, badge tone and the step list. */

export type Tone = 'wait' | 'work' | 'ok' | 'bad' | 'muted';

const LABELS: Record<'buy' | 'sell', Partial<Record<OrderStatus, string>>> = {
  buy: {
    awaiting_payment: 'Esperando tu pago',
    paid: 'Pago recibido',
    sending: 'Enviando',
    swapping: 'Convirtiendo',
    completed: 'Completada',
    expired: 'Vencida',
    cancelled: 'Cancelada',
    review: 'En revisión',
  },
  sell: {
    awaiting_deposit: 'Esperando tu envío',
    received: 'Cripto recibida',
    paying: 'Transfiriendo',
    payout_pending: 'Transferencia en curso',
    completed: 'Completada',
    expired: 'Vencida',
    cancelled: 'Cancelada',
    review: 'En revisión',
  },
};

const TONES: Partial<Record<OrderStatus, Tone>> = {
  awaiting_payment: 'wait',
  awaiting_deposit: 'wait',
  paid: 'work',
  sending: 'work',
  swapping: 'work',
  received: 'work',
  paying: 'work',
  payout_pending: 'work',
  completed: 'ok',
  review: 'bad',
  expired: 'muted',
  cancelled: 'muted',
};

/** The operator sees the same words, minus the second person. */
const OPERATOR_LABELS: Partial<Record<OrderStatus, string>> = {
  awaiting_payment: 'Esperando pago',
  awaiting_deposit: 'Esperando envío',
};

export function statusLabel(order: Pick<Order, 'side' | 'status'>, audience: 'user' | 'operator' = 'user'): string {
  if (audience === 'operator' && OPERATOR_LABELS[order.status]) return OPERATOR_LABELS[order.status]!;
  return LABELS[order.side][order.status] ?? order.status;
}

const EVENT_LABELS: Record<string, string> = {
  created: 'Creada',
  paid: 'Pago recibido',
  third_party_payment: 'Pago desde una cuenta de otra persona',
  late_payment: 'Pago tarde',
  sending: 'Envío iniciado',
  sent: 'Envío transmitido',
  swapping: 'Conversión en curso',
  received: 'Cripto recibida',
  late_deposit: 'Depósito tarde',
  amount_mismatch: 'Monto distinto',
  paying: 'Transferencia iniciada',
  payout_requested: 'Transferencia pedida',
  payout_waiting_funds: 'Sin saldo para transferir',
  completed: 'Completada',
  expired: 'Vencida',
  cancelled: 'Cancelada',
  review: 'A revisión',
  retry: 'Reintento',
};

/** An order-history entry as the operator reads it. */
export function eventLabel(type: string): string {
  return EVENT_LABELS[type] ?? type;
}

const OUTCOME_LABELS: Record<string, string> = {
  matched: 'Asignado',
  duplicate: 'Repetido',
  third_party: 'De otra persona',
  late: 'Tarde',
  unmatched: 'Sin operación',
  ignored: 'Ignorado',
  rejected: 'Rechazado',
  outbound: 'Salida',
  error: 'Error',
  'kyc.approved': 'Identidad aprobada',
  'kyc.rejected': 'Identidad rechazada',
  'kyc.operator': 'Identidad para revisar',
  'kyc.waiting': 'Verificación abierta',
  'kyc.ignored': 'Sin cambios',
};

/** What happened to an incoming payment or webhook delivery. */
export function outcomeLabel(outcome: string | null): string {
  return outcome ? (OUTCOME_LABELS[outcome] ?? outcome) : '—';
}

export function statusTone(status: OrderStatus): Tone {
  return TONES[status] ?? 'muted';
}

export interface Step {
  title: string;
  state: 'done' | 'now' | 'todo' | 'bad';
}

/** The four steps of an order and where it stands. */
export function orderSteps(order: Order, amounts: { fiat: string; asset: string }): Step[] {
  const titles =
    order.side === 'buy'
      ? [`Pagás ${amounts.fiat}`, 'Recibimos tu pago', `Te enviamos ${amounts.asset}`, 'Listo en tu billetera']
      : [`Enviás ${amounts.asset}`, 'Recibimos tu cripto', `Te transferimos ${amounts.fiat}`, 'Listo en tu cuenta'];
  const stage: Partial<Record<OrderStatus, number>> =
    order.side === 'buy'
      ? { awaiting_payment: 0, paid: 1, sending: 2, swapping: 2, completed: 4 }
      : { awaiting_deposit: 0, received: 1, paying: 2, payout_pending: 2, completed: 4 };
  const at = stage[order.status];
  if (at === undefined) {
    // expired, cancelled or review: mark where it stopped.
    const reached = order.paidAt ? 1 : 0;
    return titles.map((title, i) => ({ title, state: i < reached ? 'done' : i === reached ? 'bad' : 'todo' }));
  }
  return titles.map((title, i) => ({ title, state: i < at ? 'done' : i === at ? 'now' : 'todo' }));
}

export function explorerLink(chain: string, txHash: string | null, tronExplorer: string): string | null {
  if (!txHash || txHash.startsWith('dry_')) return null;
  if (chain === 'tron') return `${tronExplorer}${txHash}`;
  const byChain: Record<string, string> = {
    eth: 'https://etherscan.io/tx/',
    base: 'https://basescan.org/tx/',
    arb: 'https://arbiscan.io/tx/',
    op: 'https://optimistic.etherscan.io/tx/',
    bsc: 'https://bscscan.com/tx/',
    pol: 'https://polygonscan.com/tx/',
    avax: 'https://snowtrace.io/tx/',
    solana: 'https://solscan.io/tx/',
    stellar: 'https://stellar.expert/explorer/public/tx/',
    ton: 'https://tonviewer.com/transaction/',
  };
  return byChain[chain] ? `${byChain[chain]}${txHash}` : null;
}

export function formatDate(ms: number): string {
  return new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(ms);
}

import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '@/server/env';
import { formatCrypto, formatFiat } from '@/server/domain/money';
import type { Order } from '@/server/repos/orders';
import { getUser } from '@/server/repos/users';

/*
 * Outgoing email. With SMTP_URL set it goes through that server; without it (development) each
 * message is printed to the console, verification codes included.
 */
let transporter: Transporter | null = null;

/*
 * Development mailbox: with no SMTP server and outside production, the last code and link sent to
 * each address are kept in memory so the auth pages can show them (nobody reads the console).
 */
export interface DevMail {
  code?: string;
  link?: string;
  at: number;
}
const devOutbox: Map<string, DevMail> = ((globalThis as { __rampearDevOutbox?: Map<string, DevMail> }).__rampearDevOutbox ??= new Map());

export function devMailboxEnabled(): boolean {
  return !env.SMTP_URL && !env.isProduction;
}

export function lastDevMail(to: string): DevMail | null {
  return devMailboxEnabled() ? (devOutbox.get(to.toLowerCase()) ?? null) : null;
}

function keepDevMail(to: string, mail: Omit<DevMail, 'at'>): void {
  if (devMailboxEnabled()) devOutbox.set(to.toLowerCase(), { ...mail, at: Date.now() });
}

export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  if (!env.SMTP_URL) {
    console.info(`[mail] to=${to} subject="${subject}"\n${text}\n`);
    return;
  }
  transporter ??= nodemailer.createTransport(env.SMTP_URL);
  await transporter.sendMail({ from: env.MAIL_FROM, to, subject, text });
}

/** Mail must never break the flow that triggered it. */
async function safeSend(to: string, subject: string, text: string): Promise<void> {
  try {
    await sendMail(to, subject, text);
  } catch (error) {
    console.error('[mail] send failed', error);
  }
}

export function sendVerificationCode(to: string, code: string): Promise<void> {
  keepDevMail(to, { code });
  return safeSend(to, `${code} es tu código de Rampear`, `Tu código para confirmar el email es ${code}.\n\nVence en 30 minutos. Si no creaste una cuenta en Rampear, ignorá este mensaje.`);
}

export function sendPasswordReset(to: string, link: string): Promise<void> {
  keepDevMail(to, { link });
  return safeSend(to, 'Cambiá tu contraseña de Rampear', `Para elegir una contraseña nueva entrá a:\n${link}\n\nEl link vence en una hora. Si no lo pediste, ignorá este mensaje: tu contraseña sigue igual.`);
}

export async function notifyOrder(order: Order, kind: 'completed' | 'review'): Promise<void> {
  const user = getUser(order.userId);
  if (!user) return;
  const link = `${env.APP_URL}/app/operaciones/${order.id}`;
  const what =
    order.side === 'buy'
      ? `tu compra de ${formatCrypto(order.assetAmount, order.assetSymbol)} por ${formatFiat(order.fiatAmount, order.fiatCurrency)}`
      : `tu venta de ${formatCrypto(order.assetAmount, order.assetSymbol)} por ${formatFiat(order.fiatAmount, order.fiatCurrency)}`;
  if (kind === 'completed') {
    const done = order.side === 'buy' ? 'Ya enviamos la cripto a tu billetera.' : 'Ya te transferimos los pesos.';
    await safeSend(user.email, `Operación ${order.id} completada`, `Hola ${user.name},\n\n${done} Detalle de ${what}:\n${link}`);
  } else {
    await safeSend(user.email, `Estamos revisando la operación ${order.id}`, `Hola ${user.name},\n\nAlgo no salió como esperábamos con ${what}. Lo estamos revisando y te escribimos pronto.\n${link}`);
  }
}

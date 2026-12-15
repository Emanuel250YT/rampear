import type { APIRoute } from 'astro';
import { allow } from '@/server/auth';
import { maskAccount } from '@/server/domain/argentina';
import { userMessage } from '@/server/domain/errors';
import { resolveArsPayout } from '@/server/domain/payouts';
import { json } from '@/server/http';
import { canOperate } from '@/server/repos/users';

export const prerender = false;

/**
 * Checks a payout account before the sell is created. Answers only whether the account is the
 * seller's own (holder and masked account), never a third party's details.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const user = locals.user;
  if (!user || !canOperate(user)) {
    return json({ error: user?.accountType === 'business' ? 'Verificá los datos de la empresa para operar.' : 'Verificá tu identidad para operar.' }, 401);
  }
  if (!allow(`alias:${user.id}`, 20, 10 * 60_000)) return json({ error: 'Probaste muchas cuentas. Esperá unos minutos.' }, 429);
  const body = (await request.json().catch(() => null)) as { value?: unknown } | null;
  const value = typeof body?.value === 'string' ? body.value : '';
  try {
    const payout = await resolveArsPayout(user, value);
    return json({ holder: payout.holder, account: payout.alias ?? maskAccount(payout.cbu) });
  } catch (error) {
    return json({ error: userMessage(error) }, 400);
  }
};

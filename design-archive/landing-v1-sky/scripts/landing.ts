/*
 * Landing: live prices (every [data-live] element, from /api/v1/prices, refreshed each minute) and
 * the calculator (/api/v1/quote). Both read the public API, so the page shows real numbers only;
 * when the API cannot answer, the fields say so instead of showing made-up figures. Words and the
 * number format come from the page's #landing-copy JSON (src/i18n/landing.ts), one per language.
 */

interface CalcCopy {
  buy: { fiat: [string, string]; usdt: [string, string] };
  sell: { usdt: [string, string]; fiat: [string, string] };
  defaultFiat: string;
  defaultUsd: string;
  quoting: string;
  writeAmount: string;
  perDollar: string;
  noPrice: string;
  badAmount: string;
  unavailable: string;
  /** BCP 47 tag for Intl, and the decimal mark people type in that language. */
  locale: string;
  decimal: '.' | ',';
}

const copy = JSON.parse(document.getElementById('landing-copy')?.textContent ?? '{}') as CalcCopy;
const ars = new Intl.NumberFormat(copy.locale, { style: 'currency', currency: 'ARS', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usdt = new Intl.NumberFormat(copy.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const time = new Intl.DateTimeFormat(copy.locale, { hour: '2-digit', minute: '2-digit' });

const setLive = (key: string, text: string) => {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-live="${key}"]`)) el.textContent = text;
};

async function loadPrices(): Promise<void> {
  try {
    const res = await fetch('/api/v1/prices', { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(String(res.status));
    const p = (await res.json()) as { buy: string; sell: string; updatedAt: string };
    setLive('buy', ars.format(Number(p.buy)));
    setLive('sell', ars.format(Number(p.sell)));
    setLive('time', time.format(new Date(p.updatedAt)));
  } catch {
    setLive('time', copy.noPrice);
  }
}

void loadPrices();
window.setInterval(() => void loadPrices(), 60_000);

/* ------------------------------------------------------------ calculator */

const calc = document.querySelector<HTMLFormElement>('[data-calc]');

if (calc) {
  const input = calc.querySelector<HTMLInputElement>('[data-calc-amount]')!;
  const label = calc.querySelector<HTMLElement>('[data-calc-label]')!;
  const unitText = calc.querySelector<HTMLElement>('[data-calc-unit]')!;
  const box = calc.querySelector<HTMLElement>('[data-calc-result]')!;
  const resultLabel = calc.querySelector<HTMLElement>('[data-calc-result-label]')!;
  const resultValue = calc.querySelector<HTMLElement>('[data-calc-result-value]')!;
  const resultMeta = calc.querySelector<HTMLElement>('[data-calc-result-meta]')!;
  let side: 'buy' | 'sell' = 'buy';
  let unit: 'fiat' | 'usdt' = 'fiat';
  let timer: number | undefined;
  let seq = 0;

  /** The amount as typed in this language ("100.000,50" in Spanish, "100,000.50" in English) to the API's dot decimal. */
  const toApiAmount = (text: string): string | null => {
    let t = text.trim().replace(/\s|\$|ARS|US/gi, '');
    if (!t) return null;
    const group = copy.decimal === ',' ? '.' : ',';
    if (t.includes(copy.decimal)) t = t.split(group).join('').replace(copy.decimal, '.');
    // Without the decimal mark, pesos are whole amounts ("100.000"). A dollar amount in Spanish or
    // Portuguese may still use a plain dot decimal ("12.5"), so only English strips its commas there.
    else if (unit === 'fiat' || group === ',') t = t.split(group).join('');
    return /^\d+(\.\d+)?$/.test(t) && Number(t) > 0 ? t : null;
  };

  // The API answers in Spanish: other languages show their own words for the two kinds of failure.
  const errorText = (status: number, message?: string): string => {
    if (copy.locale === 'es-AR' && message) return message;
    return status === 400 ? copy.badAmount : copy.unavailable;
  };

  const render = () => {
    const [typed, result] = side === 'buy' ? copy.buy[unit === 'fiat' ? 'fiat' : 'usdt'] : copy.sell[unit === 'usdt' ? 'usdt' : 'fiat'];
    label.textContent = typed;
    resultLabel.textContent = result;
    unitText.textContent = unit === 'fiat' ? 'ARS' : 'US$';
    for (const b of calc.querySelectorAll<HTMLButtonElement>('[data-side]')) b.setAttribute('aria-selected', String(b.dataset.side === side));
    for (const b of calc.querySelectorAll<HTMLButtonElement>('[data-unit]')) b.setAttribute('aria-pressed', String(b.dataset.unit === unit));
  };

  const quote = async () => {
    const amount = toApiAmount(input.value);
    const id = ++seq;
    if (!amount) {
      box.dataset.state = 'error';
      resultValue.textContent = copy.writeAmount;
      resultMeta.textContent = '';
      return;
    }
    box.dataset.state = 'loading';
    resultMeta.textContent = copy.quoting;
    try {
      const params = new URLSearchParams({ side, amount, amountIn: unit });
      const res = await fetch(`/api/v1/quote?${params}`, { headers: { accept: 'application/json' } });
      const data = (await res.json()) as { fiat?: { amount: string }; usdt?: string; price?: string; error?: { message: string } };
      if (id !== seq) return;
      if (!res.ok || !data.fiat || !data.usdt || !data.price) throw new Error(errorText(res.status, data.error?.message));
      // The result is the side the user did not type: pesos when they typed dollars, and the reverse.
      const showsPesos = unit === 'usdt';
      resultValue.textContent = showsPesos ? ars.format(Number(data.fiat.amount)) : `US$ ${usdt.format(Number(data.usdt))}`;
      resultMeta.textContent = `${ars.format(Number(data.price))} ${copy.perDollar}`;
      box.dataset.state = 'ok';
    } catch (error) {
      if (id !== seq) return;
      box.dataset.state = 'error';
      resultValue.textContent = error instanceof Error ? error.message : copy.unavailable;
      resultMeta.textContent = '';
    }
  };

  const requote = (delay: number) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void quote(), delay);
  };

  calc.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!target) return;
    if (target.dataset.side) {
      side = target.dataset.side as 'buy' | 'sell';
      unit = side === 'buy' ? 'fiat' : 'usdt';
      input.value = unit === 'fiat' ? copy.defaultFiat : copy.defaultUsd;
    } else if (target.dataset.unit) {
      if (target.dataset.unit === unit) return;
      unit = target.dataset.unit as 'fiat' | 'usdt';
      input.value = unit === 'fiat' ? copy.defaultFiat : copy.defaultUsd;
    } else return;
    render();
    requote(0);
  });
  input.addEventListener('input', () => requote(350));
  render();
  void quote();
}

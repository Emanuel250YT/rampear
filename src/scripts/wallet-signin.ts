import {
  addressesOf,
  deriveKeys,
  isValidPhrase,
  linkMessage,
  newPhrase,
  normalizePhrase,
  openPhrase,
  sealPhrase,
  signInMessage,
  signMessage,
  WALLET_FAMILIES,
  WrongPassword,
  type WalletFamily,
  type WalletKeys,
} from '@/lib/cosmos-wallet';

/*
 * The sign-in page with Cosmos Pay Auth (WalletSignIn.astro), as dev.cosmospay.lat/docs/auth/sign-in
 * describes it: the methods the app offers, a Google popup with PKCE or an emailed code, then the
 * customer's wallet: made here at their first sign-in (its phrase sealed under their password and
 * kept by Cosmos Pay, which cannot open it) or opened from that sealed copy. The wallet signs the
 * sign-in, Cosmos Pay answers an identity token, and Rampear's server starts its session after
 * checking the token and one signature per address.
 */

type Ready = {
  status: 'ready';
  identity: { email: string; name: string | null; avatar: string | null; method: string };
  account: 'new' | 'existing';
  backups: Array<{ chain: string; address: string; box: string; updatedAt: string }>;
  sessionToken: string;
  expiresInSeconds: number;
};
type ClaimAnswer =
  | Ready
  | { status: 'verify_email'; claimToken: string; expiresInSeconds: number; email: string }
  | { status: 'invalid'; attemptsLeft: number }
  | { status: 'pending' | 'expired' | 'locked' | 'redeemed' }
  | { status: 'failed'; error: string };
type Finished = { status: 'ready'; account: 'created' | 'linked'; userId: string; identityToken: string };

/** A message written for the customer. */
class UserFacing extends Error {}

class ApiError extends Error {
  constructor(message: string, readonly code: string | undefined, readonly status: number) {
    super(message);
  }
}

const root = document.querySelector<HTMLElement>('[data-cw]');
if (root) start(root);

function start(root: HTMLElement): void {
  const API = root.dataset.api!;
  const APP = root.dataset.app!;
  const KEY_ENV = root.dataset.keyEnv ?? 'prod';
  const NEXT = root.dataset.next ?? '/app';
  const $ = <T extends Element>(selector: string): T => root.querySelector<T>(selector)!;
  const errorBox = $<HTMLElement>('[data-cw-error]');

  // The server reads the shared public key for the page (its route does not answer CORS here).
  let publicKey: string | undefined = root.dataset.key || undefined;
  let ready: Ready | null = null;
  let claimToken = '';
  let email = '';

  /* ------------------------------------------------------------ plumbing */

  async function cosmos<T>(path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    publicKey ??= ((await (await fetch(`${API}/v1/public-key?env=${KEY_ENV}`)).json()) as { apiKey: string }).apiKey;
    const res = await fetch(`${API}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: `Bearer ${publicKey}`, 'X-Cosmos-App': APP, 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string; code?: string };
    if (!res.ok) throw new ApiError(data.message ?? `HTTP ${res.status}`, data.code, res.status);
    return data as T;
  }

  const heading = root.querySelector<HTMLElement>('h1');
  const firstHeading = heading?.textContent ?? '';
  const headings: Record<string, string> = { create: 'Creá tu cuenta', unlock: 'Abrí tu billetera', recover: 'Recuperá tu billetera', phrase: 'Tu billetera está lista' };

  function show(step: string): void {
    if (heading && step !== 'busy') heading.textContent = headings[step] ?? firstHeading;
    for (const el of root.querySelectorAll<HTMLElement>('[data-step]')) el.hidden = el.dataset.step !== step;
    root.querySelector<HTMLElement>(`[data-step="${step}"] input:not([type="radio"]):not([type="checkbox"]), [data-step="${step}"] textarea`)?.focus();
  }

  function setError(message: string | null): void {
    errorBox.hidden = !message;
    errorBox.textContent = message ?? '';
  }

  function busy(text: string): void {
    setError(null);
    $<HTMLElement>('[data-cw-busy]').textContent = text;
    show('busy');
  }

  /** Runs a step; on failure shows why and returns to the step that started it. */
  async function attempt(from: string, task: () => Promise<void>): Promise<void> {
    try {
      await task();
    } catch (error) {
      show(from);
      setError(explain(error));
    }
  }

  function explain(error: unknown): string {
    if (error instanceof WrongPassword) return 'Esa contraseña no abre tu billetera.';
    if (error instanceof ApiError) {
      const known: Record<string, string> = {
        wallet_login_code_cooldown: 'Ya te mandamos un código hace menos de un minuto. Esperá un poco y pedí otro.',
        wallet_session_invalid: 'Pasó demasiado tiempo. Volvé a ingresar.',
        wallet_signature_invalid: 'La hora de tu dispositivo no coincide. Revisala y probá de nuevo.',
        wallet_app_origin_not_allowed: 'Esta página no puede abrir el ingreso.',
      };
      if (error.code && known[error.code]) return known[error.code]!;
      if (error.status === 429) return 'Demasiados intentos. Esperá unos minutos.';
      console.error('[cosmos]', error.code, error.message);
      return 'Algo falló. Probá de nuevo.';
    }
    if (error instanceof UserFacing) return error.message;
    console.error(error);
    return 'Algo falló. Probá de nuevo.';
  }

  const passwordProblem = (password: string, confirm: string): string | null => {
    if (password.length < 10 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) return 'La contraseña necesita al menos 10 caracteres, con letras y números.';
    if (password !== confirm) return 'Las contraseñas no coinciden.';
    return null;
  };

  /* ------------------------------------------------------------ 1. the methods */

  const googleIcon = root.querySelector<HTMLTemplateElement>('template[data-cw-google]');

  async function loadMethods(): Promise<void> {
    try {
      const doors = await cosmos<{ sources: Array<{ id: string; name: string }>; email: boolean }>('/v1/wallet/auth/providers');
      const list = $<HTMLElement>('[data-cw-sources]');
      for (const source of doors.sources) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn--secondary btn--block cw-source';
        if (source.id === 'google' && googleIcon) button.append(googleIcon.content.cloneNode(true));
        button.append(`Continuar con ${source.name}`);
        button.addEventListener('click', () => void signInWith(source.id));
        list.append(button);
      }
      $<HTMLElement>('[data-cw-email-form]').hidden = !doors.email;
      $<HTMLElement>('[data-cw-or]').hidden = !doors.email || doors.sources.length === 0;
    } catch {
      setError('No pudimos conectar con el servicio de cuentas. Probá de nuevo en un rato.');
    } finally {
      $<HTMLElement>('[data-cw-loading]').hidden = true;
    }
  }

  /* ------------------------------------------------------------ 2a. a social account */

  const b64url = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  async function signInWith(source: string): Promise<void> {
    // Opened inside the click, before any await, or the browser blocks it.
    const popup = window.open('', 'cosmos-sign-in', 'width=480,height=720');
    await attempt('start', async () => {
      busy('Seguí en la ventana que se abrió…');
      const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
      const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
      const started = await cosmos<{ state: string; authorizationUrl: string }>('/v1/wallet/auth/oauth/authorize', {
        provider: 'authentik',
        source,
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
      });
      if (!popup) throw new UserFacing('Tu navegador bloqueó la ventana para ingresar. Permitila y probá de nuevo.');
      popup.location.href = started.authorizationUrl;
      let closedPolls = 0;
      for (;;) {
        await new Promise((r) => setTimeout(r, 2000));
        const poll = await cosmos<{ status: string; error?: string }>(`/v1/wallet/auth/oauth/session/${encodeURIComponent(started.state)}`);
        if (poll.status === 'pending') {
          // The person closed the window without finishing: stop after a grace poll.
          closedPolls = popup.closed ? closedPolls + 1 : 0;
          if (closedPolls >= 2) throw new UserFacing('Cerraste la ventana antes de terminar.');
          continue;
        }
        if (poll.status !== 'authorized') throw new UserFacing(failure(poll.error ?? poll.status));
        break;
      }
      await handle(await cosmos<ClaimAnswer>('/v1/wallet/auth/oauth/claim', { state: started.state, codeVerifier: verifier }));
    });
  }

  function failure(reason: string): string {
    if (reason === 'denied') return 'Cancelaste el ingreso.';
    if (reason === 'email_unverified') return 'Tu cuenta no tiene un email confirmado. Confirmalo o ingresá con un código por email.';
    if (reason === 'expired') return 'Pasaron más de 10 minutos. Empezá de nuevo.';
    return 'No pudimos completar el ingreso. Probá de nuevo.';
  }

  /* ------------------------------------------------------------ 2b. an emailed code */

  let cooldown = 0;
  function startCooldown(): void {
    const button = $<HTMLButtonElement>('[data-cw-resend]');
    let left = 60;
    window.clearInterval(cooldown);
    button.disabled = true;
    button.textContent = `Reenviar código (${left})`;
    cooldown = window.setInterval(() => {
      left -= 1;
      button.textContent = left > 0 ? `Reenviar código (${left})` : 'Reenviar código';
      if (left <= 0) {
        button.disabled = false;
        window.clearInterval(cooldown);
      }
    }, 1000);
  }

  async function sendCode(address: string): Promise<void> {
    const sent = await cosmos<{ claimToken: string }>('/v1/wallet/auth/email/start', { email: address });
    claimToken = sent.claimToken;
    email = address;
    showCode();
  }

  function showCode(): void {
    $<HTMLElement>('[data-cw-email-shown]').textContent = email;
    $<HTMLFormElement>('[data-step="code"]').reset();
    show('code');
    startCooldown();
  }

  $<HTMLFormElement>('[data-cw-email-form]').addEventListener('submit', (event) => {
    event.preventDefault();
    const address = new FormData(event.target as HTMLFormElement).get('email')!.toString().trim().toLowerCase();
    void attempt('start', async () => {
      busy('Enviando el código…');
      await sendCode(address);
    });
  });

  $<HTMLFormElement>('[data-step="code"]').addEventListener('submit', (event) => {
    event.preventDefault();
    const code = new FormData(event.target as HTMLFormElement).get('code')!.toString().trim();
    void attempt('code', async () => {
      busy('Confirmando…');
      await handle(await cosmos<ClaimAnswer>('/v1/wallet/auth/email/verify', { claimToken, code }));
    });
  });

  $<HTMLButtonElement>('[data-cw-resend]').addEventListener('click', () => void attempt('code', () => sendCode(email)));
  $<HTMLButtonElement>('[data-cw-restart]').addEventListener('click', () => {
    setError(null);
    show('start');
  });

  /* ------------------------------------------------------------ 3. the proven identity */

  async function handle(answer: ClaimAnswer): Promise<void> {
    switch (answer.status) {
      case 'ready': {
        ready = answer;
        setError(null);
        const box = answer.backups.find((b) => b.chain === 'stellar');
        if (box) {
          $<HTMLElement>('[data-cw-name]').textContent = answer.identity.name ?? answer.identity.email;
          show('unlock');
        } else show('create');
        return;
      }
      case 'verify_email':
        // The email already has an account: its inbox has to be proven too.
        claimToken = answer.claimToken;
        email = answer.email;
        showCode();
        setError(null);
        return;
      case 'invalid':
        show('code');
        throw new UserFacing(`Ese código no es. Te quedan ${answer.attemptsLeft} intentos.`);
      case 'locked':
        throw new UserFacing('Demasiados intentos con ese código. Pedí uno nuevo.');
      case 'expired':
        throw new UserFacing('El código venció. Pedí uno nuevo.');
      case 'redeemed':
        throw new UserFacing('Ese ingreso ya se usó. Empezá de nuevo.');
      case 'failed':
        throw new UserFacing(failure(answer.error));
      default:
        throw new UserFacing('Todavía no terminaste de ingresar. Probá de nuevo.');
    }
  }

  /* ------------------------------------------------------------ 4. the wallet */

  /** Cosmos Pay's finish: the Stellar key signs the sign-in, optionally with the sealed phrase. */
  async function finish(keys: WalletKeys, backup?: string): Promise<Finished> {
    if (!ready) throw new UserFacing('Pasó demasiado tiempo. Volvé a ingresar.');
    const address = addressesOf(keys).stellar;
    const signedAt = new Date().toISOString();
    const signature = signMessage('stellar', keys, signInMessage(APP, ready.identity.email, address, signedAt));
    return cosmos<Finished>('/v1/wallet/auth/finish', { address, signedAt, signature, ...(backup ? { backup } : {}) }, { 'X-Wallet-Session': ready.sessionToken });
  }

  /** Rampear's session: the token plus every address, each signed by its key. */
  async function openSession(done: Finished, keys: WalletKeys, extra: Record<string, unknown> = {}): Promise<string> {
    const addresses = addressesOf(keys);
    const signedAt = new Date().toISOString();
    const proofs = Object.fromEntries(
      WALLET_FAMILIES.map((family: WalletFamily) => [family, { address: addresses[family], signature: signMessage(family, keys, linkMessage(done.userId, family, addresses[family], signedAt)) }]),
    );
    const res = await fetch('/auth/cosmos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identityToken: done.identityToken, signedAt, proofs, next: NEXT, ...extra }),
    });
    const data = (await res.json().catch(() => ({}))) as { next?: string; error?: string; message?: string };
    if (!res.ok) {
      // A Cosmos account without its Rampear account yet: the terms are asked for here too.
      if (data.error === 'terms') for (const el of root.querySelectorAll<HTMLElement>('[data-cw-terms-late]')) el.hidden = false;
      throw new UserFacing(data.message ?? 'No pudimos abrir tu sesión. Probá de nuevo.');
    }
    return data.next ?? NEXT;
  }

  // First sign-in: make the wallet, seal it, show the words once.
  $<HTMLFormElement>('[data-step="create"]').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = new FormData(event.target as HTMLFormElement);
    const password = form.get('password')!.toString();
    const problem = passwordProblem(password, form.get('confirm')!.toString());
    if (problem) return setError(problem);
    void attempt('create', async () => {
      busy('Creando tu billetera en este dispositivo…');
      const phrase = newPhrase();
      const keys = deriveKeys(phrase);
      const box = await sealPhrase(phrase, password);
      const done = await finish(keys, box);
      const next = await openSession(done, keys, { terms: form.get('terms') === 'on', accountType: form.get('accountType') === 'business' ? 'business' : 'person' });
      showPhrase(phrase, next);
    });
  });

  function showPhrase(phrase: string, next: string): void {
    const list = $<HTMLOListElement>('[data-cw-words]');
    list.replaceChildren(...phrase.split(' ').map((word) => Object.assign(document.createElement('li'), { textContent: word })));
    const saved = $<HTMLInputElement>('[data-cw-saved]');
    const go = $<HTMLButtonElement>('[data-cw-continue]');
    saved.addEventListener('change', () => (go.disabled = !saved.checked));
    go.addEventListener('click', () => {
      list.replaceChildren();
      location.assign(next);
    });
    show('phrase');
  }

  // Returning: open the sealed copy with the password.
  $<HTMLFormElement>('[data-step="unlock"]').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = new FormData(event.target as HTMLFormElement);
    void attempt('unlock', async () => {
      const box = ready?.backups.find((b) => b.chain === 'stellar');
      if (!box) throw new UserFacing('Pasó demasiado tiempo. Volvé a ingresar.');
      busy('Abriendo tu billetera…');
      const keys = deriveKeys(await openPhrase(box.box, form.get('password')!.toString()));
      if (addressesOf(keys).stellar !== box.address) throw new UserFacing('Esa copia no corresponde a tu billetera.');
      const done = await finish(keys);
      location.assign(await openSession(done, keys, { terms: form.get('terms') === 'on' }));
    });
  });

  // Forgotten password: the words open the wallet, and a new password seals it again.
  $<HTMLFormElement>('[data-step="recover"]').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = new FormData(event.target as HTMLFormElement);
    const phrase = normalizePhrase(form.get('phrase')!.toString());
    const password = form.get('password')!.toString();
    if (!isValidPhrase(phrase)) return setError('Revisá las palabras: tienen que ser las 12, en orden.');
    const problem = passwordProblem(password, form.get('confirm')!.toString());
    if (problem) return setError(problem);
    void attempt('recover', async () => {
      busy('Recuperando tu billetera…');
      const keys = deriveKeys(phrase);
      const known = ready?.backups.filter((b) => b.chain === 'stellar').map((b) => b.address) ?? [];
      if (known.length && !known.includes(addressesOf(keys).stellar)) throw new UserFacing('Esas palabras son de otra billetera.');
      const done = await finish(keys, await sealPhrase(phrase, password));
      location.assign(await openSession(done, keys, { terms: form.get('terms') === 'on' }));
    });
  });

  for (const link of root.querySelectorAll<HTMLButtonElement>('[data-cw-goto]')) {
    link.addEventListener('click', () => {
      setError(null);
      show(link.dataset.cwGoto!);
    });
  }

  void loadMethods();
}

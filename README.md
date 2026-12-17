# Rampear

On-ramp and off-ramp for Argentina, never a wallet: transfer pesos and receive crypto in your own
destination account (USDT on Tron directly, any other coin and network through the Cosmos Pay gateway),
or send crypto and get pesos paid to your own CBU, CVU or alias. Nothing is held in a balance. Bolivia
(BOB QR charges and bank payouts) is coded and stays off until a BOB account exists.

Astro 7 in server mode with the Node adapter. The landing (`/`) is prerendered; the app, the operator
panel and the API render on the server. A separate worker process moves the money.

## Commands

```sh
npm install
cp .env.example .env   # then fill it in (see below)
npm run dev            # web (astro dev, hot reload) + worker (tsx watch), port 4330
npm run check          # astro check (TypeScript + Astro diagnostics)
npm test               # vitest: money, identifiers, webhooks, Tron signing, orders, API, identity checks
npm run build          # build into dist/
npm start              # web server from dist/ (production)
npm run worker         # worker (production)
```

Node 22.5+ is required (`node:sqlite`); developed on Node 26.

## How it works

### Accounts

**Cosmos accounts.** With `COSMOS_AUTH_ISSUER`, `COSMOS_AUTH_CLIENT_ID` and
`COSMOS_AUTH_CLIENT_SECRET` set, people sign up and sign in with a Cosmos account on
auth.cosmospay.lat (Authentik). Rampear's own email-and-password pages then redirect there; their
code stays for setups without it.
- Flow: `/auth/login` → Authentik → `/auth/callback`. It is OpenID Connect authorization code with
  PKCE, state bound to the browser by a cookie, and a nonce. The ID token is checked with
  node:crypto (RS256, issuer, audience, time, nonce).
- `/registro` opens the Authentik sign-up flow (`COSMOS_AUTH_SIGNUP_FLOW`) when set.
  `?tipo=empresa` is carried through, so the new account is a business.
- Identity is the token's `sub` (`users.auth_sub`), never the email. A Rampear password account with
  the same email is linked once, and only when Authentik marks that email verified. An unverified
  email is confirmed by Rampear's own code, as before.
- Admin by `ADMIN_EMAILS` needs a confirmed email.
- Signing out ends the Rampear session only, and goes to the landing.
- Same design as the Cosmos Explorer's sign-in.

Two account types, chosen at sign-up (`/registro?tipo=empresa` preselects business) and switchable
until the data is under review:

- **Person**: name, DNI, CUIT/CUIL (must embed the DNI), birth date.
- **Business**: legal name and company CUIT (prefix 30, 33 or 34), plus the representative's name,
  DNI and role. The company is the account holder (`kyc_full_name`, `kyc_tax_id`), so payment
  matching and payouts work exactly as for a person, against the company's CUIT. Businesses have
  their own per-order and daily limits.

Identity is checked by **KYC** when `KYC_API_KEY` and `KYC_WORKFLOW_ID` are set (see Identity
checks below); without them operators review every identity by hand.

Nobody is given a wallet: the customer only types the destination (`Cuenta de destino`), which is
their own wallet address on a buy or their own CBU/CVU/alias on a sale. There are no per-user or
intermediate wallets; USDT on Tron goes straight from the treasury to the customer, and only other
networks pass through the gateway's one-off swap deposit.

### Pricing

ARS prices are not set by hand. The reference is the live USDT/ARS market (`MARKET_RATE_URL`: the
median mid price of fresh quotes from Argentine exchanges, outliers over 5% dropped, cached for a
minute and never used once older than five). Every cost is a share of the operation's total and is
deducted from it:

| | Buy (total = pesos paid) | Sell (total = market value of the USDT) |
|---|---|---|
| OTC desk (the gateway) | 3% in | 0.5% out |
| OTC desk, weekly | 0.5% | 0.5% |
| House margin (3.5% by default, minimum 2%) | 3.5% | 3.5% |
| Price | rate / (1 − 7%) | rate × (1 − 4.5%) |

The OTC desk that supplies the crypto is the gateway, so its fees are the 3% / 0.5% / 0.5% above and
nothing more. All four are editable in Ajustes (the margin cannot go below 2%). Each order stores the
market rate it was priced at and the split in ARS centavos (`fee_gateway`, `fee_weekly`, `margin`,
`margin_usdt`; `fee_otc` is an unused column from an earlier fee scheme); prices round against the
customer, so the rounding lands in the margin.

### Earnings

The margin of every completed ARS order is paid to the owner from **Ganancias**, in USDT (treasury
to the owner's Tron address) or in pesos (PSP transfer to the owner's CBU/CVU), both set in
Ajustes. A settlement first claims the unsettled orders (`orders.settlement_id`) and only then moves
money, so a margin is never paid twice; a payout that certainly failed releases its orders, an
unclear one stays in review.

### Buy (ARS → USDT)

1. The user creates an order. The price is fixed for `buyExpiryMinutes` and the amount gets unique
   centavos (1–99) so the incoming transfer can be matched to the order.
2. The order page shows the PSP deposit account (alias, CVU, holder) read from the API.
3. PSP calls `POST /api/webhooks/fiat` for every movement. An INBOUND movement with the exact
   amount, from the buyer's own CUIT, marks the order `paid`. Another CUIT, a late payment or an
   unknown amount goes to review or to the unassigned payments list in the operator panel.
4. The worker claims `paid` orders, signs a USDT transfer from the treasury and broadcasts it, then
   waits for it to confirm. For another network it creates a gateway swap from the treasury's USDT
   and follows it until the destination transaction exists.

### Sell (USDT → ARS)

1. The user picks the asset and the payout account. The payout must be their own: an alias is
   looked up and its CUIT must equal the KYC CUIT; a typed CBU/CVU is checksum-validated and paid
   with the user's CUIT.
2. Direct USDT on Tron: the order gets a unique micro-amount suffix and the treasury address. The
   worker scans incoming TRC-20 transfers to the treasury and matches the exact amount; the user can
   also submit the TXID, which is checked on-chain. Other assets: the gateway gives a one-off deposit
   address and the payout is priced on what the swap delivers.
3. The worker sends the pesos with PSP (`POST /transactions`) and follows the transfer until it is
   done. Insufficient balance retries later; any unclear answer goes to review, never back into the
   queue, so nothing is paid twice.

**Authorized wallets** (`/app/billeteras`): each account keeps the destination addresses it may
receive to. A new address typed in the web form is authorized when the order is created; API orders
only go to addresses already authorized, and wallets are added or removed only in the app, so a
leaked API key cannot redirect crypto. All pesos go to the single PSP collection account.

**Exact amount on the other side**: with USDT on Tron a buy can fix the USDT received
(`amountIn=usdt`; pesos = ceil(usdt × price) plus unique centavos) and a sell can fix the pesos
received (`amountIn=fiat`; USDT = the amount needed plus a unique micro-USDT suffix). The unique
suffix is how the payment is matched; the extra (at most about $1.99 or 0.01 USDT) goes to the margin.

Order state changes are guarded updates (`WHERE status IN (...)`): one actor wins, the others do
nothing. Money is stored as integers: centavos, micro-USDT (6 decimals) and centavos per USDT.

### Identity checks (KYC)

1. The user enters their data in `/app/identidad` (name, DNI and CUIT/CUIL, which no document
   carries; a business enters the company and its representative).
2. Rampear opens a KYC session (`POST /v3/session/`, `vendor_data` = our user id, no personal
   data sent) and redirects to KYC's hosted page: document scan plus selfie.
3. The result is always read back from `GET /v3/session/{id}/decision/`. Three things trigger that
   read: the return redirect (`?verificationSessionId=`), the webhook (`/api/webhooks/kyc`,
   HMAC-checked with `KYC_WEBHOOK_SECRET`; only the envelope is logged), and the worker job
   `identity-checks`, which polls open sessions for a week (the only path in local development).
4. Outcomes:
   - Approved, person, document matching the DNI, at least one given name and surname, the birth
     date and an Argentine document: approved automatically.
   - Approved but not matching, or a business: waits for an operator, with what the document says
     shown in Usuarios.
   - Declined: rejected with a note; the user corrects the data and verifies again.
   - In review at KYC: waits.
   - Expired or abandoned: the user gets a new session.
5. Only the user's current session counts, and an operator's decision is never overturned.

### Public API and docs

`/api/v1` (documented at `/desarrolladores`):

- Open endpoints (`/prices`, `/assets`, `/quote`, CORS `*`, 120 calls/min per IP).
- Endpoints that need a key (`/wallets` and `/orders`: list, create, get, cancel, deposit claim).
  Keys are created in `/app/api`; only their SHA-256 is stored, at most 5 active per account.
- Limits with a key: 300 calls/min per key, 120 orders/hour per account.
- Orders carry `channel` (`web` or `api`) and the caller's `reference` (`client_ref`), which makes
  creation idempotent.

The landing and `/desarrolladores` are prerendered, so the API URL they print comes from `APP_URL`
at build time: build with the production `APP_URL` set.

### Demo data

Nothing is seeded. **Datos demo** at the bottom of `/admin` loads five demo customers with orders
and payments, and clears them again; it is refused in live mode. Demo rows carry `demo = 1`: real
transfers and deposits never match them, and they are left out of earnings and settlements.

### Modes

`FIAT_PAYOUTS` and `CRYPTO_SENDS` are each `dry-run` or `live`. In dry-run nothing leaves the app:
sends and payouts get fake ids and complete after a few seconds, and the operator panel can simulate
an incoming transfer or deposit. Reads (balances, alias lookup, the deposit account) still use the
real APIs.

## Structure

- `src/server/env.ts`: environment, validated with zod; `liveModeProblems()` lists what live mode
  still needs.
- `src/server/db/`: SQLite (`node:sqlite`), migrations, transaction helper.
- `src/server/domain/`: money, Argentine identifiers (CUIT, CBU/CVU, alias), pricing, quotes, orders
  and matching, payouts, settlements, operator actions.
- `src/server/repos/`: users, orders, payments, settings, settlements.
- `src/server/integrations/`: PSP client and webhook parser, Tron (signing with `@noble/curves`,
  the Tron node API HTTP), Cosmos Pay gateway, USDT/ARS market rate, KYC (sessions, decisions, webhook
  signatures).
- `src/server/jobs/` and `src/worker/main.ts`: the worker loop, with a DB lease so only one worker
  moves money.
- `src/pages/`: landing, auth (`/auth/*` with Cosmos accounts; `/registro`, `/ingresar`, `/recuperar` without), app (`/app/*`), operator panel
  (`/admin/*`), API (`/api/*`).
- `tests/`: vitest. Tron addresses and signatures are cross-checked against TronWeb (dev dependency
  only; the app does not ship it).

Imports use the `@/` alias (`tsconfig.json` and `vitest.config.ts`).

## Operator panel

Users listed in `ADMIN_EMAILS` get the admin role when they sign up or sign in with that email
confirmed, and see `/admin`:

- **Resumen**: modes, treasury USDT/TRX, PSP balance, worker heartbeat, pending work.
- **Usuarios**: approve or reject people and businesses, with KYC's result (status, whether the
  document matches and what it says) and a button to ask KYC again; filter by type.
- **Operaciones**: every order, with actions: mark paid, retry, complete manually, cancel, simulate
  (dry-run only).
- **Pagos**: incoming transfers that matched no order: assign to an order or ignore.
- **Ganancias**: unsettled margin, today's split (OTC desk fees, margin) and settlements in USDT or
  pesos.
- **Ajustes**: live prices with a worked example, fees and margin, where earnings are paid, limits
  (people and businesses), expiry, pause. Bolivia keeps manual prices.
- **Webhooks**: every PSP delivery, stored raw, and KYC deliveries (envelope only).

## Deploy

Production runs at `https://rampear.dev.ar` on the shared VPS, in `/home/ubuntu/rampear`, as two pm2
processes from `ecosystem.config.json`: `rampear-web` (the Astro server on 127.0.0.1:4330) and
`rampear-worker`.

- **Domain:** `rampear.dev.ar` is a free dev.ar name (DNS at home.dev.ar). dev.ar is not a public
  suffix, so it cannot be a Cloudflare zone of its own. Instead it is a Cloudflare for SaaS custom
  hostname of the `example.com` zone:
  - home.dev.ar "DNS directo": CNAME → `saas-origin.example.com`;
  - `saas-origin.example.com` is a proxied A record to the VPS and the zone's fallback origin.
  - The VPS firewall only lets Cloudflare in, so traffic arrives like every other site there.
- **nginx:** `/etc/nginx/sites-available/rampear.conf`, with a Let's Encrypt certificate for
  `rampear.dev.ar` (webroot `/var/www/letsencrypt`). The zone uses Full (strict) TLS.
- **Mail:** the VPS mail relay (127.0.0.1:587) with the login `rampear@mailing.cosmospay.lat`. The
  relay only accepts senders on that domain, which it signs with DKIM, so
  `MAIL_FROM=Rampear <rampear@mailing.cosmospay.lat>`.
- **Build here, never on the VPS.** Its CPU lacks AVX2, which the Astro compiler needs. Build with
  the public URL so the prerendered landing carries it, then copy `dist/` (and `src/` for the
  worker):

  ```bash
  APP_URL=https://rampear.dev.ar npm run build
  tar --force-local -czf rampear.tgz dist src package.json package-lock.json tsconfig.json ecosystem.config.json
  # on the VPS, in /home/ubuntu/rampear: unpack, npm ci, then (as root)
  pm2 reload rampear-web && pm2 restart rampear-worker
  ```

- The server's `.env` (mode 600) holds the secrets and `NODE_ENV=production`; `data/` holds the
  SQLite database.

## Going live

1. Run it on the VPS behind nginx with HTTPS (`APP_URL=https://…`): webhooks cannot reach a local
   machine. Run `npm start` and `npm run worker` as two processes (pm2 or systemd); see "Deploy".
2. In the payments provider → Billetera → Configuración, set the webhook URL to `APP_URL/api/webhooks/fiat` and
   a signing secret; put the same secret in `FIAT_RAIL_WEBHOOK_SECRET` (required in production).
3. Create a fresh treasury key for mainnet, set `TRON_NETWORK=mainnet` and
   `TRON_TREASURY_PRIVATE_KEY`, add a `TRON_API_KEY`, and fund the treasury with USDT and TRX
   (at least 30 TRX for energy).
4. Swaps to other networks: create Rampear's organization in the Cosmos developer platform. Then
   have staff set its owner's plan to Enterprise (swap commission 0.07% instead of the public key's
   0.65%), create a mainnet API key there and put it in `COSMOS_PAY_API_KEY`.
5. Set `SMTP_URL` so verification emails are sent.
6. Cosmos accounts: on auth.cosmospay.lat create an OAuth2/OpenID provider and application
   "Rampear" with:
   - a confidential client;
   - the redirect URI `APP_URL/auth/callback`, matched strictly;
   - subject mode "user's UUID";
   - the scopes openid, profile and email, using the email mapping that reports the real
     `email_verified` (as the Explorer's provider does);
   - implicit consent and an RS256 signing key.
   
   Put its issuer (`https://auth.cosmospay.lat/application/o/<slug>/`), client id and secret in
   `COSMOS_AUTH_*`, and the sign-up flow slug in `COSMOS_AUTH_SIGNUP_FLOW`.
7. KYC (the identity provider's dashboard):
   - Create a "identity verification" workflow and an API key; put them in `KYC_WORKFLOW_ID` and
     `KYC_API_KEY`. Test mode keys start with `test_`.
   - Add a webhook destination `APP_URL/api/webhooks/kyc` and copy its secret into
     `KYC_WEBHOOK_SECRET`.
   - Allow `APP_URL`'s domain as a callback domain.
   - Behind Cloudflare, allow KYC's webhook IP `<provider webhook IP>`.
8. Check the fees in Ajustes and load where your earnings go (Tron address, CBU/CVU, holder, CUIT),
   then switch `CRYPTO_SENDS=live` and `FIAT_PAYOUTS=live` and restart both processes. The panel
   shows what is still missing.

Never put `FIAT_RAIL_API_KEY`, `KYC_API_KEY`, `COSMOS_AUTH_CLIENT_SECRET`, `COSMOS_PAY_API_KEY` or the treasury key anywhere but the server's `.env`.

## Known gaps

- The PSP webhook payload shape is undocumented: the parser accepts the common field names and
  every delivery is stored raw for checking against the first real ones.
- CVUs are sent in the `toCBU` field of `POST /transactions`.
- No Terms or Privacy pages yet; `contactUrl` in `src/config/site.ts` is a placeholder.
- The gateway's weekly 0.5% is deducted on every operation, which covers it as long as money turns
  over within the week; it is not charged against balances held longer.
- Earnings are settled by hand each day; there is no automatic end-of-day settlement yet.
- A business account is one login: there are no team members per company yet.
- KYC checks a business's representative only; the company itself (CUIT, statute, powers) is still
  reviewed by an operator. KYC's KYB was not wired in.
- KYC's Argentine DNI fields were not checked against a real decision yet: the DNI is matched
  against `document_number` or a CUIL in `personal_number`. Check the first real verifications in
  Usuarios.

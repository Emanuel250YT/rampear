# Rampear

On-ramp and off-ramp for Argentina, never a wallet: transfer pesos and receive crypto in your own
destination account (USDT on Tron directly, any other coin and network through the Cosmos Pay gateway),
or send crypto and get pesos paid to your own CBU, CVU or alias. Nothing is held in a balance. Bolivia
(BOB QR charges and bank payouts) is coded and stays off until a BOB account exists.

Astro 7 in server mode with the Node adapter, all TypeScript. The landing (`/`) is prerendered; the
app, the operator panel and the API render on the server. A separate worker process moves the money.

- **No custody, no balances.** Every order pays out to the customer's own wallet or bank account.
- **Sign-in with Cosmos Pay Auth.** Google or an emailed code, and a wallet the customer creates on
  their own device: only they hold its key.
- **Exact matching.** Unique centavos (or micro-USDT) identify each payment; a transfer from another
  person's CUIT never settles an order.
- **Every network.** USDT on Tron is sent directly; any other coin and network goes through the
  Cosmos Pay gateway.
- **Public API** with keys per account, idempotent orders and per-key limits.
- **Operator panel** for identities, orders, unmatched payments, earnings and settings.
- **Providers behind the environment.** The fiat rail, the identity provider, the market rate and the
  Tron node are configured only in `.env` (see Configuration); the code names none of them.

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

## Configuration

Everything is read from `.env` (template: `.env.example`) and validated with zod in
`src/server/env.ts`. No provider URL, header or default lives in the code: a provider that is not
configured switches its feature off, and the operator overview lists what is missing.

| Provider | Settings | Without it |
|---|---|---|
| Market rate (USDT/ARS quotes) | `MARKET_RATE_URL` | No price can be quoted |
| Fiat rail (peso account, transfers, alias lookup, deposit webhooks) | `FIAT_RAIL_API_URL`, `FIAT_RAIL_API_KEY`, `FIAT_RAIL_ARS_ACCOUNT_ID`, `FIAT_RAIL_WEBHOOK_SECRET`, `FIAT_RAIL_SIGNATURE_HEADERS`, `FIAT_RAIL_NAME` | No deposit account, alias lookup or payout |
| Identity provider (document and selfie) | `KYC_API_URL`, `KYC_API_KEY`, `KYC_API_KEY_HEADER`, `KYC_WORKFLOW_ID`, `KYC_WEBHOOK_SECRET`, `KYC_SIGNATURE_HEADER`, `KYC_TIMESTAMP_HEADER`, `KYC_PROVIDER_NAME` | Operators review identities by hand |
| Tron full node | `TRON_API_URL`, `TRON_API_KEY`, `TRON_API_KEY_HEADER` | USDT on Tron cannot be read or sent |
| Cosmos Pay gateway (swaps) | `COSMOS_GATEWAY_URL`, `COSMOS_PAY_API_KEY` | Only USDT on Tron is offered |
| Cosmos Pay Auth (accounts) | `COSMOS_WALLET_APP_ID`, `COSMOS_WALLET_API_URL` | Rampear's own email-and-password accounts |

`FIAT_RAIL_NAME` and `KYC_PROVIDER_NAME` are only what the operator panel calls them.

## How it works

### Accounts

**Cosmos Pay Auth.** With `COSMOS_WALLET_APP_ID` set, people sign in with Google or an emailed code
and open (or create, on their first visit) a wallet on their own device, sealed with a password only
they know. The server checks the provider's signed token and one signature per wallet address, and
keeps the addresses as the account's destinations.

**Cosmos accounts (OpenID Connect).** Without an app id, and with `COSMOS_AUTH_ISSUER`,
`COSMOS_AUTH_CLIENT_ID` and `COSMOS_AUTH_CLIENT_SECRET` set, people sign up and sign in with a
Cosmos account. Rampear's own email-and-password pages then redirect there; their code stays for
setups without either.
- Flow: `/auth/login` → the provider → `/auth/callback`. It is OpenID Connect authorization code with
  PKCE, state bound to the browser by a cookie, and a nonce. The ID token is checked with
  node:crypto (RS256, issuer, audience, time, nonce).
- `/registro` opens the provider's sign-up flow (`COSMOS_AUTH_SIGNUP_FLOW`) when set.
  `?tipo=empresa` is carried through, so the new account is a business.
- Identity is the token's `sub` (`users.auth_sub`), never the email. A Rampear password account with
  the same email is linked once, and only when the provider marks that email verified. An unverified
  email is confirmed by Rampear's own code, as before.
- Admin by `ADMIN_EMAILS` needs a confirmed email.
- Signing out ends the Rampear session only, and goes to the landing.

Two account types, chosen at sign-up (`/registro?tipo=empresa` preselects business) and switchable
until the data is under review:

- **Person**: name, DNI, CUIT/CUIL (must embed the DNI), birth date.
- **Business**: legal name and company CUIT (prefix 30, 33 or 34), plus the representative's name,
  DNI and role. The company is the account holder (`kyc_full_name`, `kyc_tax_id`), so payment
  matching and payouts work exactly as for a person, against the company's CUIT. Businesses have
  their own per-order and daily limits.

Identity is checked by the **identity provider** when its settings are complete (see Identity checks
below); without them operators review every identity by hand.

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
to the owner's Tron address) or in pesos (a fiat rail transfer to the owner's CBU/CVU), both set in
Ajustes. A settlement first claims the unsettled orders (`orders.settlement_id`) and only then moves
money, so a margin is never paid twice; a payout that certainly failed releases its orders, an
unclear one stays in review.

### Buy (ARS → USDT)

1. The user creates an order. The price is fixed for `buyExpiryMinutes` and the amount gets unique
   centavos (1–99) so the incoming transfer can be matched to the order.
2. The order page shows the fiat rail's deposit account (alias, CVU, holder) read from its API.
3. The fiat rail calls `POST /api/webhooks/fiat` for every movement. An INBOUND movement with the exact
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
3. The worker sends the pesos through the fiat rail and follows the transfer until it is
   done. Insufficient balance retries later; any unclear answer goes to review, never back into the
   queue, so nothing is paid twice.

**Authorized wallets** (`/app/billeteras`): each account keeps the destination addresses it may
receive to. A new address typed in the web form is authorized when the order is created; API orders
only go to addresses already authorized, and wallets are added or removed only in the app, so a
leaked API key cannot redirect crypto. All pesos go to the single collection account.

**Exact amount on the other side**: with USDT on Tron a buy can fix the USDT received
(`amountIn=usdt`; pesos = ceil(usdt × price) plus unique centavos) and a sell can fix the pesos
received (`amountIn=fiat`; USDT = the amount needed plus a unique micro-USDT suffix). The unique
suffix is how the payment is matched; the extra (at most about $1.99 or 0.01 USDT) goes to the margin.

Order state changes are guarded updates (`WHERE status IN (...)`): one actor wins, the others do
nothing. Money is stored as integers: centavos, micro-USDT (6 decimals) and centavos per USDT.

### Identity checks (KYC)

1. The user enters their data in `/app/identidad` (name, DNI and CUIT/CUIL, which no document
   carries; a business enters the company and its representative).
2. Rampear opens an identity session (our user id only, no personal data sent) and redirects to the
   provider's hosted page: document scan plus selfie.
3. The result is always read back from the provider's decision endpoint. Three things trigger that
   read: the return redirect (`?verificationSessionId=`), the webhook (`/api/webhooks/kyc`,
   HMAC-checked with `KYC_WEBHOOK_SECRET`; only the envelope is logged), and the worker job
   `identity-checks`, which polls open sessions for a week (the only path in local development).
4. Outcomes:
   - Approved, person, document matching the DNI, at least one given name and surname, the birth
     date and an Argentine document: approved automatically.
   - Approved but not matching, or a business: waits for an operator, with what the document says
     shown in Usuarios.
   - Declined: rejected with a note; the user corrects the data and verifies again.
   - In review at the provider: waits.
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

- `src/server/env.ts`: environment, validated with zod; `liveModeProblems()`, `providerProblems()`
  and `kycProblems()` list what is still missing.
- `src/server/db/`: SQLite (`node:sqlite`), migrations, transaction helper.
- `src/server/domain/`: money, Argentine identifiers (CUIT, CBU/CVU, alias), pricing, quotes, orders
  and matching, payouts, settlements, operator actions.
- `src/server/repos/`: users, orders, payments, settings, settlements.
- `src/server/integrations/`: fiat rail client and webhook parser, Tron (signing with
  `@noble/curves`, a full node's HTTP API), Cosmos Pay gateway and Auth, USDT/ARS market rate,
  identity checks (sessions, decisions, webhook signatures).
- `src/server/jobs/` and `src/worker/main.ts`: the worker loop, with a DB lease so only one worker
  moves money.
- `src/pages/`: landing (es, en, pt), auth (`/ingresar`, `/registro`, `/auth/*`), app (`/app/*`),
  operator panel (`/admin/*`), API (`/api/*`), legal pages.
- `src/components/`, `src/layouts/`, `src/scripts/`: the Astro views and their client scripts (the
  landing's 3D ASCII sections are drawn from point clouds in `public/models`).
- `tests/`: vitest. Tron addresses and signatures are cross-checked against TronWeb (dev dependency
  only; the app does not ship it).

Imports use the `@/` alias (`tsconfig.json` and `vitest.config.ts`).

## Operator panel

Users listed in `ADMIN_EMAILS` get the admin role when they sign up or sign in with that email
confirmed, and see `/admin`:

- **Resumen**: modes, treasury USDT/TRX, fiat rail balance, worker heartbeat, pending work and
  unconfigured providers.
- **Usuarios**: approve or reject people and businesses, with the identity provider's result (status,
  whether the document matches and what it says) and a button to ask again; filter by type.
- **Operaciones**: every order, with actions: mark paid, retry, complete manually, cancel, simulate
  (dry-run only).
- **Pagos**: incoming transfers that matched no order: assign to an order or ignore.
- **Ganancias**: unsettled margin, today's split (OTC desk fees, margin) and settlements in USDT or
  pesos.
- **Ajustes**: live prices with a worked example, fees and margin, where earnings are paid, limits
  (people and businesses), expiry, pause. Bolivia keeps manual prices.
- **Webhooks**: every fiat rail delivery, stored raw, and identity deliveries (envelope only).

## Deploy

Two processes from `ecosystem.config.json` (PM2), started in the project folder: `rampear-web` (the
Astro server from `dist/`, `HOST=127.0.0.1`, `PORT=4330`, behind a reverse proxy with HTTPS) and
`rampear-worker` (`src/worker/main.ts` through tsx). The server's `.env` (mode 600) holds the secrets
and `NODE_ENV=production`; `data/` holds the SQLite database.

Build with the public URL so the prerendered pages carry it. The build can run on another machine
(the Astro compiler needs a CPU with AVX2) and be copied over:

```bash
APP_URL=https://your-domain npm run build
tar -czf rampear.tgz dist src package.json package-lock.json tsconfig.json ecosystem.config.json
# on the server: unpack, npm ci, then
pm2 reload rampear-web && pm2 restart rampear-worker
```

## Going live

1. Serve it over HTTPS (`APP_URL=https://…`): webhooks cannot reach a local machine.
2. Configure the market rate, the fiat rail and the Tron node (see Configuration). Register
   `APP_URL/api/webhooks/fiat` with the fiat rail and put its secret in `FIAT_RAIL_WEBHOOK_SECRET`
   (required in production) and the signature header names in `FIAT_RAIL_SIGNATURE_HEADERS`.
3. Create a fresh treasury key for mainnet, set `TRON_NETWORK=mainnet` and
   `TRON_TREASURY_PRIVATE_KEY`, and fund the treasury with USDT and TRX (at least 30 TRX for energy).
4. Swaps to other networks: create Rampear's organization in the Cosmos Pay developer platform,
   create a mainnet API key and put it in `COSMOS_PAY_API_KEY` (empty uses the public key).
5. Accounts: create a Cosmos Pay Auth app whose allowed domains include `APP_URL` and put its id in
   `COSMOS_WALLET_APP_ID`.
6. Identity checks: complete the `KYC_*` settings and register `APP_URL/api/webhooks/kyc` with the
   provider, allowing `APP_URL`'s domain as a callback domain.
7. Set `SMTP_URL` so verification emails are sent.
8. Check the fees in Ajustes and load where your earnings go (Tron address, CBU/CVU, holder, CUIT),
   then switch `CRYPTO_SENDS=live` and `FIAT_PAYOUTS=live` and restart both processes. The panel
   shows what is still missing.

Keys (`FIAT_RAIL_API_KEY`, `KYC_API_KEY`, `COSMOS_AUTH_CLIENT_SECRET`, `COSMOS_PAY_API_KEY`, the
treasury key) live only in the server's `.env`, never in the repo or in browser code.

## Known gaps

- The fiat rail's webhook payload shape is undocumented: the parser accepts the common field names
  and every delivery is stored raw for checking against the first real ones.
- The legal pages are drafts; `contactUrl` in `src/config/site.ts` is a placeholder.
- The gateway's weekly 0.5% is deducted on every operation, which covers it as long as money turns
  over within the week; it is not charged against balances held longer.
- Earnings are settled by hand each day; there is no automatic end-of-day settlement yet.
- A business account is one login: there are no team members per company yet.
- The identity provider checks a business's representative only; the company itself (CUIT, statute,
  powers) is still reviewed by an operator.
- The provider's Argentine DNI fields were not checked against a real decision yet: the DNI is
  matched against `document_number` or a CUIL in `personal_number`. Check the first real
  verifications in Usuarios.

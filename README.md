# SUKURA

Circular-economy platform for Rwanda: a materials marketplace, circular fashion, an AI workspace,
market intelligence, short-video discovery, business tools, logistics, impact records, an
international directory and an administration console — on one Express + SQLite API and one React
design system.

## Run locally

```bash
npm install
npm run dev      # API on :12001 (proxied), web on :12000
```

Open http://localhost:12000. Seeded accounts all use the password `Sukura2026!`:
`admin@sukura.rw`, `demo@sukura.rw`, `owner@greencycle.rw`, `studio@nyamihanda.rw`, `buyer@sukura.rw`.

```bash
npm run build    # tsc + vite build
npm start        # NODE_ENV=production, serves dist/ and the API on one port
npm run reset    # rebuild the demonstration database
```

## Payments

Money handling is a deployment decision, never a request parameter. A client cannot choose
"record" and then claim it paid, and cannot choose escrow to hand SUKURA custody it is not
licensed for. `PAYMENTS_MODE` sets one of three:

| mode | who holds the money | status flow |
| --- | --- | --- |
| `record` (default) | nobody — the parties pay each other | `recorded → settled` |
| `collection` | the provider debits the buyer and pays the seller | `pending → processing → paid`, `paid → refund_pending → refunded` |
| `escrow` | SUKURA holds it until the buyer releases | `pending → processing → held → released`, `held → refund_pending → refunded` |

Escrow stays off unless `PAYMENTS_ESCROW_ENABLED=true`. If escrow is requested without it, the
API reports the requested mode but falls back to `record` — the transaction page then says so
rather than pretending.

**The provider is the authority, not the webhook body.** `POST /api/payments/webhook/:provider`
checks the `x-paypack-signature` HMAC (SHA-256 of the raw body, base64, using
`PAYPACK_WEBHOOK_SECRET`), then re-reads the status from Paypack before anything moves. A
forged body claiming success cannot mark a payment paid. Replayed events are ignored through a
unique index on `(payment_id, provider_event_id)`.

Other rules the code enforces:

- only the buyer starts a payment, and only on their own transaction, before collection;
- only the buyer releases escrow, and only once the transaction is marked delivered;
- the seller can never release their own funds or settle the buyer's record;
- refunds and payouts need a transfer reference, so "refunded" means a transfer an operator
  actually made, not a button that was pressed;
- `PAYMENTS_PROVIDER=simulator` moves no money, is labelled in the interface, and is refused
  when `NODE_ENV=production`.

Live collection needs a Paypack merchant account (MTN MoMo, Airtel Money, Tigo Cash), the
client credentials and a registered webhook pointing at
`https://your-domain/api/payments/webhook/paypack`. Escrow additionally needs the licence and
the refund policy described in the terms — the software is ready, the permission is not
something code can grant.

## Search

One search box, five languages. A Kinyarwanda speaker typing `amapoto` gets the PET bottles
listing, because the word is mapped to a concept and the concept carries every word for it:

```
query ──► lexicon ──► concepts ──► alternatives ──► SQL ──► ranked rows
"amapoto"  bottle     Bottles      bottle, bottles, amacupa, amapoto,
                                    bouteilles, chupa, زجاجة, PET …
```

The lexicon lives in `server/lib/search-lexicon.js` and is maintained by hand — about thirty
commercial concepts (bottles, cardboard, copper, denim, compost, furniture…) with the words a
speaker would actually use in English, Kinyarwanda, French, Swahili and Arabic. Where a
translation was uncertain it was left out rather than guessed: a missing word costs one search,
a wrong one costs trust. Add a concept when the catalogue grows.

- A `broad` concept is the category itself, so `plastiki` may widen to every plastics listing.
  An item concept never widens: `amapoto` finds bottle listings, not everything made of glass.
- Words you type narrow each other, and anything the lexicon does not know is matched literally,
  so unusual queries still work.
- Matching is on whole words from a normalised `listings.search_text` column, written on every
  listing save and backfilled at boot. `desk` does not match `desktop`.
- If nothing is found at all, the query is machine-translated once and retried, and the page says
  so: *translated from Kinyarwanda*. If there is still nothing, it offers the nearest lexicon word
  (`vottles` → bottles) instead of an empty box.

`GET /api/search?q=` returns listings (ranked, paginated) plus businesses, designers, reels,
collections, transport providers and transformation guides with real counts. `GET
/api/search/suggest?q=` powers the header type-ahead. History is per user, capped at twenty
entries; saved searches keep the query so they reopen with one click. The marketplace filter uses
the same matcher, so `?q=amapoto` works there too.

**What it does not do:** it is not a general translator. Words outside the lexicon are matched as
written, and synonyms the lexicon does not list will not be found. That is the honest limit of a
curated lexicon, and the reason it is easy to extend.

## Going live

Copy `.env.example` to `.env` and fill in what you have. Nothing in it is required to run the app;
each item only switches on the feature it belongs to.

| Variable | What it turns on | Where to get it | Cost |
| --- | --- | --- | --- |
| `NODE_ENV=production` | Serves `dist/`, adds CSP, marks the session cookie `Secure` | — | — |
| `APP_URL` | Correct links inside emails | Your domain | — |
| `MAIL_TRANSPORT=resend` + `MAIL_FROM` + `RESEND_API_KEY` | Password-reset email over HTTPS | [resend.com](https://resend.com) → API Keys. Verify your domain under Domains, or send from their test domain while trialling | Free tier: 3,000 emails/month |
| `MAIL_TRANSPORT=smtp` + `SMTP_URL` + `MAIL_FROM` | Same, through any mailbox | Gmail: myaccount.google.com → Security → 2-Step Verification → App passwords. Format `smtp://you%40gmail.com:app-password@smtp.gmail.com:587` | Free (Gmail limits ~500/day) |
| `AI_LLM_CHAIN` (or `AI_LLM_ENDPOINT` + `AI_LLM_KEY` + `AI_LLM_MODEL`) | A real model behind the business assistant | Any OpenAI-compatible API: [OpenAI](https://platform.openai.com/api-keys), [Groq](https://console.groq.com/keys) (free tier), [OpenRouter](https://openrouter.ai/keys), Ollama Cloud, or a local [Ollama](https://ollama.com) at `http://localhost:11434/v1/chat/completions`. The chain is tried in order, so Groq can answer and OpenAI can take over when Groq is down | Free tier on Groq/OpenRouter; paid on OpenAI |
| `AI_VISION_ENDPOINT`, `AI_VISION_KEY`, `AI_VISION_MODEL` | Photograph classification in the AI workspace | A model that accepts image input, e.g. `qwen/qwen3.8-27b` on Groq or `gpt-4o-mini` on OpenAI | Included in the free Groq tier |
| `TRANSLATE_PROVIDER=mymemory` | Live translation calls | No key needed — [mymemory.translated.net](https://mymemory.translated.net/doc/spec.php) | Free, rate-limited |

Without a mail provider the message is written to `server/data/outbox.log`, and the confirmation or
reset link is also returned by the API so you can finish the flow locally. Neither happens once a
provider is configured: the link leaves the server only inside the email.

### Email

Three messages use this: the address confirmation sent at registration, the resend from
Settings → Email, and the password reset. Delivery details:

- **A timeout is not a silent failure.** The provider gets `MAIL_TIMEOUT_MS` (10 s by default) and one
  retry after a timeout or a 5xx. A rejected recipient (4xx) is not retried, because it will fail
  again.
- **Every attempt is recorded** in `mail_deliveries` and listed under **Administration → Mail**, with
  the reason when one failed. A reset email that never arrives used to be a line in a server log;
  now it is a red row an operator can act on.
- **The reset endpoint stays neutral.** Whether the address exists, and whether the send worked, the
  person asking gets the same answer, so the form cannot be used to discover who has an account.
- **Confirmation links work once and expire after 48 hours.** Asking for a new one retires the old
  link. The account is usable before confirming — confirmation only proves the address receives mail,
  which is what password recovery depends on.

### Deploying

A click-by-click runbook — accounts, environment variables, verification and troubleshooting — is in
[`docs/GO-LIVE.md`](docs/GO-LIVE.md). `render.yaml` describes the whole deployment as a Render
blueprint: one Docker service, a 1 GB disk at `/var/data`, and the environment variables, with the
secrets left for you to enter in the dashboard. The short version:

The API serves the built client, so one Node process is enough:

```bash
npm ci
npm run build
NODE_ENV=production PORT=8080 node server/index.js
```

Free-tier options: **Render** or **Railway** (Node service with a persistent disk mounted at
`server/data` and `server/uploads`), **Fly.io** (use a volume the same way), or **Cloudflare Pages**
for the client with the API hosted separately — then point the Vite proxy at the API origin and allow
the frontend origin on the API.

### Docker

The image builds the client and runs one process. Two volumes hold everything that must survive a
redeploy: the SQLite database and the uploaded files.

The container runs as root, deliberately. Hosts mount volumes root-owned, so a non-root user cannot
create the database file inside them, and the first boot then fails with `EACCES` instead of a
working site. There is one process and no privilege boundary inside the container to cross.

```bash
cp .env.example .env      # optional, but this is where mail and the model keys go
docker compose up -d --build
curl localhost:12001/api/health
```

`GET /api/health` answers `200` with `{"ok":true,"checks":{"database":true,"storage":true}}` when the
database opens and the uploads volume is writable, and `503` when either fails, so a platform health
check can restart the container instead of routing traffic to a broken process. The image ships its own
`HEALTHCHECK`, and `docker compose ps` shows the result.

Without Docker, the same single process runs anywhere Node 24 does:

```bash
npm ci && npm run build
NODE_ENV=production PORT=8080 node server/index.js
```

Free-tier hosts that give a persistent disk: **Render**, **Railway**, **Fly.io**. Mount the disk at
`server/data` and `server/uploads`. Cloudflare Pages alone cannot host this: the API, the database and
`/uploads` are the same process.

### Backups

```bash
npm run backup                       # → backups/sukura-<timestamp>/ (keeps the last 7)
npm run backup -- --out /mnt/x --keep 30
npm run restore -- backups/sukura-2026-12-20T05-42-24
```

`npm run backup` is safe to run while the server is up: it copies the database with `VACUUM INTO`
rather than copying the file, so the snapshot is one consistent file with no `-wal` beside it, then
tars the uploads folder and writes a `manifest.json` with row counts and a SHA-256 of the database.

`npm run restore` refuses to run while the API answers on `PORT` (pass `--force` if you know it is not
writing), checks the checksum first, keeps the current database and uploads in
`server/data/.pre-restore-<timestamp>/`, and prints the row counts it restored. A backup that has never
been restored is not a backup: run the restore once against a scratch copy before you rely on it.

Inside the container the scripts are present too:

```bash
docker compose exec sukura node scripts/backup.mjs --out /app/server/data/backups --keep 14
docker cp sukura-sukura-1:/app/server/data/backups ./backups
```

Schedule it with cron on the host (`0 2 * * * cd /srv/sukura && npm run backup -- --out /srv/backups`)
and copy the folder somewhere else. A backup that lives only on the same disk as the database does not
protect you from that disk failing.

## AI Transform and the Transform Academy

`/transform` is the waste-to-value bench. A photograph goes to the vision model, which returns the
likely material, its condition, a confidence figure, the evidence it used and the check a human still
has to make. The result is matched against a curated catalogue in `server/lib/transform-catalog.js`
and ranked by safety class, then effort. Visitors can skip the camera and pick the material directly.

`/transform/academy` lists all fourteen pathways with filters, and holds the projects a signed-in user
has started. `/transform/project/<slug>` is the guide: material and tools, numbered steps, quality
checks, common mistakes, safety notes, buyers, and the sources behind each claim. Signed-in users tick
steps (progress is stored per account), ask the tutor — which answers from that project's notes and
sources through the same model chain as the assistant — and record the finished product, which then
links into a marketplace listing.

Two rules hold the catalogue honest:

- **Sources are attached, not implied.** Institutional claims link to the body that made them (EPA,
  UNEP, European Commission, Ellen MacArthur Foundation). Craft steps carry an editorial label saying
  no external body reviewed them. The administration console can withdraw a pathway without deleting
  it, and the audit log records who did.
- **Hazardous work is a referral, not a tutorial.** Glass cutting, electronic waste and anything
  needing heat, chemicals or machinery are marked professional-only and explain what a workshop does
  and how to find one, instead of teaching it.

## What is not wired up

- **Payments.** Orders and transactions are recorded; money settles between the parties. Adding a
  gateway (Flutterwave or MTN MoMo in Rwanda, Stripe elsewhere) is a business signup, not a code
  change alone.
- **GPS tracking.** Logistics records statuses, not live vehicle positions.
- **External market data.** NISR, REMA and RDB appear as integration points with no dataset imported.
- **Media processing.** Uploads are stored as sent; there is no thumbnail or transcode step.
- **Search coverage.** The lexicon is curated, not a full dictionary. Words outside it are matched
  literally, so an unlisted synonym in any language will not find the listing. Extending it is a
  data edit, and the concepts are listed in `server/lib/search-lexicon.js`.
- **AI material identification.** Uses a vision model when `AI_VISION_*` is set and says so in the
  result. Without it, the tool falls back to colour and texture analysis on the device and labels the
  answer as such. Neither is a laboratory grade.
- **Transform catalogue growth.** The fourteen pathways are written and sourced by hand. Nothing
  generates a new pathway at runtime: a model writing instructions nobody reviewed is exactly the
  failure mode the catalogue exists to avoid. New pathways are added in the catalogue file and go
  through the admin review flag.

## Security notes

- Sessions are HTTP-only cookies backed by hashed tokens; passwords use `scrypt` with a per-user salt.
- Role checks run on the server for every admin, business and trade route.
- Uploads are limited to images and video by declared type, and the stored extension comes from that
  type, so an upload can never be served back as HTML.
- Sign-in and password-reset endpoints are rate limited; a correct password clears the counter.
- Production responses carry CSP, `nosniff`, frame and referrer policies.

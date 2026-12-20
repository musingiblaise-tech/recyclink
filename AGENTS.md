# SUKURA — repository notes

Circular-economy platform for Rwanda: marketplace, AI workspace, intelligence, reels, business tools,
logistics, impact and a global directory. React + Vite frontend, Express + SQLite API.

## Run

```bash
npm install
npm run dev        # API on :12001 (proxied through Vite), web on :12000
npm run build      # tsc -b && vite build — must stay clean
npm run reset      # drop the database and apply reference data only (no accounts)
npm run reset:demo # drop the database and load the opt-in sample catalogue
```

A fresh database has no accounts. Open `/setup` to create the first administrator; `npm run reset:demo`
adds the sample world (password `Sukura2026!`, `@demo.sukura.rw` addresses) for screenshots and QA.

## Layout

- `server/routes/*.js` — one router per division (`catalog`, `trade`, `business`, `intelligence`,
  `logistics`, `impact`, `reels`, `ai`, `admin`, `public`). Shared helpers in `server/lib/`.
  The fashion division was removed: no `/fashion` routes, no fashion categories in the catalogue, and
  `kind='fashion'` listings are excluded from every listing query. Legacy rows stay in the database.
- `src/pages/<division>/` — route-level screens; `src/components/` holds the design system
  (`ui.tsx`, `Header`, `Footer`, `ListingCard`). Route pages are lazy-loaded in `src/App.tsx`.
- `src/lib/i18n.tsx` — five dictionaries (en, rw, fr, sw, ar) plus `categoryLabel()`, which maps
  category slugs to translated labels; always use it instead of `category.name` in UI chrome.

## Conventions

- Design language: warm off-white canvas, deep forest green, 6–7px radii, thin borders, tabular
  numerals, no gradients or glassmorphism. Keep new screens inside these tokens.
- Money and weights go through `money()`, `num()`, `weight()` so formatting stays consistent.
- Every list/table needs a loading, empty and error state; empty states say what to do next.

## Pitfalls already paid for

- Vite must not watch `server/` — the API rewrites SQLite WAL files on every listing/reel view and
  each write triggered a full page reload, which wrote another view. `server.watch.ignored` in
  `vite.config.ts` prevents the loop. Keep that entry when touching the config.
- Grid and flex children size to `min-content` by default, so a wide table stretched the whole page
  instead of scrolling inside its card. `main, section, article { min-width: 0 }` in `src/index.css`
  plus `min-w-0` on remaining grid children keeps 320px layouts inside the viewport.
- `Field` in `src/components/ui.tsx` binds its label to the child control with `useId`. Do not pass a
  bare input without going through `Field`, or the label stops being clickable and screen readers
  lose the field name.
- The sign-in limiter only counts failures: a successful password clears the bucket. Do not move the
  check after the password comparison without also keeping that reset.
- `server/data/*.db*` is generated; `npm run reset` rebuilds it. Never commit the database or its WAL.
- ESM imports are evaluated before any statement in `server/index.js`, so `process.loadEnvFile()` runs
  too late for module-scope `process.env` reads. Configuration is read inside functions
  (`llmConfigured()`, `mailConfigured()`, `secureCookie()`); keep new env reads lazy.
- The production CSP must keep `https://fonts.googleapis.com` in `style-src` and
  `https://fonts.gstatic.com` in `font-src`, or the app silently falls back to system fonts.
- `playwright-core` is installed with `--no-save` for QA runs; a plain `npm install` prunes it.
- `npm run reset` runs `server/reset.js`, which deletes `sukura.db`, `-wal` and `-shm` before seeding.
  Deleting only the main file leaves stale WAL pages that get replayed over an empty database, which
  produced an empty users table once. Stop the dev server first; it holds the file open.
- AI providers come from `AI_LLM_CHAIN` (JSON list, first success wins). Keep secrets in `.env` only:
  `.env` is gitignored, `.env.example` documents every key and must never hold a real one.
- `/reels` is the Instagram-style grid; `/reels/:publicId` is the viewer. `?reel=` links redirect to the
  path. `/reels/studio` is static and wins over the dynamic segment in React Router's ranking.

## Known gaps (do not claim these are done)

- Listing titles, descriptions, condition/quality values and province names stay in the seller's
  language by design (they are data, not chrome). Chrome and marketing copy are translated; see
  "Translation" below for how far each layer goes.
- AI features fall back to a local rules engine. Set `AI_LLM_CHAIN` (or `AI_LLM_ENDPOINT` + `AI_LLM_KEY`)
  to route the assistant through an OpenAI-compatible model; `/api/ai/status` reports the chain and
  which provider answered, and an unreachable model falls back with a note.
- Material identification sends the photograph to `AI_VISION_MODEL` when it is configured; without it
  the result comes from on-device colour and texture analysis and says so.
- Mail goes to `server/data/outbox.log` until `MAIL_TRANSPORT` (`resend` or `smtp`) is configured.
  With mail configured the reset token is never returned by the API.
- Impact figures come from `server/lib/impact.js` methodology and are marked unverified until an admin
  verifies the underlying transaction.
- Payments are built (`server/routes/payments.js`, `payments` + `payment_events`), but no merchant
  account is connected: `PAYMENTS_PROVIDER=none` means `record` mode only, where money moves between
  the parties and the payment row is the record. Connecting Paypack is credentials plus a webhook URL,
  not code — see `docs/GO-LIVE.md` step 8. Escrow also needs a licence and a refund policy.
- Backups exist as scripts (`npm run backup` / `npm run restore`) and honour `SUKURA_DATA_DIR`, but
  nothing schedules them yet. Until a host cron or platform scheduler runs the backup, a deployment
  has no backups in practice.

## AI Transform (added with the waste-to-value bench)

- Tables: `transform_pathways`, `transform_sources`, `transform_scans`, `transform_plans` in
  `server/lib/db.js`. The catalogue itself lives in `server/lib/transform-catalog.js` and is seeded by
  `server/seed.js`; editing a pathway means editing the catalogue and reseeding, not writing SQL.
- Model plumbing is shared: `server/lib/llm.js` holds `providerChain`, `askModel`, `classifyImage` and
  `classifyImageWith`. Both `routes/ai.js` and `routes/transform.js` import from it. If you move a
  helper, grep for `translateProvider`-style locals first — an extraction once dropped one and the
  whole `/api/ai/status` route started returning 500.
- `transform_plans.user_id` is NOT NULL and the seeded plans belong to `users.collector` (the demo
  account), not a key called `demo`.
- Project pages are public; plans, tutor questions and product records need the owner. `loadPlan`
  must answer 401 before it touches `plan.user_id`, or an anonymous request throws.
- The Transform nav item is `wideOnly`: the header hides it below `xl` because eight top-level items
  overflow at 1024px. It stays reachable from the More menu and the mobile sheet.

## Tutorial media (photos and video on the Transform routes)

- `server/lib/transform-media.js` is the only place that maps a pathway slug to media. Each entry
  carries one credited material photograph (the same Commons file the marketplace uses for that
  category) and one external YouTube tutorial whose id, channel and running time were read back from
  YouTube's oEmbed endpoint before being written down. Posters are downloaded into
  `public/img/tut/<slug>.jpg` at 640×360, so no third-party image is fetched on page load.
- Adding a pathway means adding its media there too, or the page renders without the "Watch it being
  made" block — that is deliberate: no poster, no block, never a stock photo standing in for a project
  nobody filmed.
- The embed is lazy. Nothing is requested from YouTube until the reader presses play, and the frame
  points at `youtube-nocookie.com`, which is the one host allowed in `frame-src` in the CSP
  (`server/index.js`). Adding another embed host means editing that line.
- `GET /api/listings/:publicId` returns up to three published pathways for a material listing, so the
  marketplace answers "what could this become?" from the same catalogue. It joins on
  `listings.category_slug = transform_pathways.material_slug`; a new category needs a matching
  pathway or the section stays hidden.
- Tutorials are attributed on `/credits` (second table, fed by the same module). SUKURA does not host
  or re-edit the footage and says so on every card.

## Deploying and backups

- `Dockerfile` is two stages: `npm ci && npm run build`, then a runtime with `npm ci --omit=dev`,
  `dist/`, `server/` and `scripts/`. It runs as `node` (uid 1000), declares the two volumes and a
  `HEALTHCHECK`. `.dockerignore` excludes `server/data/*.db*` and `server/uploads/*`, so a developer
  database is never baked into an image — a fresh container reports `needsSetup: true`.
- `GET /api/health` is unauthenticated on purpose and does real work: `SELECT 1` on the database and a
  write-access check on the uploads folder, answering `503` when either fails. Do not turn it into a
  `{ok:true}` stub; the platform health check acts on that status.
- `scripts/backup.mjs` snapshots with `VACUUM INTO` from a read-only connection, so it runs safely
  against a live server and produces one file without `-wal`. `scripts/restore.mjs` refuses while the
  API answers on `PORT` (unless `--force`), verifies the SHA-256 in `manifest.json`, copies the current
  database and uploads into `server/data/.pre-restore-<stamp>/` first, and clears stale `-wal`/`-shm`
  before writing. Both are `npm run backup` / `npm run restore`.
- Restore has been exercised end to end: damage a row, restore, confirm the row returns and the safety
  copy exists. Keep doing that after touching either script.

## Payments

- `server/lib/payments.js` owns the state machine. Every change goes through `move()`, which
  refuses an edge that is not in `FLOW[mode]`. Do not write `UPDATE payments SET status` anywhere
  else; a state that skipped the graph is a bug that shows up as money in the wrong place.
- The mode comes from `PAYMENTS_MODE` and is never read from a request body. Escrow requires
  `PAYMENTS_ESCROW_ENABLED=true`; without it `activeMode()` returns `record` and `config()` still
  reports what was requested, so the interface can explain the difference.
- Webhooks: verify `x-paypack-signature` over `req.rawBody` (kept by the `verify` hook in
  `server/index.js`), then call `fetchProviderStatus()` and apply *that* result. Never trust the
  status in the body, never trust the amount in the body. Return 503 when the provider cannot be
  reached so it retries, rather than applying an unverified state.
- Idempotency is a unique index on `(payment_id, provider_event_id)` plus the `already applied`
  check in `applyProviderResult()`. A replay must leave exactly one event row.
- `refunded` and `payout_status='paid'` require a transfer reference. They record a transfer a
  human made; they do not make it.
- Tests run against a copy of the database via `SUKURA_DATA_DIR` on a random port, with a fake
  Paypack on 2527. Any test that touches money must run that way, not against the working data.

## Search

- `server/lib/search-lexicon.js` is data, not code: concepts with their words in five languages,
  plus the category and subtype they map to. Every form must be a word someone would really type;
  a wrong translation is worse than a missing one.
- `server/lib/search.js` owns matching. `listingWhere()` is the single source of the SQL predicate —
  the search page and the marketplace `?q=` filter both use it, so they can never disagree.
- Listings are matched on `listings.search_text`, written by `searchTextFor()` on create and update
  and backfilled at boot by `ensureSearchIndex()`. If you add a searchable column to listings, add it
  to `searchTextFor()` or it will silently never match.
- Patterns are `% form %` against a padded string, which is what keeps `desk` out of `desktop`.
  Do not switch back to bare `%form%`.
- `broad: true` on a concept means "this word is the category", so it may widen to the whole
  category. Never mark an item concept broad: `amapoto` must not return every glass listing.
- Two concepts that share a word both apply, and groups are ANDed. That is deliberate — every word
  you type narrows — but it means duplicate forms across concepts silently narrow a search. Check
  for collisions when adding a word (the `ibyuma` / steel case).
- `/api/search` answers with `concepts` (how the query was read) and `translatedFrom` when the
  machine fallback ran. The UI must show those, or people cannot tell why they got these results.

## Mail

- `server/lib/mail.js` is the only sender. It never throws: it returns `{ok, transport, error, attempts}`
  and writes every attempt to `mail_deliveries`, which the admin **Mail** page reads through
  `GET /api/admin/mail`. A failure must stay visible; do not "fix" a broken send by catching it and
  returning success.
- Retry policy is deliberate: one retry after a timeout, a network error, a 5xx or a 429; never after a
  4xx, which means the provider rejected this message. `RESEND_ENDPOINT` and `MAIL_TIMEOUT_MS` exist so
  the transport can be pointed at a test double — the end-to-end tests use a local SMTP sink on 2525 and
  a fake Resend on 2526.
- `/forgot-password` must keep answering the same neutral message for unknown addresses and for failed
  sends. The reset token is only returned by the API when no provider is configured.
- Email confirmation: `email_verifications` holds one live token per user (issuing a new one marks the
  old used), 48 h expiry, `POST /api/auth/verify-email` sets `users.email_verified`. The client route is
  `/verify?token=…`; it POSTs from an effect guarded by a ref because React 18 mounts twice in
  development and the second POST would report a used token as an error.
- `esc()` in the mail module escapes user-supplied values in HTML bodies. Names go into every message;
  do not interpolate them raw.

## Accounts (no seeded people)

- `server/lib/reference-data.js` holds the platform data: 18 categories, the sourced transformation
  pathways and the default settings. `ensureReferenceData()` is idempotent and runs on every API boot
  (see `server/index.js`), so a database created by merely starting the app still has categories.
  `server/seed.js` is a thin CLI wrapper around it.
- `server/seed-demo.js` is the optional sample catalogue (`npm run reset:demo`), every row flagged
  `is_demo = 1`. It reuses `ensureReferenceData()` and then flips `demo_mode` to true.
- A clean database has no way to sign in. `/setup` (`server/routes/setup.js`, `POST /api/setup`) creates
  the first administrator and refuses with 409 once any account exists. `/api/setup/status` drives the
  hint on the sign-in page.
- `DELETE /api/admin/demo-data` purges by the `is_demo` flag, not by a hardcoded email list.

## Reviews, orders and certificates

- A review belongs to a completed transaction: `POST /api/transactions/:publicId/review` resolves the
  counterparty itself, files the row against their business when they trade as one, and is limited to
  one per author per transaction by a partial unique index (`reviews.transaction_id`). `GET` on the same
  transaction returns `counterparty`, `review` and `canReview` for the review panel.
- The business dashboard has `orders` (every transaction where the business is either side) and
  `customers` (buyers aggregated from transactions on its listings). Both are member-only and resolve
  the `:id` through `resolveBusinessId`, so a public id or slug works in the URL.
- `GET /api/impact/certificate/:transactionPublicId` returns JSON; `/impact/certificate/:publicId`
  renders it as a printable page. Only verified records get a certificate, and verification stamps
  `impact_records.verified_at`, which is the issue date. Printing hides the site header and footer
  through `print:hidden` on their roots.

## Translation

Two layers, and they must not fight each other:

1. `src/lib/i18n.tsx` is the reviewed catalogue — navigation, forms, buttons, validation, the labels
   that sit on every screen. Five dictionaries (en/rw/fr/sw/ar), flat keys, 1:1 across languages.
   `t('key')` reads from it, and `document.dir` flips to rtl for Arabic.
2. `src/lib/autoTranslate.tsx` is mounted once in `main.tsx`. For any language but English it walks the
   DOM, sends unseen strings to `POST /api/i18n/translate`, and writes the answer into the text node.
   The server (`server/routes/i18n.js`, table `ui_translations`) translates each phrase once per
   language with the configured model, then serves it from the table. Failures leave English in place.

Rules that keep it correct:

- The bridge skips anything the catalogue already renders (`localisedStrings(lang)`) and any Arabic
  text when the language is Arabic. Without that guard, French chrome gets re-translated into French
  and drifts ("Innovez" became "Innovuez").
- Every node it touches is recorded with its English original, and cleanup only restores nodes whose
  current value is still the translation it wrote — React may have already re-rendered them.
- A phrase the model returns unchanged is added to `attempted`; otherwise the observer re-queues it
  forever and the page never reaches network idle.
- Mark anything that must stay verbatim with `data-no-translate`. `input`, `textarea`, `code`, `pre`
  and `svg` are skipped by selector.
- New UI text does not have to be added to five dictionaries to appear translated, but anything in the
  catalogue is reviewed and should stay there: put navigation, buttons and error messages in the
  catalogue, long page copy can rely on the bridge.

## Brand

`src/components/Brand.tsx` holds the mark: a hand brush sweeping with two droplets, drawn as four
shapes inside a green disc so it survives at 16px. `public/favicon.svg` is the same geometry — change
both together.

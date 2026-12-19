# SUKURA — repository notes

Circular-economy platform for Rwanda: marketplace, AI workspace, intelligence, reels, business tools,
logistics, impact, global directory and circular fashion. React + Vite frontend, Express + SQLite API.

## Run

```bash
npm install
npm run dev        # API on :12001 (proxied through Vite), web on :12000
npm run build      # tsc -b && vite build — must stay clean
npm run reset      # drop server/data/sukura.db and reseed demo records
```

Demo accounts (password `Sukura2026!`): `admin@sukura.rw`, `demo@sukura.rw`, `owner@greencycle.rw`,
`studio@nyamihanda.rw`, `buyer@sukura.rw`.

## Layout

- `server/routes/*.js` — one router per division (`catalog`, `trade`, `business`, `intelligence`,
  `logistics`, `impact`, `fashion`, `reels`, `ai`, `admin`, `public`). Shared helpers in `server/lib/`.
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

- Marketing copy on the home page beyond the division cards is English-only; listing titles,
  descriptions, condition/quality values and province names stay in the seller's language by design
  (they are data, not chrome). Category labels, navigation, footer and marketplace filters are translated.
- AI features fall back to a local rules engine. Set `AI_LLM_CHAIN` (or `AI_LLM_ENDPOINT` + `AI_LLM_KEY`)
  to route the assistant through an OpenAI-compatible model; `/api/ai/status` reports the chain and
  which provider answered, and an unreachable model falls back with a note.
- Material identification sends the photograph to `AI_VISION_MODEL` when it is configured; without it
  the result comes from on-device colour and texture analysis and says so.
- Mail goes to `server/data/outbox.log` until `MAIL_TRANSPORT` (`resend` or `smtp`) is configured.
  With mail configured the reset token is never returned by the API.
- Impact figures come from `server/lib/impact.js` methodology and are marked unverified until an admin
  verifies the underlying transaction.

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

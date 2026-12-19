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

## Known gaps (do not claim these are done)

- Marketing copy on the home page beyond the division cards is English-only; listing titles,
  descriptions, condition/quality values and province names stay in the seller's language by design
  (they are data, not chrome). Category labels, navigation, footer and marketplace filters are translated.
- AI features run on a local rules engine (`/api/ai/*`); no external model is wired up. The UI labels
  the provider honestly.
- Impact figures come from `server/lib/impact.js` methodology and are marked unverified until an admin
  verifies the underlying transaction.

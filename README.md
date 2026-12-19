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

Without a mail provider the reset link is written to `server/data/outbox.log` and shown on the
sign-in screen. That is convenient locally and never happens once mail is configured.

### Deploying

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

A single-process deployment needs two things: a persistent volume for `server/data/sukura.db` and
`server/uploads/`, and a nightly copy of the database (`sqlite3 sukura.db ".backup backup.db"`).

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

# SUKURA go-live runbook

For the person taking SUKURA from this repository to a running site. Every step says where to
click, what to copy, and how to prove it worked. Nothing here needs code changes.

Budget: about two hours of clicking, and zero money for steps 1–6. Read the note under step 2
before you promise anyone a date.

One rule while you work: **never paste a secret into chat, an issue, or a commit.** Secrets go into
the host's environment variables, one field at a time.

---

## What you need

| Account | Why | Cost |
| --- | --- | --- |
| GitHub | already have it — the code lives there | free |
| Render (or Fly.io) | runs the app | free tier, disk costs a few dollars |
| A domain | `sukura.rw` or similar | ~$10–15/year |
| Resend | sends sign-up and reset emails | free tier (see `.env.example`) |
| Groq | answers the AI assistant and reads photos | free tier |

Search terms, if you need to find each one:

- `Resend sign up`
- `Groq console API keys`
- `Render deploy Docker Node web service`
- `Cloudflare registrar` or `Namecheap domain`
- `Paypack merchant Rwanda` (only for step 8)

---

## Step 1 — Merge PR #1

1. Open `https://github.com/musingiblaise-tech/recyclink/pull/1`.
2. Read the description. Each section explains one round of work.
3. Click **Merge pull request**, then **Confirm merge**.
4. Locally, run `git checkout main && git pull`.

The platform now lives on `main`, which is what the host builds from.

---

## Step 2 — Deploy

The repository has a `render.yaml` blueprint, so Render creates the service, the disk and the
environment variables for you. Fly.io and Railway work the same way but need the same fields typed in
by hand.

1. `https://dashboard.render.com` → **New +** → **Blueprint**.
2. Connect GitHub and choose `musingiblaise-tech/recyclink`. Render finds `render.yaml`.
3. It lists one web service, one 1 GB disk at `/var/data`, and four values it needs from you:

   | It asks for | What to paste |
   | --- | --- |
   | `APP_URL` | `https://sukura.onrender.com` for now — updated in step 3 |
   | `MAIL_FROM` | `SUKURA <no-reply@yourdomain>` (step 4) |
   | `RESEND_API_KEY` | the `re_...` key (step 4) |
   | `AI_LLM_CHAIN` | the one-line JSON (step 5) |

   You can leave a value blank now and fill it in later under **Environment**; the app degrades
   honestly until each one is set. Nothing you type here is stored in the repository.
4. Click **Apply**. The first build takes a few minutes.
5. Prove it worked:

   ```bash
   curl -s https://sukura.onrender.com/api/health
   ```

   You want `"ok":true` with `"database":true,"storage":true`. If either is `false`, the disk is not
   mounted or `SUKURA_DATA_DIR` is wrong — see Troubleshooting.

6. Open the site and register the first account. That account is the one that verifies businesses
   and works the moderation queue, so use an address you will keep.

**The disk is the part that costs money.** The blueprint asks for the `starter` plan because `free`
cannot attach a disk, and without a disk the database is rebuilt on every deploy — every user and
listing disappears. That is fine for a demo and fatal for a pilot. A few dollars a month; budget it
before you invite real users.

**One instance, never two.** The database is SQLite on that disk. Two instances would each keep their
own copy and the data would split. The blueprint pins `numInstances: 1`; if you ever need to scale
out, move to Postgres first.

The `starter` plan stays awake. If you switch to `free` for a demo, it sleeps when idle and the first
visit after a quiet hour takes about half a minute — say so in the invitation, or nobody believes the
site is real.

---

## Step 3 — Point a domain at it

1. Buy the domain at any registrar.
2. In Render: **Settings → Custom Domains → Add**, type `sukura.rw` and `www.sukura.rw`.
3. Render shows a CNAME (or A record). Copy it into the registrar's DNS page.
4. Wait for the certificate. Render issues it automatically once DNS resolves.
5. Change `APP_URL` to `https://sukura.rw` and let the service redeploy. `APP_URL` builds the links
   inside emails, so a wrong value sends people to a dead host.

Prove it: `curl -s https://sukura.rw/api/health` and open the site over `https`.

---

## Step 4 — Email

Without this, registration works but the confirmation email only reaches a log file, and password
reset is unusable for real people.

1. `https://resend.com` → sign up.
2. **Domains → Add Domain** → `sukura.rw`. Resend shows DNS records (SPF, DKIM).
3. Add those records at your registrar, then click **Verify**. Wait until the domain says
   **Verified**. Mail from an unverified domain is rejected or lands in spam.
4. **API Keys → Create** → permission *Sending access* → copy the key (starts `re_`).
5. In Render, add:

   | Key | Value |
   | --- | --- |
   | `MAIL_TRANSPORT` | `resend` |
   | `RESEND_API_KEY` | the `re_...` key |
   | `MAIL_FROM` | `SUKURA <no-reply@sukura.rw>` |

   `MAIL_FROM` must use the verified domain. A Gmail address here fails every send.

6. Redeploy, then register a new account with your own address.

Prove it: the email arrives, and `/admin/mail` lists the delivery. If it is not in the inbox after a
minute, check spam before changing anything.

---

## Step 5 — The assistant

Without a key the assistant answers from a local rules engine over your own records. It works, and it
says what it is. With a key it becomes a real model.

1. `https://console.groq.com` → sign up → **API Keys → Create** → copy the key (starts `gsk_`).
2. In Render add one variable, on one line:

   ```
   AI_LLM_CHAIN=[{"name":"groq","endpoint":"https://api.groq.com/openai/v1/chat/completions","key":"gsk_your_key","model":"openai/gpt-oss-120b"}]
   ```

   The value is JSON. Keep it on one line and keep the quotes exactly as shown.

3. Redeploy. Open `/ai` and ask something about your own listings.

Prove it: the answer mentions your actual listings, and the page names the model that answered. A
second provider in the same list becomes automatic failover — add one when the assistant matters to
real users.

---

## Step 6 — Backups

The scripts exist; nothing schedules them yet.

1. On the host, run once by hand:

   ```bash
   SUKURA_DATA_DIR=/var/data npm run backup -- --out /var/data/backups --keep 14
   ```

   The output prints row counts. Zeros everywhere mean the path is wrong.

2. Schedule it daily. On a normal server:
   `0 2 * * * cd /srv/sukura && SUKURA_DATA_DIR=/var/data npm run backup -- --out /var/data/backups --keep 14`.
   On Render, use a **Cron Job** service with the same command.

3. Prove the backup is real, once, now:

   ```bash
   npm run restore -- /var/data/backups/sukura-<timestamp>
   ```

   Stop the service first, or pass `--force`. It keeps the current data in
   `.pre-restore-<timestamp>` and prints what it restored.

4. Copy the folder somewhere else weekly (another disk, or a bucket). A backup on the same disk as
   the database is not a backup.

---

## Step 7 — Pilot

Ten people, not a thousand. Two collectors, one recycler, one designer, one transport provider, and
enough buyers to make their listings worth posting.

Invite them with the domain and one sentence about what to do first. Then watch:

- Where do they stop? A form field that confuses five people is a bug, not a training problem.
- Does anything sell? A listing with no inquiry means the demand side is missing, not the supply.
- Does anything arrive in `/admin/reports` or `/admin/verifications`? Someone has to work that queue
  daily, or the badges mean nothing.

Keep `PAYMENTS_MODE=record` during the pilot. Parties pay each other and SUKURA records the
agreement. That is honest, and it needs no licence.

---

## Step 8 — Payments (only when a pilot business asks)

This needs a registered company and a merchant account, so it comes after the pilot.

1. Apply for a Paypack merchant account (`paypack.rw`). You need company registration documents and
   a settlement bank account.
2. From the dashboard copy: client id, client secret, and the webhook secret.
3. In Render set `PAYMENTS_MODE=collection`, `PAYMENTS_PROVIDER=paypack`, `PAYPACK_CLIENT_ID`,
   `PAYPACK_CLIENT_SECRET`, `PAYPACK_WEBHOOK_SECRET`.
4. In the Paypack dashboard set the webhook URL to
   `https://sukura.rw/api/payments/webhook/paypack`.
5. Test with the smallest real amount. Check the payment row, the transaction timeline, and
   `/admin/payments`.

Leave `PAYMENTS_ESCROW_ENABLED=false` until you have a licence, a refund policy and a dispute
process. The software supports escrow; the permission is not something code can grant.

---

## Every setting in one table

| Variable | Where the value comes from | Secret? |
| --- | --- | --- |
| `NODE_ENV` | type `production` | no |
| `APP_URL` | your domain, with `https://` | no |
| `SUKURA_DATA_DIR` | the disk mount path, e.g. `/var/data` | no |
| `MAIL_TRANSPORT` | `resend` | no |
| `MAIL_FROM` | `SUKURA <no-reply@yourdomain>` | no |
| `RESEND_API_KEY` | Resend → API Keys | **yes** |
| `SMTP_URL` | only if using SMTP instead of Resend | **yes** |
| `AI_LLM_CHAIN` | your model provider's key, inside the JSON | **yes** |
| `AI_VISION_ENDPOINT` / `AI_VISION_KEY` / `AI_VISION_MODEL` | optional photo model | **yes** |
| `TRANSLATE_PROVIDER` | `mymemory` (free, no key) | no |
| `PAYMENTS_MODE` | `record` until step 8 | no |
| `PAYMENTS_PROVIDER` | `none` until step 8 | no |
| `PAYPACK_CLIENT_ID` / `PAYPACK_CLIENT_SECRET` / `PAYPACK_WEBHOOK_SECRET` | Paypack dashboard | **yes** |

---

## Troubleshooting

| What you see | What it means | Fix |
| --- | --- | --- |
| `/api/health` returns `"database":false` | the disk is not mounted where `SUKURA_DATA_DIR` points | check the mount path, redeploy |
| Login works, then you are logged out on the next click | cookies are `Secure` but the site is on `http` | serve over `https` |
| Registration succeeds, no email arrives | domain not verified, or `MAIL_FROM` uses another domain | verify the domain, match `MAIL_FROM`, check spam |
| Password reset link goes to `localhost` | `APP_URL` is still the default | set it to the real domain, redeploy |
| AI page says it used the local rules engine | no `AI_LLM_CHAIN`, or the key is wrong | check `/api/ai/status` |
| Every listing disappeared after a deploy | no persistent disk | add the disk (step 2) |
| Site takes 30 seconds to answer after a quiet hour | free instance went to sleep | normal on free tiers |
| Images upload but show broken | uploads folder is not on the disk | `SUKURA_DATA_DIR` again — uploads live inside it |

---

## What to keep out of the repository

`.env` is not committed and should never be. Neither are API keys inside screenshots, chat messages
or issue comments.

## If a key leaks

A key that has been pasted into a chat, an email or a screenshot is spent. Treat it as public and
replace it before you use it anywhere. Each provider makes this quick:

| Provider | Where to revoke | What to do next |
| --- | --- | --- |
| Groq | console.groq.com → API Keys | delete the old key, create a new one, update `AI_LLM_CHAIN` |
| Resend | resend.com → API Keys | revoke the old key, create a new one, update `RESEND_API_KEY` |
| Render | dashboard.render.com → Account Settings → API Keys | revoke it; the dashboard does not need an API key to deploy |
| Paypack | merchant dashboard → Developers | rotate the client secret and the webhook secret |

Rotating costs nothing and takes a minute. A leaked key that is still live can spend your quota, send
mail from your domain, or — for a payment provider — move money. Never commit a key to fix a deploy;
put it in the host's environment variables, where it stays out of the repository.

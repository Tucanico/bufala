# Bufala

Web app that helps older people check whether a message (SMS or email) really comes from who it claims to be, or is a scam. Italian first, English second.

## Setup

Requirements: Node 24 and npm.

```bash
npm install
npm run dev
```

Secrets go in `.env.local` (ignored by git). Create it if it's missing:

```bash
MISTRAL_API_KEY=your-key-here
WEB_RISK_API_KEY=your-key-here
```

The Mistral key comes from the Tucanico organisation in the Mistral console (Admin Panel > API > API Keys). The Web Risk key (Google's list of dangerous sites) comes from the Google Cloud project, restricted to the Web Risk API, on a project with billing enabled (steps in `docs/link-checks.md`). Without it that check is skipped.

Open http://localhost:3000. Italian is served at `/` and English at `/en`. A browser that prefers another language is redirected to `/en`.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types, then `tsc --noEmit` |
| `npm test` | Unit tests (Vitest) |
| `npm run e2e` | Browser tests (Playwright): builds the app, then checks every page and answer at computer and phone size, in light and dark, including automatic accessibility checks (axe). Free: answers are faked, nothing goes to Mistral. Uses the installed Google Chrome |
| `npm run eval` | Run the made-up messages in `evals/` through Mistral and list mismatches. Paid: 165 calls, about €0.05 a run (`npm run eval -- -t held-` runs only some cases); needs the key in `.env.local`. Results also go to `evals/last-run.txt` |
| `npm run eval:import` | Turn the real emails saved as `.eml` in `evals/real/` (gitignored) into test cases in `evals/real/cases.json`, with your name and addresses replaced. `evals/real/private.json` lists your own addresses and anything else to hide, as `{ "me": [...], "replace": [...] }`; without "me", every recipient is taken for you. Free, nothing leaves the computer. Read the cases before running them |
| `npm run eval:real` | Run those cases through Mistral, like `npm run eval`. Paid: 3 calls per email. Results go to `evals/real/last-run.txt` |

## Deploying on Vercel


1. **Environment variables:** set `MISTRAL_API_KEY` (the Tucanico organisation's key) and `WEB_RISK_API_KEY` in the Vercel project (Settings > Environment Variables).
2. **Region:** the functions run in Frankfurt (`fra1` in `vercel.json`), which the privacy notice states. Pages and images are still served from Vercel's nearest location, as on any site.
3. **Limit on checks per visitor:** there are no accounts, so the Vercel Firewall counts checks per IP address. The code asks it with the rate limit ID `bufala-check` (`src/lib/check/rate-limit.ts`); the rule itself is set in the dashboard:
   - Project > **Firewall** > **Configure** > **+ New Rule**, named for example "Bufala checks".
   - **If:** `@vercel/firewall`, Rate limit ID `bufala-check`.
   - **Rate Limit:** **10 requests per 600 seconds** (10 minutes), fixed window, counted by IP (decided 2026-11-11: at most 60 checks an hour per IP, so families or care homes sharing one connection are rarely blocked). On Hobby and Pro the window can be at most 10 minutes. Then: **Too Many Requests (429)**.
   - **Save Rule**, then **Review Changes** and **Publish**: the rule does nothing until it is published.
   - Preview deployments also need "Protection Bypass for Automation" turned on.
4. **Hard ceiling on cost:** set a monthly spending limit for the API in the Tucanico organisation in Mistral (Admin Panel > Billing > Limits; it can cover the whole organisation or only Bufala's key). If the firewall rule is missing or unreachable, checks still go through (and the problem is logged), so this limit is what bounds the cost.

On this machine there is no Vercel Firewall: every check logs "Rate limit check failed" and goes ahead.

## Checks by email

Emails forwarded to controlla@bufala.app reach the Cloudflare Worker in `email-worker/`, which counts them, sends each to the app's private endpoint `/api/email-check` and replies with the answer (how it works: [docs/how-it-works.md](docs/how-it-works.md#checks-by-email)). Wrangler, Cloudflare's command line tool, runs with `npx`; nothing to install. In this order, so nothing runs half set up:

1. **A shared secret:** make one with `openssl rand -hex 32`. Keep it out of the repository.
2. **Vercel:** add `EMAIL_CHECK_SECRET` with that value (Production), then redeploy. Without it the endpoint answers 503 and no email is checked.
3. **The counters:** `npx wrangler@4.176.2 kv namespace create LIMITS`, and put the id it prints in `email-worker/wrangler.jsonc` in place of `PASTE_THE_KV_ID_HERE`. The id is not a secret.
4. **The Worker's secret:** `npx wrangler@4.176.2 secret put EMAIL_CHECK_SECRET -c email-worker/wrangler.jsonc`, with the same value.
5. **Deploy the Worker:** `npx wrangler@4.176.2 deploy -c email-worker/wrangler.jsonc`.
6. **The address:** Cloudflare dashboard > bufala.app > Email > Email Routing > Routing rules: controlla@bufala.app, action "Send to a Worker", `bufala-email`.

Limits (in `email-worker/src/limits.js`): 10 checks a day per sender, then one notice, then silence; 300 a day in total. Each check also costs three Mistral calls, under the same spending cap. The Worker's logs (Cloudflare dashboard > Workers > bufala-email > Logs) hold only error codes, never addresses or text.

### Alerts

The Worker emails the founder when email checks fail (counters, the app refusing or unreachable, a reply refused), and every hour it asks the app's `/api/health` (same secret) whether Mistral, Web Risk, the usage database and the WhatsApp token still answer, and whether Meta refused or couldn't deliver any WhatsApp reply in the last hour. At most one email a day for each problem. How it works: [docs/how-it-works.md](docs/how-it-works.md#alerts).

1. `npx wrangler@4.176.2 secret put ALERT_TO -c email-worker/wrangler.jsonc`, with the inbox info@bufala.app forwards to. On Cloudflare's free plan the Worker can only send to verified addresses (Email > Email Routing > Destination addresses), and that one already is.
2. Push the app (for `/api/health`), then deploy the Worker (step 5 above).
3. At the next full hour, "Bufala alerts are working" arrives, once ever. If not, look in spam, then in the Worker's logs.
4. **Better Stack** (free plan, outside Cloudflare), for what these emails can't say: a monitor of `https://bufala.app/` every 3 minutes (set up on 2026-12-30; IPv4 only, since bufala.app has no IPv6 address), and a heartbeat. For the heartbeat: Heartbeats > Create, expected every hour with a grace period of about 15 minutes, then copy its URL and run `npx wrangler@4.176.2 secret put HEARTBEAT_URL -c email-worker/wrangler.jsonc` after deploying the Worker. At the next full hour Better Stack shows it up.

Alerts come from avvisi@bufala.app; replies to it go nowhere. Each hourly check costs one Mistral call of a few tokens.

## Checks by WhatsApp

Bufala's own number, +39 353 449 0089 (`CHECK_WHATSAPP` in `src/lib/contact.ts`, shown on the home page, on Come funziona and in the answer card); until 2026-12-29 it was Meta's free test number, which answers at most 5 numbers you add. Messages to the number reach the app's `/api/whatsapp`, signed by Meta; the app answers Meta at once, then checks the message and replies on WhatsApp (how it works: [docs/how-it-works.md](docs/how-it-works.md#checks-by-whatsapp)). In this order:

1. **The tables for the limits:** `npx wrangler@4.176.2 d1 execute bufala-usage --remote --file usage/schema.sql`. It adds the WhatsApp tables to the usage database and leaves the existing ones as they are. Run it again whenever the file gains a table (on 2026-12-29: `whatsapp_failures` and `whatsapp_recent`, then the status tables below), before pushing the code that uses it.
2. **A long-lasting token:** the token on API Setup lasts a few hours. In Meta's Business settings (the Tucanico portfolio) > Users > System users: add one, assign it with full control the Bufala app, the WhatsApp account and its messaging account (Meta lists them apart), then Generate token for the Bufala app with the permissions `whatsapp_business_messaging` and `whatsapp_business_management`. A token made for "current WhatsApp accounts only" doesn't reach an account added later. A token set to expire stops the replies on that day; the hourly check (Alerts, above) emails within the hour.
3. **The app secret:** Meta for Developers > the Bufala app > App settings > Basic > App secret.
4. **A verify token:** make one with `openssl rand -hex 32`. It only proves to Meta, once, that the address is ours.
5. **Vercel** (Settings > Environment Variables, Production): `WHATSAPP_APP_SECRET` (step 3), `WHATSAPP_VERIFY_TOKEN` (step 4), `WHATSAPP_ACCESS_TOKEN` (step 2) and `WHATSAPP_PHONE_NUMBER_ID` (the number's ID on API Setup, not a secret); mark the first three Sensitive. Then redeploy. Without them the endpoint answers 503.
6. **The webhook:** the Bufala app > WhatsApp > Configuration: Callback URL `https://bufala.app/api/whatsapp`, the verify token from step 4, Verify and save. Then, under Webhook fields, subscribe to `messages`.
7. **Try it:** send the number a message (on a test number, only from a phone added as a recipient on API Setup).

**A new number** (as done on 2026-12-29; the number must not be on WhatsApp, and Meta sends it a code by SMS or call):

1. Add it on API Setup. Meta makes a new WhatsApp account and a messaging account for it, with nobody assigned.
2. In Business settings > Accounts, assign yourself and the system user, with full control, to both. Without it, registering fails with code 10 ("Application does not have permission") or "missing permissions".
3. Storage in Germany, before registering (it can't be switched on after): `POST https://graph.facebook.com/v27.0/<number ID>/settings` with `{"storage_configuration":{"status":"IN_COUNTRY_STORAGE_ENABLED","data_localization_region":"DE"}}`, then read it back with a GET.
4. Register: `POST .../<number ID>/register` with `{"messaging_product":"whatsapp","pin":"<6 digits>"}`. The PIN is the number's two-step verification PIN (the founder keeps it; asked again only to register again). Meta allows 10 tries in 72 hours.
5. Subscribe the app to the messaging account: `POST .../<messaging account ID>/subscribed_apps` (on the WhatsApp account itself Meta answers "not supported"). The test number's messaging account had it; the new one didn't.
6. A token that reaches the new account (step 2 above), then `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` on Vercel, a redeploy, and the new number in `CHECK_WHATSAPP`.

Limits (in `src/lib/whatsapp/limits.ts`): as by email, 10 checks a day per sender, then one notice, then silence; 300 a day in total. They are counted in the usage database, since every message comes from Meta's servers and the site's limit per IP can't tell people apart. Each check costs three Mistral calls, under the same spending limit. Replies were free on the test number; on Bufala's number Meta charges for replies past 1,000 a month. Vercel's logs hold only outcomes and status codes, never numbers or text.

## Usage numbers

For grant reports, the app counts checks per day, by channel (site, email or WhatsApp) and by colour, in a Cloudflare D1 database kept in the EU: no message, no address, no IP. Until the three variables below are set on Vercel, nothing is counted. How it works: [docs/how-it-works.md](docs/how-it-works.md#usage-numbers).

1. `npx wrangler@4.176.2 d1 create bufala-usage --jurisdiction eu`, and note the `database_id` it prints.
2. `npx wrangler@4.176.2 d1 execute bufala-usage --remote --file usage/schema.sql`, which creates the tables (the WhatsApp limits' too).
3. In Cloudflare: My Profile > API Tokens > Create Token > Create Custom Token, with the permission Account > D1 > Edit for Bufala's account only.
4. On Vercel (Settings > Environment Variables, Production): `USAGE_D1_ACCOUNT_ID` (the account ID, shown by `npx wrangler@4.176.2 whoami`), `USAGE_D1_DATABASE_ID` (from step 1) and `USAGE_D1_TOKEN` (from step 3, marked Sensitive). Then redeploy, since variables only reach new deployments.
5. Read the numbers with your own Cloudflare login: `npm run usage` gives each month, `npm run usage -- 2026-12` each day of a month.

## Status for the admin page

`GET /api/status` answers Bufala's state as JSON, for the founder's admin page, in the [format its apps share](https://github.com/Tucanico/tucanico-dev/blob/main/docs/status-format.md) (version 1): WhatsApp against its limits (`usage`: messages today against 300, replies this month against Meta's 1,000 free), then in `sections` the last hourly check, today's and this month's checks by channel and colour, the WhatsApp replies that failed in the last 24 hours and the problems the email Worker saw in the last 7 days, and the dates in `DEADLINES` (`src/lib/status.ts`, kept in step with TODO.md by hand). Counts, codes and times only. It reads the usage database and runs no probe, so it costs nothing to open; a part it can't read stays in its place with the level `unknown`. How it works: [docs/how-it-works.md](docs/how-it-works.md#status). In this order:

1. **The tables:** `npx wrangler@4.176.2 d1 execute bufala-usage --remote --file usage/schema.sql` (adds `whatsapp_replies`, `app_state` and `worker_problems`).
2. **A token of its own:** make one with `openssl rand -hex 32` and add it on Vercel as `STATUS_TOKEN` (Production, Sensitive), then redeploy. Not `EMAIL_CHECK_SECRET`: this one can only read. Without it the endpoint answers 503.
3. **Push the app.** The first hourly run after it fills the Health section.
4. **Deploy the Worker** (step 5 of Checks by email), which now has the usage database as a binding (`USAGE` in `email-worker/wrangler.jsonc`) to note its problems.
5. **Try it:** `read -rs STATUS_TOKEN && curl -s -H "Authorization: Bearer $STATUS_TOKEN" https://bufala.app/api/status`. The admin page sends the token from its server, never from code that runs in the browser.

## Translations

Every user-visible string lives in `messages/it.json` and `messages/en.json`. Both files must have the same keys; `npm test` and `npm run typecheck` fail otherwise.

The privacy notice and the disclaimer are longer texts, so they live as Markdown in `src/content/legal/` (`privacy.it.md`, `privacy.en.md`, `disclaimer.it.md`, `disclaimer.en.md`), editable without touching code. A point still to settle is written `**[DA CONFERMARE ...]**` (or `[TO CONFIRM ...]`, `[DATA]`, `[DATE]`): the page highlights it.

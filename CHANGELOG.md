# Changelog

## 2026-12-30 21:09 — docs(disclaimer): the Avvertenze say we aren't responsible for harm from the answers

The page said that the answers can be wrong and that the decision is the person's, but not who is responsible if someone relies on a wrong one. Two sentences, approved by the founder, now say that the service is free and provided as it is, and that we aren't responsible for harm from using the answers, as far as the law allows. They stay off the answers themselves, where what to do next matters more. A lawyer still has to check the page.

## 2026-12-30 21:04 — fix(copy): clearer Italian, and Bufala no longer says it never writes by email

The founder found "controlla per un'altra strada", in the "Sospetto" answer, meaningless. It now says who to ask: whoever the message claims to be from, without using its links or numbers. All the Italian was then read again, and the founder approved 14 fixes. Two corrected something untrue: Chi siamo and the Avvertenze said Bufala never contacts anyone by email and never asks for anything, but it replies by email and WhatsApp and asks for the message. They now say that it never writes first and never asks for money or codes. The rest are grammar and phrases that were clumsy or could be misread. The English follows where it had the same problem. The email and WhatsApp replies use the same texts, so they change too.

ec5020a

## 2026-12-30 20:55 — docs(privacy): the notice says the browser remembers the dark colours

The switch to dark keeps its choice in the browser's storage, which the notice didn't mention: it only described the language cookie. Two sentences under "Cookie" now say that the choice stays on the device until the person goes back to light, and isn't sent to Bufala. The founder approved the wording; the notice is dated 30 December 2026.

9061d9f

## 2026-12-30 20:51 — feat(design): the look of Tucanico TV in teal, a buffalo logo, and light for everyone

The founder wanted Bufala to look like part of the same family as Tucanico TV, in its own colour, and chose from examples in the browser. The logo is now a buffalo's face in a round teal badge, in the style of Tucanico's logos, in place of the B with horns: in the header, the browser tab, the app icons and the link preview. The pages have flat rounded boxes, see-through fields and one strong pill per box for the main button, in place of the warm gradients and shadows. Teal keeps clear of red and orange, which now appear only on the answers. The menu is beside the logo on a computer and tabs at the bottom on a phone, so the footer keeps only the two legal pages. On a computer the WhatsApp and email boxes are side by side, and the form and the answer share the width equally, with the answer's boxes in one column.

Bufala used to turn dark by itself on devices set to dark. Now everyone starts in light, and a switch in the header turns dark on; it is remembered in the browser only while it's on. The header stays in place while scrolling, so on a computer the page moves a little when an answer arrives with its top under it. The fonts, chosen for easy reading, and the text sizes stay about the same. The email replies are unchanged. The browser tests now try dark through the switch's setting, not the device's.

550d220

## 2026-12-30 11:20 — feat(status): the status endpoint answers in the format the founder's apps share

The admin page needed code of its own for each app's answer, and had to work out itself what was a problem. `GET /api/status` now follows the shared format, version 1 (`docs/status-format.md` in Tucanico/tucanico-dev): Bufala gives each part a level and the page only shows it. The doc leaves the limits to the app, and the founder approved these: the two WhatsApp limits are a warning from 80% and an error once reached; an hourly check silent for over 75 minutes is one error, while the services keep their last result; failed WhatsApp replies are one warning covering 24 hours; an email Worker problem is a warning for 24 hours, then stays listed without a level for the rest of the 7 days. Each problem appears once, so the failing services the Worker also notes are left out of its section, except `health:app`, which only the Worker can see. A part that can't be read is `unknown` in its place, in place of `null` plus `errors`. `deploy` also gives the commit message's first line. The admin page reads both formats, so the order of deploys doesn't matter; no table, token or Worker change.

0a63d04

## 2026-12-30 09:48 — feat(status): an alert email that can't be sent shows on the admin page

The Better Stack heartbeat stops when the Worker doesn't run, can't reach the app or can't send an alert. The admin page already sees the first two, as an old `health.checkedAt` in `/api/status`, but a failed send only went to the Worker's logs. `sendAlert` now notes it in `worker_problems` as `alert_failed`, with which alert and Cloudflare's code (or the error's name), so it shows under `workerProblems`. Needs a Worker redeploy.

639169c

## 2026-12-30 00:40 — feat(alerts): a heartbeat to Better Stack, so a silent Worker gets noticed

The Worker, its hourly cron and the alert emails all run on Cloudflare: if the cron stopped, or Cloudflare couldn't send the emails, nobody would hear of it. The founder set up a Better Stack monitor of the home page (every 3 minutes, IPv4 only, as bufala.app has no IPv6 address) and asked for a heartbeat. After the hourly check the Worker now calls `HEARTBEAT_URL`, a Worker secret, but only when the app answered `/api/health` and every alert it needed went out (`sendHeartbeat` in `email-worker/src/alerts.js`). So Better Stack emails when the Worker didn't run, the app couldn't be reached or an alert couldn't be sent, and stays quiet when a failing service's alert went out, so one problem isn't reported twice. The call carries nothing; until the secret is set it is skipped.

faf3882

## 2026-12-29 17:40 — feat(status): an endpoint for the admin page, with WhatsApp replies counted and the Worker's problems kept

The founder is building an admin page to see the state of several projects, and Bufala had nothing to give it. `GET /api/status` answers JSON with its own token, `STATUS_TOKEN`, separate from the Worker's secret so the page can only read: the last hourly check, today's and this month's checks by channel and colour, WhatsApp against its limits, the email Worker's problems of the last 7 days, and the deadlines also in TODO.md. It reads the usage database only, so opening the page probes nothing and costs no Mistral call; each part is read on its own and one that fails is `null` and named in `errors`. Two things it needed didn't exist. Replies: Meta gives 1,000 free a month, and `npm run usage` counts checks, not replies (notices are replies too), so each reply Meta accepts now adds one to a new table, `whatsapp_replies`, per Italian day (`countSentReply`; `failures.ts` became `replies.ts`, since it now holds both). The Worker's problems: it emailed the first of each kind a day and kept nothing, and when it couldn't reach the app the app couldn't know, so it now notes each one in `worker_problems` through a D1 binding (`USAGE`) before the email's once-a-day check, codes only, cut to 200 characters. `/api/health` saves its result in `app_state` each hour and deletes the Worker's problems after 31 days. The SQLite stand-in for the usage database moved to `tests/fake-d1.ts`, shared by three test files. Order: schema on D1, `STATUS_TOKEN` on Vercel, push, Worker redeploy.

2795747

## 2026-12-29 17:29 — docs(privacy): Mistral keeps no text longer than it needs to answer

Mistral support approved zero data retention for the Tucanico organisation today, the step the notice was waiting for before real users. For stateless calls, which are all Bufala makes (`/v1/chat/completions`, with a generally available model, not a Labs one), Mistral no longer keeps inputs or outputs beyond generating the answer. So the notice's two Mistral lines, which said Mistral may keep the text for a limited period for abuse monitoring, now say it doesn't keep it longer than needed to produce the analysis, in both languages; the founder approved the wording, and the date stays 29 December 2026. `docs/legal/privacy.md` records the approval and its limits (not stateful APIs, Vibe or Labs models), and the TODO's Mistral item keeps only the rate-limit check.

d6732b6

## 2026-12-29 17:18 — fix(whatsapp): a short question right after a check gets no how-to reply

People often forward a message and then write "è vero?", and the question got the "how to use Bufala" instructions right after the verdict, which reads as if the forward hadn't arrived; the founder asked to skip it. A text under 20 characters now gets no reply when the same person sent a message to check in the last five minutes (`FOLLOW_UP_MS` in `limits.ts`). The time is noted when the check starts, not when the answer goes out, since a check takes seconds and the question often arrives first. It is kept in a new table, `whatsapp_recent`, by the same keyed hash as the counters, and the hourly check deletes it once it's older than five minutes. The privacy notice says so, in a line the founder approved ("deleted within two hours", so it stays true if one hourly run fails). A longer question is still checked as a message. Notices other than the instructions are unchanged.

9df5fd3

## 2026-12-29 17:18 — feat(alerts): WhatsApp replies that don't arrive are reported every hour

A refused WhatsApp reply was only logged, and Vercel keeps logs for an hour, so the person got nothing and nobody knew; the clearest case is the month's 1,000 free replies running out with no payment method, after which Meta delivers nothing. Replies now count as failed in two ways: Meta refuses them when sent (`sendText` returns Meta's code, such as `http_400_code_131042`), or accepts them and later sends a "failed" status, which the webhook now reads (`failedReplies`) instead of ignoring. Each is counted per hour (UTC) and code in a new table, `whatsapp_failures`, with nothing about the person or the message (`src/lib/whatsapp/failures.ts`). The hourly check reads the failures since the start of the previous hour, so each is reported once, and the Worker sends "Bufala: some WhatsApp replies didn't arrive", explaining Meta's codes as read on its error-codes page on 2026-12-29. A database that can't be reached is left to the usage alert, so one problem doesn't send two emails. The hourly clean-up deletes the failures with the counters.

9df5fd3

## 2026-12-29 16:49 — feat(whatsapp): WhatsApp replies come in English when the person writes in English

The English pages now show the WhatsApp number, but every reply was in Italian; the founder asked for English replies too. A WhatsApp message carries no language setting and, unlike a forwarded email, no label from the person's own mail app, so `whatsappLanguage` (`src/lib/whatsapp/language.ts`) counts common words that are only English or only Italian: in the caption first, since the person wrote it, then in the message (after reading, for a screenshot). English when there are more English ones, Italian otherwise, so a greeting like "Hi" from the English page's button gets the English notice, and an Italian scam forwarded with no caption still gets Italian. Web and email addresses don't count. Notices sent before a screenshot is read use the caption or nothing (Italian). Unit tests for the choice and for English answers added.

2103028

## 2026-12-29 16:47 — fix(home): the paste box and Come funziona's steps are titled for SMS

WhatsApp messages are now forwarded to Bufala's number from the card above, so the founder agreed to title the rest for SMS: the paste box is "È un SMS? Incollalo qui:" ("Is it a text message? Paste it here:") and Come funziona's steps "Come controllare un SMS" ("How to check a text message").

2103028

## 2026-12-29 16:44 — feat(whatsapp): the WhatsApp number is on the site

Bufala's own WhatsApp number was registered today, with storage in Germany switched on before registering, and answered a test from the founder's phone. The founder asked for it on the site, first, since older people in Italy use WhatsApp more than email. The home page and Come funziona now open with a WhatsApp card (`forward-by-whatsapp.tsx`), then the email card, then the paste box. WhatsApp only forwards to a saved contact or a chat you already have, so the card's "Apri WhatsApp" button opens a chat with Bufala with a greeting already written (`wa.me`, `?text=Ciao`); once it's sent, Bufala is among the chats and its answer explains how to forward. The number shrinks a little on 320 px screens so it stays on one line inside the card. The answer card's line about forwarding next time names the number too, as a link to the chat (`result.byEmail` became `result.forwardNextTime`). The number is `CHECK_WHATSAPP` in `src/lib/contact.ts`, beside the email address. The README now covers setting up a new number (both new accounts assigned, storage before registering, the app subscribed to the messaging account), which took several tries today. Two browser tests added.

c2c3e8f

## 2026-12-29 11:54 — fix(whatsapp): old WhatsApp counters are deleted every hour

The privacy notice says a WhatsApp counter is deleted after the following day, but the old rows were only deleted on each day's first WhatsApp check, so after quiet days they stayed until the next message; the founder agreed to fix the code rather than the wording. The hourly call behind `/api/health` now also deletes the rows older than yesterday (Italian days) from both WhatsApp tables (`forgetOldDays` in `src/lib/whatsapp/limits.ts`), alongside its probes; the deletion at the day's first check is gone, since the hourly one covers it. A failed run is logged and the next hour tries again; the usage counts are never touched. Tested on a real SQLite database made from `usage/schema.sql`.

f415352

## 2026-12-29 11:49 — docs(privacy): the privacy notice covers messages on WhatsApp

The WhatsApp pilot works, and the notice has to say what happens to a message before anyone but the founder writes to the number. The founder approved the wording after Meta's pages were checked: WhatsApp Ireland Limited (the contracting party for EEA businesses, not Meta Platforms Ireland as first drafted) receives the messages and delivers the answers; messages pass through Meta's data centres, also outside the EU, and Meta may keep them up to 30 days; the profile name and number are replaced before the check; screenshots are downloaded and read without being stored; the limit of 10 a day per number is kept under a hash in the EU; the daily count includes WhatsApp. Both languages, dated 29 December 2026. `docs/legal/privacy.md` records Meta's pages and what stays open for the lawyer (whether WhatsApp's data processing terms apply; two Meta terms pages came back empty), and that the WhatsApp counters are deleted on each day's first check, so after quiet days they stay until the next message. The TODO's privacy item has the lawyer question, and the WhatsApp item no longer lists the setup and the notice.

f0e042a

## 2026-12-29 11:43 — feat(alerts): the hourly check covers the WhatsApp token

The reply token is a system user's token that can expire or be revoked, and then every message to the WhatsApp number would go unanswered with nobody told; the founder asked for an alert. The hourly check behind `/api/health` now reads the number's ID with that token (`GET /v27.0/<number ID>?fields=id`, nothing sent), and reports a refusal with Meta's own error code, since Meta's status alone says little: `http_400_code_190` for an expired token, code 0 for a revoked one, code 100 for a wrong number ID (Meta's error-codes page, read 2026-12-29). Its alert has its own subject, "Bufala: WhatsApp replies have stopped", says that the site and email checks still work, and says what to do for each code. The text lives in the Worker, so it needs a redeploy; until then a WhatsApp failure arrives with the general text. Without the WhatsApp variables the probe reports `not_set_up`, as the usage probe does.

7786b26

## 2026-12-29 10:51 — feat(whatsapp): messages to the WhatsApp number are checked and answered

The founder sees forwarding as Bufala's main feature and chose a WhatsApp pilot on Meta's free test number; the app and the number were set up today. `/api/whatsapp` is Meta's webhook: it answers Meta's address check with the verify token, takes only notifications signed with the app secret, answers Meta at once and checks afterwards with `after()`, since Meta sends again for up to 36 hours what isn't acknowledged. A text is checked as on the site; a screenshot is downloaded from Meta (only from Meta's own hosts, since the token goes with it), read by the site's reader and checked with its caption; other kinds of message get a short notice, and reactions and system notices get nothing, so nothing can answer itself. The sender's profile name and number are replaced before the check. The reply is the email reply's sections as one WhatsApp text with bold titles, in Italian, and every reply says how to reach a person (info@bufala.app), as Meta asks of automated chats; a test holds the longest answer under Meta's 4,096 characters. Limits as by email (10 a day per sender, then one notice, then silence; 300 a day), counted in two new tables of the usage database, since every message comes from Meta's servers and the site's limit per IP can't tell people apart; senders and message IDs are stored only as hashes, each message is answered once, and rows older than yesterday are deleted daily. If the counters can't be reached, nothing is checked. Someone with a WhatsApp username may come with Meta's user ID and no number, and is answered at the ID. WhatsApp checks are counted in the usage numbers as `whatsapp`. To share the answer's wording, `email-reply.ts` now exports its sections and disclaimer line, and `read-email.ts` its name and number replacements; the email replies are unchanged (their tests pass as before). Meta's pages were read on 2026-12-29: verification, signature, retries, the message and image shapes, media download, text sending (v27.0), and user IDs. Checked: unit tests on a real SQLite database for the limits, and the built app answering Meta's check and refusing unsigned posts. Not yet set up: the tables, the token, the variables and the webhook in Meta (README); the privacy notice doesn't cover WhatsApp yet.

04cf427

## 2026-12-28 10:48 — chore(mistral): Bufala uses the Tucanico organisation's key

The founder moved Bufala's Mistral key to the Tucanico organisation, which holds their small projects, rather than Bufala's own organisation (still on the Free plan, where API keys get no chat requests). Tucanico has pay-as-you-go on (prepaid credit), a spending limit and "use API calls to train" off, so Mistral's no-training rule now covers Bufala's checks. The new key replaces the previous one in Vercel and `.env.local`; the site uses it from its next deploy. Zero data retention and invoices are set per organisation, so they are shared with those projects, and grant reports can't take Bufala's costs from the invoices alone. The README now names the organisation and where the spending limit is set today (Admin Panel > Billing > Limits, from Mistral's docs read on 2026-12-28); the plan, the TODO and the privacy status page say the same. Still to do: zero data retention and the rate limits.

f24ff82

## 2026-12-24 15:14 — feat(brand): the icon is black and white

The founder chose black for the icon, after seeing it beside today's terracotta and five other colours in a browser tab, at 16 to 64 px and on a phone home screen (green and red were left out: on Bufala they mean "safe" and "scam"). The same B with horns is now white on #111111 in the favicon (`icon.svg` and `favicon.ico`), the iPhone icon, the three installed-app icons, the header logo, the manifest's `theme_color`, which colours the installed app's bar, and the share image shown under a link (its logo comes from `icon.svg`; its two chips now have black text). The PNG and ICO files were recoloured pixel by pixel, keeping each edge pixel's blend, so every icon keeps its exact shape and framing. The rest of the site keeps its colours, the brand token included. Checked at 1280, 390 and 320 px, light and dark, and the share image in Italian and English.

0e30376, 5723b52

## 2026-12-24 09:54 — feat(alerts): the hourly check covers the usage database

Counting fails silently by design, so a revoked token or a wrong ID would lose counts for grant reports without anyone noticing; the founder agreed to an alert. The hourly check behind `/api/health` now also reads one row of the counts (`SELECT 1 FROM checks LIMIT 1`, never a write), and reports `http_<status>`, `query_failed` (D1 reports a failed query inside a 200 answer), `timeout`, `unreachable` or `not_set_up`. Its alert has its own subject, "Bufala: checks aren't being counted", and says that checks still work, since the general text says they fail too; it lists what each code usually means. The query was run on the real database first (read-only). The new text lives in the Worker, so it needs a redeploy; until then a counting failure would arrive with the general text.

f262a2c

## 2026-12-24 09:37 — feat(usage): checks are counted per day, channel and colour, for grant reports

Grant reports need to say how many people Bufala helped, and nothing was counted. The founder chose usage numbers now and the "Was this answer right?" feedback later. Each check with an answer now adds one to a row for its day (Italian time), channel (site or email) and colour, in a Cloudflare D1 database created with the EU jurisdiction: Cloudflare already handles Bufala's email, D1 is free up to 100,000 writes a day, and it keeps rows until they're deleted, which a report covering a year needs. Vercel's own analytics has no custom events on Hobby, Cloudflare's analytics store keeps 3 months of sampled data, KV allows 1,000 writes a day, Plausible costs about $19 a month to split by colour, and Supabase would be a new provider whose free projects pause after a quiet week. No message, address, IP or time finer than the day is stored, and there are no cookies. Site checks are counted after the answer is sent, email checks before the reply goes back; a failed count never costs an answer. Nothing is counted until the founder creates the database and a D1-only token and sets three variables on Vercel (README). `npm run usage` reads the totals by month or by day. The queries were run against SQLite (D1's engine) before wiring them in; the report script itself runs only once the database exists. The privacy notice, approved by the founder, now says what is counted instead of "Non usiamo pubblicità, statistiche…": a line in the summary, an item in the data list, the Cloudflare line and a retention line ("finché serve per i resoconti a chi finanzia Bufala"), dated 24 December 2026.

01a1a63

## 2026-12-24 09:11 — feat(how-it-works): Come funziona puts forwarding an email first, as the home page does

The founder asked for Come funziona in the same order as the new home page. It now opens with the same card (`ForwardByEmail`, shared, so the two pages can't drift apart): the address and the three steps for forwarding an email. The four steps for pasting follow, retitled "Come controllare un SMS o un messaggio WhatsApp" ("How to check a text or a WhatsApp message"). The email line that closed those steps is gone with its texts, since the card says it first. Checked at 1280, 390 and 320 px.

357132f

## 2026-12-24 09:08 — feat(home): forwarding an email comes first on the home page

The founder sees checks by email as Bufala's main feature: a forwarded email carries the real address behind each link and the sender's address, which pasting the text loses. The home page now opens, under its title, with a card: "È un'email? Inoltrala a:", controlla@bufala.app in large type (one tap selects it all, and on a narrow phone it breaks after the "@", not inside "bufala.app"), three steps (open the email and tap «Inoltra», put this address as the recipient and send, the reply arrives by email a few seconds later) and a line saying screenshots of an SMS or a chat work too. The paste form follows, unchanged, under "È un SMS o un messaggio WhatsApp?", since those can't be forwarded as an email and pasting them loses nothing. The small email line under the trust chips, which the card repeats, is gone with its texts. On a phone the form now starts below the first screen. Checked at 1280, 390 and 320 px, light and dark, in Italian and English. Come funziona still lists pasting first; its order is a separate decision.

dfdc85a

## 2026-12-22 16:14 — docs(privacy): the notice says what the providers confirm, and covers screenshots by email

The privacy notice had sentences unconfirmed since November, so the providers' public pages were checked and the findings, with sources, written into `docs/legal/privacy.md`. Frankfurt is confirmed on the live site. Mistral's own pages give no period for keeping data for abuse monitoring ("30 days" appears only elsewhere), so the notice now says "per un periodo limitato". Bufala is on Vercel's Hobby plan, where request logs are kept one hour, which the notice now says. A sentence covers screenshots sent by email (read on our server like those uploaded on the site, never stored). Approved by the founder. Two findings are for the lawyer and in the TODO: Vercel's data processing agreement covers only Pro and Enterprise, so Hobby has none, and the Google company behind the Cloud billing account is to be checked. Mistral may train on data from free use, which makes moving Bufala's own Mistral organisation to pay-as-you-go with training off (TODO) more pressing.

3d796c4

## 2026-12-22 16:08 — feat(email): screenshots sent by email are read and checked

Scams often arrive as SMS or WhatsApp messages, which can't be forwarded as an email, so checks by email answered "nothing to check" to a screenshot. Now an email with no forwarded original but with images gets them read by the same server-side reader as the site's screenshots: JPEG, PNG or WebP up to 3 MB, at most the three largest (screenshots are bigger than logos and signature icons), in the order they were attached, held in memory only. Their text is checked with the person's own words ("è vero?"), as typed text next to a screenshot is on the site, and the person's address and name are replaced in it too. A forwarded email's own images (logos, banners) are not read. Images with no readable text and nothing else get a new notice, in both languages: "Non riusciamo a leggere il testo nell'immagine. Prova con uno screenshot più nitido (JPG o PNG), oppure incolla il testo su bufala.app." Tests use a stand-in reader, and one runs the real reader on a made-up SMS screenshot sent as an attachment. An email over 4 MB still gets the "too big" notice before reaching the app, which a large photo can exceed.

e40d3c9

## 2026-12-22 15:51 — feat(email): replies in English for people whose mail program is in English

Replies to forwarded emails were Italian only, as decided this morning, and the English site said so. Now each reply is in the language of the person's mail program, read from the first label it wrote on the forward: "From:", "Begin forwarded message:", "On … wrote:" or "Original Message" give English, "Da:", "Inizio messaggio inoltrato:", "Il giorno … ha scritto:" or "Messaggio originale" Italian. Gmail's "Forwarded message" line doesn't count, since Gmail writes it in English in every language (in Italian it writes "Da:" below it). Without a label (an original forwarded as an attachment, a retyped message) the reply is Italian, as is the notice for an email too big to reach the app. The limit notices follow the same language, and the English reply links to /en/disclaimer. The English site no longer says "in Italian for now". The texts are the site's own, already translated. The founder's real Hotmail forward still gets Italian; tests cover Gmail, Outlook and Apple Mail in both languages, and fail if the language is fixed to Italian.

4346905

## 2026-12-22 15:43 — revert(check): "Chiedi a un familiare" removed

The founder judged the button of 15:41 not useful for now, so it is gone from the answer card along with everything that only existed for it: its texts in both languages, the two-person icon, the link defanger (`defangLinks`) and their tests. The "Ask a family member" item is out of the TODO too. The answer card is back as it was in 1d47492.

c180790

## 2026-12-22 15:41 — feat(check): "Chiedi a un familiare" sends the message and the answer to someone you trust

An "Ask a family member" button was on the TODO for phase 2: older people often check with a son or daughter before acting, and an answer from Bufala is easier to pass on than to retell. Every answer card now has "Chiedi a un familiare" under the verdict, next to "Ascolta la risposta". It opens the phone's share menu (WhatsApp, SMS, email…) with "Mi è arrivato questo messaggio e Bufala (bufala.app) dice: «…». Mi aiuti a capire cosa fare?" and the message; a screenshot goes along as a photo. Where the browser has no share menu (Firefox, Chrome on Linux) WhatsApp opens with the same text, which then says the photo comes separately. Links in the message are defanged (no "https://", "[.]" for each dot in the site name) so the chat app shows no link to tap and fetches no preview from the scam's site. Everything happens on the person's phone: nothing passes through Bufala, so the privacy notice is unchanged. Checked at 1280, 390 and 320 px, light and dark, on all three verdicts.

b233572

## 2026-12-22 15:32 — fix(email): a signature below a Gmail or Apple Mail forward isn't checked

The TODO left Gmail and Apple Mail forwards untested, so tests now carry made-up forwards laid out as Gmail on the web and in its app, and Apple Mail on an iPhone and on a Mac write them (Gmail's marker stays "Forwarded message" on the web and is "Messaggio inoltrato" in the app). All of them were already read from the original's sender down, links and the person's name and address included, but the person's signature below the forward, where Gmail puts it by default, was checked with the original: their street and phone number went to Mistral, and a phone number could look like the scam's. Gmail keeps a forward inside a `gmail_quote` block and Apple Mail inside `<blockquote type="cite">`, so what follows the last of them is left out. When a forward line comes before the first such block, the block is a quote inside the original (an Outlook forward of a reply) and nothing is cut; a test shows that cutting there would lose the scam's link. The founder's real Hotmail forward is read exactly as before. Real forwards from Gmail and Apple Mail are still the proof.

1d47492

## 2026-12-22 15:04 — chore(deps): cross-spawn and Vite updated for npm audit

`npm audit` reported two critical findings, both in development tools: cross-spawn 7.0.6 (command injection on Windows, used by eslint) and Vite 8.3.6 (remote code execution when its development server is open to the network, used by Vitest). `npm audit fix` moved them to 7.1.2 and 8.4.5 within the ranges already allowed, with the packages they depend on; only the lock file changed and `npm audit` now finds nothing. Neither reached the site: Next builds without Vite, and cross-spawn runs only inside eslint.

61d03d2

## 2026-12-22 14:53 — feat(alerts): the founder hears by email when checks fail

Errors only sat in Vercel's logs, and email checks now run with no one watching: this morning mismatched copies of `EMAIL_CHECK_SECRET` silently left every forward unanswered, and only the founder's own tests showed it. The email Worker now emails the founder (`ALERT_TO`, a Worker secret, the inbox info@ forwards to, which Cloudflare's free plan allows as a verified address) when its counters fail, when the app refuses or can't be reached, and when a reply is refused. Every hour a cron trigger posts to a new private endpoint, `/api/health` (same secret, the check now shared in `src/lib/worker-secret.ts`), which probes Mistral with a one-token request and Web Risk with a lookup of bufala.app: a revoked key, credit running out or Google's free trial ending shows within the hour. At most one email a day per problem; the first run sends "Bufala alerts are working" once. Alerts carry only what failed and its code. Cloudflare's docs were read for the rules (verified destinations on the free plan, From and Message-ID required, 5 cron triggers, 10 ms CPU). Tested with a stand-in for Cloudflare's email sender; not yet run on Cloudflare.

254174a

## 2026-12-22 14:53 — chore(deps): typescript-eslint 8.77.0, without the minimatch override

typescript-eslint 8.77.0 asks for minimatch 11 itself, which the override in package.json forced until now; eslint-config-next accepts it (^8.56.0), so only the lock file changed and the override is gone. `npm audit` still reports cross-spawn (Windows only) and Vite's development server; neither came with this update.

254174a

## 2026-12-22 14:19 — feat(email): the site and the answer card give the address for checks by email

Checks by email work since today, but nothing on the site said so; the founder asked for the address on the site and in the answer card. The home page now has a line under the form ("Ti è arrivata un'email sospetta? Puoi anche inoltrarla a controlla@bufala.app: ti rispondiamo per email."), "Come funziona" one under the steps for checking a message, and the answer card one after the reminder ("La prossima volta, un'email sospetta puoi anche inoltrarla a controlla@bufala.app."). The address is bold and selected whole with one tap, to copy it. The English texts say the reply is in Italian for now. The card's line is not read aloud, like the disclaimer: an address is no use heard, and the read-aloud test wants the reminder to be the last thing said. Checked at 1280, 390 and 320 px in Italian and English; no sideways scroll.

4b64a68

## 2026-12-22 13:27 — fix(check): a genuine code that says how long it stays valid stays 🟠

The 12:55 run left two made-up cases failing, and the founder asked to fix both. Telling the model that a code's validity ("valid for a few minutes") isn't urgency and that a role or department isn't a company name fixed the first for the made-up codes but not the second, and two borderline real emails (a Verisure ad and a dating spam) then came back ⚪ in 2 of 3 runs. Both prompt lines were dropped, so the model reads messages exactly as in 0d505e8. Instead `decideVerdict` keeps a code plus urgency at 🟠 when the message asks for nothing; asking for anything, or a third sign, still gives 🔴. Codes from Italian generic senders ("Servizio Clienti", "Area Riservata") stay 🟠 for now, as the founder decided: those two cases now accept 🟠 or 🔴, and still fail at ⚪.

Paid runs (about €0.20 over both rounds): made-up set 61 of 61, with two new cases written after the first run (a Poste code that "expires in 5 minutes", 🟠; an "Area Riservata" code); real set 42 of 42, the recovery-code email 🔴 in all three runs, the genuine email ⚪, four emails wavering between 🟠 and 🔴 and none towards ⚪. The 12:55 entry no longer says that no case changed colour between runs: the script that counted it read the wrong column.

6923a88

## 2026-12-22 12:55 — feat(check): a code that names no company or service is a sign of a scam

A forwarded "Recovery Code 706991043" from "CloudDev" came back 🟠: under the 2026-11-07 rule a shown code is one ordinary sign, because a genuine code SMS looks the same. The founder pointed out that this one plainly isn't from a real provider, and what gives it away is that it never says which service or account the code is for, while genuine code messages always name their service. A new model sign, `code_from_unknown_service` ("Contiene un codice, ma non dice per quale servizio: chi ti manda un codice vero dice sempre chi è."), counts as strong, so 🔴 on its own; codes from a named company stay 🟠. The prompt defines it (with "Account Service" and "Security Team" as generic names, not the real sender) and gains an eighth made-up example. The sender's domain is six years old, so a domain-age rule wouldn't have caught it, and a rule based on our organisation list would have turned genuine codes from unlisted services red.

Paid runs (about €0.10): the real set, with the email rebuilt from the founder's forward as its 42nd case expecting 🔴, passed 42 of 42, that case 🔴 in all three runs. The made-up set passed 57 of 59, all 55 earlier cases included. Two new held-out cases fail: "Servizio Clienti: ecco il codice monouso…" stays 🟠, because the model took the generic "Servizio Clienti" for a named sender, and a genuine Iliad code turned 🔴, because the model read "Valido 10 minuti" as urgency and two signs make 🔴, which the old rules would have done too.

0d505e8

## 2026-12-22 12:46 — fix(email): Hotmail forwards are read from the original down

The first real forwards from Hotmail showed that Bufala didn't recognise Hotmail's forward block: its HTML puts a line break after each `<br>`, which leaves blank lines between "Da:", "Inviato:", "A:" and "Oggetto:", and the check only looked four lines down for "Oggetto:". It then fell back to the whole email, so a note or signature above the forward would have been checked too, and the subject appeared twice. Now only lines with text count. A test built like a real Hotmail forward (made-up names, a note and a signature above it) fails without the fix; the founder's real Hotmail forward now reads from "Da:" down. The founder's forwards and Bufala's replies are kept in `evals/real/forwarded/`, which git ignores.

122c057

## 2026-12-22 11:56 — docs(privacy): the notice covers checks by email

The founder approved the lines on emails forwarded to controlla@bufala.app, now that the Worker is deployed for the founder's own tests. Both notices now say that a forwarder's address is used only to reply; that the whole forwarded email is handled; how it is checked (Cloudflare passes it to our server, the forwarder's address and name are replaced, nothing is stored); that the per-sender limit rests on legitimate interest; that Cloudflare also receives and answers these emails; and that the daily counter lasts two days at Cloudflare under a code derived from the address. `docs/legal/privacy.md` lists what is unconfirmed (whether Cloudflare keeps the emails or replies, its activity log) and what the lawyer should look at. The date stays 22 December 2026. Checked at 1280, 390 and 320 px in Italian and English; no sideways scroll.

e1eeb45

## 2026-12-22 11:43 — feat(email): checks by email at controlla@bufala.app, built and not yet live

Phase 2's first part: people forward a suspicious email to controlla@bufala.app and get Bufala's answer back by email, which works on any phone and provider with nothing to install. Decided by the founder today: that address, replies in Italian only at first, at most 10 checks a day per sender and 300 a day in total, screenshots in emails later. A test Worker that only answered "ricevuto" showed that Cloudflare's free `message.reply()` reaches a Hotmail address (DMARC passed), so no paid email service is needed.

A Cloudflare Email Worker (`email-worker/`) keeps the daily counters in Cloudflare KV, under a keyed hash of the sender's address that expires after two days, skips a repeated delivery of the same email, and posts the raw email to a private endpoint, `/api/email-check`, guarded by a secret shared with Vercel (`EMAIL_CHECK_SECRET`). The app answers only senders Cloudflare vouches for (DMARC), never auto-replies or bounces, finds the original inside a Gmail, Outlook, Apple Mail or attached forward, replaces the forwarder's address and name, checks it like a pasted message up to 20,000 characters, and writes the answer card's wording as plain text and HTML. The email reader moved from `evals/email-case.ts` into `src/lib/email/read-email.ts` (same output on all 41 real cases), and the card's wording helpers into `src/lib/check/answer-text.ts`, shared by card and email. postal-mime is now a runtime dependency. Nothing is live: the privacy notice's lines on forwarded emails wait for the founder's OK, and the setup is in the README. Tested with made-up forwards in four formats (unit), the endpoint's guards and the Worker's limits with a fake KV; the card looks unchanged at 1280, 390 and 320 px.

1e3bd18

## 2026-12-22 11:20 — chore(data): Amazon's verify@amazon.it confirmed on its own page

The founder opened Amazon's "Identifying a scam" page in a browser (amazon.it refuses automated reading) and confirmed verify@amazon.it, the address "Cosa fare" has shown since 10:27, which until now rested only on news reports. Amazon's review note says so, and the hand-check item is gone from TODO.md.

2fd1093

## 2026-12-22 11:13 — docs(privacy): the notice names Cloudflare, which forwards info@bufala.app

Emails written to info@bufala.app now pass through Cloudflare Email Routing, and the notice's own rule is that every outside service is listed. Both notices now list "Cloudflare Inc. (Stati Uniti), che riceve le email scritte a info@bufala.app e le inoltra alla casella di posta del titolare", asked for by the founder; the date stays 22 December 2026. Whether Cloudflare keeps anything along the way is unchecked, so the text doesn't say. For the lawyer, `docs/legal/privacy.md` now lists Cloudflare's data processing agreement and US transfer basis, and what the notice must say about people who write in (what the founder's inbox keeps, how long, on what basis). Checked at 1280, 390 and 320 px in Italian and English; no sideways scroll.

0b59843

## 2026-12-22 11:08 — chore(contact): info@bufala.app is the contact address

The founder bought bufala.app today, with its DNS on Cloudflare, and connected it to Vercel: bufala.app serves the app and www.bufala.app redirects to it (308). The contact address moves from the founder's own (tech@jacopolombardo.com, decided 2026-11-11 until the domain existed) to info@bufala.app, which Cloudflare Email Routing forwards for free to the founder's inbox; a test email arrived before the switch, so the app never shows an address that bounces. Replies still go out from that inbox. Changed in `src/lib/contact.ts` (the "Chi siamo" page) and twice in each privacy notice, whose date is now 22 December 2026. Checked at 1280, 390 and 320 px in Italian and English; no sideways scroll.

991c263

## 2026-12-22 10:27 — feat(check): a message about Amazon says where to forward an email

Amazon replies to a forwarded email to say whether it really sent it. "Cosa fare" for a message about Amazon now adds, under the usual advice: "Se è un'email, puoi inoltrarla a verify@amazon.it: Amazon ti risponde se l'ha mandata davvero. Oppure apri tu l'app Amazon e guarda nel Centro messaggi: se il messaggio non c'è, non è di Amazon." The address is a new fact on the organisation (`verifyAddress`), shown only from a reviewed entry, like the phone numbers: a wrong address would send someone's email to a stranger. Other organisations can get one later with a shorter, general sentence.

The address was not read on Amazon's own page, which refuses automated reading. Italian news reports from early December give verify@amazon.it, while Amazon's US news gives verify@amazon.com; the founder decided to use the Italian one today, and a TODO item asks for a hand check of the amazon.it page. The Centro messaggi sentence rests on Amazon's rule already reviewed on 2026-11-24 ("Se l'email non appare nel Centro Messaggi, significa che non è stata inviata da Amazon"). Seen at 1280, 390 and 320 px in Italian and English; no sideways scroll.

ddb3442

## 2026-12-10 16:35 — test(eval): real-email case names hide your details too

Each case's name was made from the email's file name, which is usually the subject and can hold your address or name ("{you@…}, congratulazioni!"). The texts were already cleaned, but the names weren't, so a name could carry them into `cases.json` and `last-run.txt`. The converter now makes the name itself, after the same replacements as the text (`email-case.ts`). A name that held nothing personal stays the same, so verdicts edited by hand are kept.

The paid run of all 41 real emails, the same day: 41 of 41 as expected. The one genuine email is ⚪ on all three answers, and the three with a disguised link are 🔴 with the new sign. 5 cases gave different colours across their three answers; 4 of them were also split in the first check of these emails earlier today.

7f1fb22

## 2026-12-10 16:27 — feat(check): a link that hides its address gives 🔴

Three of 34 real emails checked today hid their link behind a name and an @: `http://hotmail.it@861087794/…` looks like Hotmail but opens 51.83.40.50, because a browser skips what comes before the @ and reads the number (decimal, hex or octal) as a server address. The app already found the real address, but nothing counted the trick, and one of the three came out only 🟠. Our own code (`facts.ts`) now adds a new sign, "disguised link", for a link with a name before its @ or a bare number address, and it gives 🔴 on its own (decided today). An @ later in a link (`medium.com/@name`) doesn't count, nor does a home router's address such as 192.168.1.1, which genuine set-up help uses. None of the 55 made-up test messages contains such a link, so their results can't change. Seen at 1280, 390 and 320 px in Italian and English; no sideways scroll.

The 34 emails, 33 unwanted and one genuine (a reply to a data request), joined the real test set in `evals/real/` (gitignored), now 41 cases. The importer crashed on them: it built each file's address as a URL, which reads "%" in a subject ("-60% sul tuo…") as the start of an escape code. File names are now encoded first. One email kept the name of one already there, with different contents, so it is saved with "(2)".

d961882

## 2026-12-03 09:41 — chore(data): Fideuram and ING reviewed

Approved by Jacopo Lombardo after both entries' facts were checked on the banks' own pages the same day (entry 09:27). A Fideuram message now shows 800.099.300 (gratis da fisso e cellulare) and 800.825.099 (per bloccare la carta); an ING message shows 800 717 273 (servizio clienti) and 800 822 056 (per bloccare la carta). Links to fideuram.it, bancafideuram.it or ing.it, and calls to their listed numbers, no longer count as warning signs. Two choices recorded on Fideuram's entry: its five SMS sender names stay as its page lists them, generic "La Tua Banca" and "Gruppo ISP" included, since a sender name never lowers a warning on its own; and the six numbers it says it calls from stay listed, unshown. All 33 organisations are reviewed.

4df85d2

## 2026-12-03 09:27 — chore(data): Fideuram and ING added as organisations 32 and 33

Asked for by the founder (with Intesa Sanpaolo, which was already in the list since the first batch). Both entries' facts were collected by research agents from the banks' own sites and checked again on the four source pages each, the same day. Fideuram (the Intesa Sanpaolo group's private-banking bank, with its own numbers and security pages): fideuram.it and bancafideuram.it, 800.099.300 shown as "gratis da fisso e cellulare" and 800.825.099 for blocking cards, the six numbers it says it calls from, its five SMS sender names and six "never asks" sentences. ING: ing.it, 800 717 273 shown as "servizio clienti" (the page says "da fisso" but not that it is free) and 800 822 056 for blocking cards, the number for prospects stored as printed ("39 02 999 67 921", without the plus), and seven sentences, including that its SMS never contain links. "ing" is three letters, so it matches a site name only as a whole part: tests check that ing-login.com is caught while ingresso.it, homebanking.it, shopping.com and arancio.it are left alone, and that "banking" in a message doesn't count. Both are unreviewed until approved. No test message names either bank, so the paid sets can't change.

67c7d75

## 2026-11-24 17:12 — chore(data): a WindTre message also shows its anti-fraud line

Decided today: 800.900.134, WindTre's own toll-free line for fraud, is shown next to 159. "Cosa fare" for a suspicious WindTre message now reads "Chiama WindTre ai numeri ufficiali 159 (gratis) o 800.900.134 (numero verde)…". Seen at 320 px; no sideways scroll at 390 or 1280.

33632f4

## 2026-11-24 17:10 — chore(data): WindTre's last gap closed

Jacopo opened the two notices listed on WindTre's "WINDTRE Informa" page and pasted them. "Informati e Sicuri" gives a toll-free line for all customers, 800.900.134, for SIMs or contracts they didn't ask for and for phishing: it is listed, recognised but not shown. The same notice says the SMS about "punti in scadenza" that seem to come from WINDTRE are not its own: quoted as a rule. Neither notice names an SMS sender or has a "never asks" sentence. The "Pagina di Sicurezza" notice says WindTre sends a one-time code by SMS when a customer buys a paid extra service and asks for it, so a WindTre SMS with a code can be genuine: noted on the entry. With this, no reviewed organisation has a page left to read by hand, and that item is out of the TODO.

3a90e09

## 2026-11-24 17:04 — fix(check): a phone number with a dot or dash after +39 is recognised

UniCredit prints its numbers from abroad as "+39.02.33408973". The number finder allowed only a space between the country code and the first digit, so with a dot or dash there the code couldn't attach, and the rest was refused as the tail of a longer number: the whole number was missed. A genuine message quoting such a number was then never matched to its organisation, so "asks you to call a number" couldn't be lifted. The pattern in `phones.ts` now allows a space, dot or dash after +39 or 0039. Tests: both written forms are found, "+39.99%" is not a number, and UniCredit's own form now counts as its official number. No test message, made-up or real, contains such a number, so the paid sets can't change.

2ffcf26

## 2026-11-24 17:01 — chore(data): three gaps in reviewed organisations closed from pages read by hand

Four reviewed entries had facts our tools couldn't read; Jacopo opened the pages in a browser and pasted them. Edison: the contacts page now gives a number for mobiles, 02 8251 8251, shown as "da cellulare" next to 800 031 141 (still "servizio clienti": the page doesn't say it is free); 800 441 999 is for services, Risolve and policies; the condominium line is added; business lines are left out. Banca Mediolanum: its five card-block numbers are added, unshown (800 822 056 and +39 02 608 437 68 for debit cards; Nexi's 800 15 16 16, +39 02 349 800 20 and 1 800 4736 896 for credit cards). The copied text ended two of them with a footnote mark ("…800 201", "…8962"); the trailing digit was dropped after comparing with the same Nexi lines on UniCredit's page. A2A: the page still doesn't publish the address of its payment platform, so that gap is closed as "not published" and such reminders stay 🔴 unless their link is on a listed domain. WindTre: its page on unwanted calls and SMS has nothing to quote (no sender name, no "never asks" sentence); two notices on its "WINDTRE Informa" page are still to read, and are what the TODO keeps. Mooney's contacts page is a form with no phone number, so it shows none. A test checks that the new numbers count as official. Found on the way, not fixed: a number written with a dot right after +39 ("+39.02.86814900", as UniCredit prints its abroad numbers) isn't recognised as a phone number in a message.

60a7db5

## 2026-11-24 16:24 — chore(data): all 31 organisations reviewed

Approved by Jacopo Lombardo after the 16:20 hand check: UniCredit, Amazon, UPS and PayPal, and Mooney with its sites only (no number is shown until its customer number is confirmed on mooney.it). Their own links and numbers no longer count as warning signs; UniCredit shows 800.57.57.57 and UPS shows 800 877 877 and +39 02 30 30 30 39. The paid test set ran once after it (each of the 55 made-up messages 3 times): 55 of 55 as expected for the first time. The UPS tracking message, 🟠 until now because UPS wasn't reviewed, is ⚪ in 3 of 3 runs: the rule from 2026-11-12 that drops the model's verdict when our checks disprove its only sign works with the real model. The crypto-investment message was 🔴 twice and 🟠 once, both accepted, as on 2026-11-20. The TODO keeps only the gaps left in reviewed entries and the six-month re-check.

93a5ae2

## 2026-11-24 16:20 — chore(data): UniCredit, Amazon, UPS and PayPal read by hand, their entries updated

These sites refuse automated reading, so on 2026-11-20 nothing in their entries could be checked again. Jacopo opened their pages in a browser and pasted the text, and each fact was compared with it. UniCredit: every number and sentence matched; added the abroad numbers for Private Banking, buddy cards and digital wallets, the "never asks you to make transfers to keep your money safe" line, and the rule on its emails (your name, your branch, never asks for data or codes). Business and corporate lines, and block numbers of cards other companies issue, are left out. Amazon: the three domains, the absence of a phone number and the meaning of its four rules are confirmed; the pages showed in English, so the Italian wording stays as read on 2026-11-07. UPS had only a domain: it now has 800 877 877 (shown as "numero verde") and +39 02 30 30 30 39 (shown without a label), two more lines, and two rules, including that UPS doesn't ask for payment or personal data by email, post, phone or fax. PayPal had only a domain: it now has three rules (its messages always carry your name and surname; not even customer service should ask for account data, passwords or codes; contact it only through its Contatti page). Its contact page prints no phone number. Mooney's security guide has nothing to quote, and its customer number is still unconfirmed; its group site was read again and links to its three other sites. None of the five is reviewed yet: that waits for approval.

552ae36

## 2026-11-24 15:15 — chore(data): BNL reviewed

Approved by Jacopo Lombardo after its facts were checked on bnl.it the same day (entry 13:49). A message about BNL now shows 060.060 as "servizio clienti", and links to bnl.it, infobnl.it or bnlmail.com and calls to its listed numbers no longer count as warning signs. 26 of 31 organisations are reviewed.

454cd3f

## 2026-11-24 13:49 — feat(check): words in disguised letters give 🔴, BNL is organisation 31, and the email converter shows what a phone shows

The first real phishing emails (`evals/real/`, 2026-11-24) showed three things.

A BNL phishing email wrote "ВNL-Confermа dі sіcurezzа" with Cyrillic letters that look Latin, a trick to pose as a brand while slipping past filters. Our own code now finds a word that mixes Latin letters with Cyrillic or Greek ones (`facts.ts`) and adds a new sign, "letters from another alphabet", which gives 🔴 on its own (decided today: in an Italian message it is almost never innocent). Words wholly in another alphabet, accented letters and emoji don't count; none of the 55 made-up test messages contains such letters, so their results can't change. Name matching folds Cyrillic and Greek capitals too (`links.ts`): before, "В" became "в" in lower case and no longer looked like "b", so "ВNL" wasn't BNL.

BNL wasn't among the organisations. Its entry (`bnl`, a bank) has bnl.it, the two domains its emails come from (infobnl.it, bnlmail.com), five customer numbers with 060.060 shown as "servizio clienti", and five "never asks" sentences, all from bnl.it and checked again on the two source pages today. It is not reviewed yet, so it adds warnings but shows no number. A test checks that the real email's subject is recognised as BNL and gets the new sign.

The email converter (`evals/email-case.ts`) now: takes your own addresses from `private.json` ("me"), since one email's recipient was the scammer's decoy and two had you only as a hidden copy; counts the app's 4,000-character cut on visible text only, so long tracking links no longer push the message out; and leaves out what a phone wouldn't show. Two first attempts at that were wrong and caught on the real emails: dropping every inline-hidden block also dropped a phone-only "Rispondi" button and profile cards that a `@media (max-width: 600px)` rule shows, and `font-size:0` turned out to be a layout trick, not hiding. It now applies the general and narrow-screen style rules, a narrow-screen rule deciding first, so it keeps the phone layout, drops the computer copy and the inbox preview lines, and ignores `mso-hide:all` (desktop Outlook only). With those fixes, the paid run of the 7 real emails (21 calls) gave 7 of 7 as expected: 🔴 for the BNL email, the three casino offers and the decoy dating email, 🔴 in 2 of 3 runs for one dating email, 🟠 for the other. Also: the developer doc lists the two test files added on 2026-11-20 and 2026-11-24 for the converter and read-aloud.

279fa23

## 2026-11-24 13:15 — chore(site): "Come funziona" mentions "Ascolta la risposta"

Nothing on the page said the button exists. Step 4 of "Come controllare un messaggio" now ends "Se preferisci ascoltarla, premi «Ascolta la risposta»" (in English, "If you'd rather hear it, press “Listen to the answer”"). Seen at 1280 and 320 px; no sideways scroll at 390.

1923549

## 2026-11-24 12:59 — feat(result): "Ascolta la risposta" reads the answer out loud

Made MVP on 2026-11-20, for people who find small text hard to read. A button under the answer's explanation reads the whole answer in screen order: the meter, title and explanation, what not to do, why, what to do, what to do if you already acted, and the reminder. It leaves out Google's credit links and the disclaimer line. The text is taken from the answer on screen (`textContent`, not `innerText`, which applies CSS: the meter's capitals would be spelled out by some voices), one part at a time because some phones cut long texts off, with phone numbers read digit by digit in their groups ("8 0 0, 1 0 7, 1 0 7"), a little slower than normal. It uses the browser's own speech (`speechSynthesis`), so there is no new service and no cost. It only uses voices that run on the device: desktop Chrome's "Google" voices work online, so they are never picked, and with no local voice for the language the button isn't shown. On Android, Chrome marks every voice as local (`tts_android.cc` passes no online flag), so the phone's voice service decides. The privacy notice now says so, in a paragraph approved on 2026-11-24 (dated 24 November 2026). It stops when another message is checked or the page is left. Tested with a stand-in voice (order, what's left out, stop, end, hidden with only online voices) and seen at 1280, 390 and 320 px, light and dark at 320; how the real voices sound is in TO_TEST.md. Also: "Read aloud" is out of the TODO.

c965ad7

## 2026-11-20 11:30 — fix(install): Chrome's install offer is kept even when it comes before the app listens

Chrome sends its install offer once per page load, and the app only listens once its code has run, after the load event (20 to 50 ms later, about 200 ms with the CPU slowed six times). On a slow phone the offer could come first and be lost, and the "Aggiungi Bufala alla schermata Home" button would never show. Whether real Chrome sends it that early wasn't measured: it never sends one in the automated browser. A small inline script in the page head (`install-offer.ts`, placed by the layout) now catches the offer before anything else runs, and `install-hint.tsx` picks it up when it starts. The browser test now makes its offer at DOMContentLoaded, when the head script has run but the app's code hasn't, instead of repeating the offer until the button shows (the 11:12 workaround). That way it checks exactly this case: it failed 6 of 6 with the pick-up line taken out, and passed 100 of 100 with it, 8 at a time. The TODO's script-policy item now notes that such a policy must allow this inline script.

3c1651a

## 2026-11-20 11:12 — test(e2e): the install-button test no longer races the app

It failed about once per full `npm run e2e` run. The cause, reproduced: the app starts listening for Chrome's install offer only after the page's load event (20 to 50 ms later, about 200 ms with the CPU slowed six times), and the test made its fake offer right at load, so on a busy machine the offer sometimes came first and was lost (2 of 40 runs, 8 in parallel). The test now repeats the offer until the button shows: 100 of 100 under the same load, and the full suite passes. Not known: whether real Chrome can send its offer that early on a slow phone. It never sent one in the automated browser, so that wasn't measured.

375e7bc

## 2026-11-20 10:55 — feat(evals): real phishing emails as test cases

The made-up messages show how Bufala does on what we imagined; real phishing shows what actually arrives. `npm run eval:import` turns emails saved as `.eml` in `evals/real/` (gitignored) into cases in `evals/real/cases.json`: a "Da:" and an "Oggetto:" line, then the HTML body (what the person sees; a plain-text part can say something else) with the real address after each link's text, cut at 4,000 characters like a paste. The recipient's addresses (also %-encoded or in base64 inside links), full name, first name, surname and address user name become "Mario Rossi" stand-ins, and anything listed in `evals/real/private.json` (a phone number in any spacing, a street) becomes "[privato]"; Mistral still only gets redact()'s output. Each case expects 🟠 or 🔴, and importing again keeps verdicts edited by hand. `npm run eval:real` runs them like `npm run eval`, with results in `evals/real/last-run.txt`. Emails are read with postal-mime 4.2.0 (pinned, no dependencies of its own). It leaves the text empty for an HTML-only email and doesn't export its converter, so a small one here does that, including common named characters such as &egrave; and &euro;. tsconfig now allows `.ts` in import paths, so Node runs the script without a build step. Tested on a made-up email (unit test) and end to end with no model calls (`EVAL_RUNS=0`). Also: the Agenzia delle Entrate fake-domains reminder is gone from the TODO, since its list is complete as of today and look-alike names and Google's blocklist already catch new fakes.

2845e51

## 2026-11-20 10:18 — chore(data): Fineco reviewed, and the paid test set run after the review

Fineco waited on two decisions, both taken today: links to fineco.mobi count as official (Fineco's security page says its own SMS links always start with "Fineco.mobi/"), and 800.52.52.52 keeps "gratis da telefono fisso", because 800 numbers are free for the caller, though no live Fineco page says so any more. That makes 25 of 30 reviewed. Also recorded on the entry: "intesa" stays a brand word for Intesa Sanpaolo although it is an ordinary word, because scammers use it often. The paid test set ran once after the review (each of the 55 messages 3 times): 54 of 55 as expected, the same as before; the one off is still the UPS tracking message, which needs UPS reviewed. The crypto-investment message was 🔴 twice and 🟠 once, both accepted. Also: the plan no longer says the organisations await review.

e468ec4

## 2026-11-20 10:03 — chore(data): 24 of the 30 organisations reviewed, and the legal texts approved

Until now no organisation was reviewed: no official number was shown, a link to an organisation's own site or a call to its own number still counted as a warning sign, and genuine payment requests (DHL, GLS, Telepass, A2A) were 🔴. Every source page was read again on 2026-11-20 and each fact compared with it; 24 entries now carry `reviewed` (Jacopo Lombardo, 2026-11-20). Fixed along the way: Enel's SMS sender, first two rules and domains are on the scams page's SMS and email sub-pages, not the main page (sources moved, wording confirmed); Fastweb's 146 had a purpose its page doesn't give; Telepass's customer line was said to cover device theft or loss, which its page doesn't say; DHL's 199 number lost per-minute costs the help page doesn't show (still labelled "a pagamento"); Fineco's 800 number pointed at a page that is now gone. Not reviewed: UniCredit, Amazon, UPS, PayPal and Mooney, whose sites refuse automated reading (to check by hand), and Fineco, waiting on two decisions. The privacy notice and the disclaimer are approved by the founder; their texts didn't change, and the lawyer's check is still open. `npm run eval` was not run (it is paid), so the effect on the test messages is not measured yet.

04f7027

## 2026-11-20 09:31 — chore: one shared card-title style, and device checks in TO_TEST.md

The "Come funziona" page had copied the answer screen's card-title style; both now use one `card-title` class next to `card` in `globals.css`, so the two pages can't drift apart. Checked against a build of the previous version: all 24 screenshots (start screen, how-it-works in both languages and about page; computer, 390px and 320px; light and dark) are identical byte for byte, and so are the card titles' computed styles. The real-phone check (install, share, the "Come funziona" steps) moved from TODO.md to a new TO_TEST.md, which holds the checks that need a real device. Also, in 5f5a16e: a local SESSION.md (gitignored, loaded by a new CLAUDE.md) keeps the open threads of the work in progress.

fb13339

## 2026-11-13 10:30 — chore(evals): the toll-pass message no longer expects "threat"

The fix for it was dropped (see the entry below), so `npm run eval` kept listing that message as a mismatch on every run. Its "threat" expectation is removed, with a comment saying why, so the list shows only real problems; it must still come out 🔴. Also: the developer doc's "Not built yet" section is gone, since the link checks, phone checks and organisation list it named are all built.

10e2971

## 2026-11-13 10:23 — chore(site): links to "Come funziona" from the start screen and the about page

The new page was reachable only from the footer, which a first-time visitor rarely reaches before checking a message: the start screen now links to it under the "Gratis, senza account" line. The about page's "Come funziona" card repeated what the page says at length, so it is now one sentence and a link. Also: OCR was confirmed on the deployed site (a made-up screenshot gave its 🔴 answer), so that TODO bullet is gone, with the firewall and spending-cap bullet (both set up); the developer doc's numbers are current (seven examples, 55 test messages, 165 calls). The toll-pass message's missing "threat" reason is left as it is: the answer is 🔴 either way and the two reasons shown would not change.

56fd78f

## 2026-11-13 10:18 — feat(site): a "Come funziona" page, with how to put Bufala on the phone

Until now the only explanation of Bufala was one paragraph on the about page, and installing was explained only by a one-line hint that shows on iPhone. The new page (`/come-funziona`, `/en/how-it-works`, linked from the footer and in the sitemap) is written for the older person who sets Bufala up alone: how to check a message in four steps, the three answers (the start screen's own legend, reused), what Bufala checks and that it never opens a link, how to add it to the home screen on Android with Chrome and on iPhone with Safari, sharing a message to it on Android, what happens to the message, and why the answer is never "safe". Its privacy sentences repeat the privacy notice and add nothing to it. The phone steps come from Chrome's and Safari's documentation and were not tried on real phones (in the TODO). Also: the TODO's estimate of a model call is now about 2,000 tokens, scaled from the instructions having grown 7% since it was written, not measured.

a349927

## 2026-11-12 18:25 — fix(check): the locker pickup message is ⚪ in every run

The wording change in the 18:12 entry left the locker pickup message ⚪ in only 2 runs of 3. Two more changes to the model's instructions. The "asks for a code" definition ended with "not when it only shows a code: report that as shows_code", which sent every code on show to that sign; it now says "a one-time or verification code". And a seventh example, a restaurant booking with "Codice prenotazione: R4471", answers "no signs": a different kind of code from the held-out locker message, so that case still tests the pattern and not the example. Measured with one paid run: 53 of 55 as expected, the locker message ⚪ in 3 of 3, the bank and WhatsApp code messages still "shows a code" in 3 of 3, and no case changed colour. Three runs are a small sample, so "steady" means in this run. The two left are the UPS tracking message (🟠 until UPS is reviewed) and the toll-pass one (🔴 as it should be, but "threat" isn't reported). The two cases that got no result last time (Mistral 503) were run again on the earlier wording: 🔴 in 3 of 3. Also: the colour table in `docs/how-it-works.md` now lists Google's dangerous link among the signs that give 🔴 alone.

722a3c0

## 2026-11-12 18:16 — feat(check): a short link that is.gd switched off is a warning sign

is.gd's lookup, which we already ask where a link leads, also says when it has switched a link off ("disabled. It may have been used abusively or in violation of our terms"). That now adds "Il servizio che ha creato il link accorciato lo ha disattivato: lo fa con i link usati per truffe o altri abusi", which is 🔴 on its own. It counts only when both is.gd's error number (2) and the word "disabled" match, so a change on is.gd's side can lose the warning but never invent one; a link that doesn't exist (error 1) adds nothing. It is the same request as before, so nothing new leaves the server. bit.ly's page isn't read for this. Tried live on 2026-11-12: `is.gd/example` answered "disabled", a made-up code answered "doesn't exist", and a link made for the test (to example.com) gave its destination in 109 ms, which also confirms the is.gd lookup that had only unit tests.

71ac864

## 2026-11-12 18:12 — fix(check): a pickup code is not a "code shown", and a reviewed organisation's own link can give ⚪

From the paid test set, run after the three Agenzia delle Entrate messages were added (51 of 55 as expected, the three new ones 🔴 in every run): two genuine messages got 🟠. First, a locker pickup ("Codice di ritiro: 5521") was read as "shows a code" in 2 runs of 3. The model's instructions now say that sign is a one-time or verification code that confirms a login, a payment or a new device, and not a code for collecting a parcel or an order, nor a booking, order or tracking number. Measured with one more paid run: the locker message is ⚪ in 2 runs of 3, so better but not steady yet; the bank and WhatsApp code messages keep the sign in 3 of 3. In that run two cases (`bank-remote-app`, `crypto-investment`) gave no result because Mistral answered 503; both were 🔴 in 3 of 3 the run before. Second, a UPS tracking message ("Puoi seguire la consegna su ups.com") stays 🟠 because UPS isn't reviewed, but the review alone would not have been enough: the model's own "suspicious" kept the answer at 🟠 even after our code removed its "open a link" sign. Now, when our checks disproved every sign the model reported and the message asks for nothing beyond using that link or number, the model's verdict is dropped too. A message that also asks for a reply keeps it, so a real link added to a scam can't switch the model's judgement off. This changes nothing until an organisation is reviewed, so its effect with the real model is still to measure (in the TODO).

71ac864

## 2026-11-12 14:45 — chore(site): a round of small improvements

From a look around the project. "Chi siamo" now says, like the privacy notice, that for sites we don't know we ask the domain registry, Google and (for bit.ly and is.gd links) the shortener. The "Le tre risposte possibili" card shows on phones too, under the form, so ⚪ is explained before the first check wherever people are. The functions' region is in the code (`vercel.json`: Frankfurt), and the privacy notice says messages are checked there. The paid test set gained three made-up messages with sites Agenzia delle Entrate lists as fake (the other outside checks can't be tried on made-up addresses; they have unit tests). The link preview is drawn in the site's heading font (Lexend ExtraBold, a 105 KB file under the Open Font License). The screenshot button and preview moved out of the form into their own component, now with a browser test. New: `robots.txt` and a sitemap listing every page in both languages. The README no longer says "not deployed yet".

d4b4bc3

## 2026-11-12 10:13 — docs(legal): the privacy notice reads as final, dated 12 November 2026

At the founder's request, every "[DA CONFERMARE]" point is out of the privacy notice, in both languages, and it carries the date. Where a point stood for a fact, the text now says what is known (Mistral may keep data up to 30 days for abuse monitoring, as it does without zero data retention; Vercel keeps request logs for a limited period) and leaves out what isn't confirmed (the EU region, the transfer basis, which Google company provides Web Risk). The unconfirmed sentences are listed in `docs/legal/privacy.md` for the founder's and the lawyer's check.

79fb687

## 2026-11-12 10:00 — feat(check): Google's list of dangerous sites

Links to sites we know nothing about (at most three) are now checked against Google's Web Risk, its list of phishing, malware and unwanted-software sites. A match adds "Secondo Google il link porta probabilmente a un sito pericoloso…", which is 🔴 on its own. Only the Lookup API is used, free for the first 100,000 lookups a month; never the Update API, whose use would make every lookup cost $50 per 1,000. A link goes to Google without what follows "?" or "#", where personal codes usually sit, and never the message. Google's conditions for showing its results are followed: hedged wording, "Advisory provided by Google" linking to its advisory, a learn-more link for each kind of threat (antiphishing.org, Google Search Central, Google's Unwanted Software Policy), answers used only while still valid, and the disclaimer now says the list can be wrong either way. The privacy notice names Google, with the Google company and transfer basis to confirm. The check is off without `WEB_RISK_API_KEY`; tested live with the key: Google's test malware and phishing pages were detected and a normal site came back clean. The Google Cloud project is on the free trial until about 2027-02-10, so upgrading it is in the TODO. Also: a link ending a sentence no longer keeps its full stop or comma when the full link is needed.

f6990dd

## 2026-11-12 09:36 — feat(app): Bufala on the home screen and in Android's share menu, and short links looked up

Bufala can now be installed from the browser ("Aggiungi a schermata Home"): its own icon, full screen, no app store or account. Under the form, a button "Aggiungi Bufala alla schermata Home" appears when Chrome offers installing on a touch screen, and on iPhone Safari a line explains its Share button. On Android an installed Bufala appears in the share menu: long-press a suspicious SMS or WhatsApp message, "Condividi", "Bufala", and it opens with the message in the box and checks it at once, with no copy-paste; the message is then taken out of the address so a reload doesn't check it again. iPhone doesn't allow websites in that menu. Icons: 192 and 512 px, a "maskable" one Android can crop to its own shape, and a 180 px one for iPhone. Also: bit.ly and is.gd links are now looked up through the shorteners' own previews (bit.ly's info page, is.gd's lookup service), never opening the destination, and the destination is checked like any link in the message (look-alike, declared fake, domain age). Other shorteners, or these two when they don't answer, keep only the "shortened link" warning. The privacy notice names Bitly and is.gd. Installing and sharing still need a try on real phones (in the TODO).

a7601e0

## 2026-11-12 09:13 — feat(check): sites created days ago are a warning sign

A site registered under 30 days ago is a strong scam sign, since real banks' and companies' sites have existed for years. For each linked site we know nothing about (not official, not a shortener or look-alike, at most three), the server now asks its domain registry for the registration date, through IANA's list of registry servers, at the same time as the model, so it adds no waiting (273 ms in a live test). A new site adds "Il link porta a un sito creato da pochi giorni": 🟠 alone, 🔴 with any other sign. Only the site name is sent, never the message or the full link; a failed or slow lookup counts as "not new", so it can never break an answer. Sites ending in .it are skipped: Registro .it has no RDAP service yet. The privacy notice says so, in both languages. Also: the "Bozza" banner on the legal pages is gone (the open points stay highlighted), and the steps to set up Google Web Risk are in `docs/link-checks.md`.

c22206c

## 2026-11-11 16:19 — feat(data): 30 organisations, and Agenzia delle Entrate's own list of fake domains

Seven more organisations, researched from their own sites on 2026-11-11, all awaiting review like the rest: Banca Mediolanum, Fineco, Satispay, Iren, Edison Energia, Sorgenia and Mooney. Mooney's sites refuse automated reading, so its entry has only domains for now; what couldn't be read is in each entry's notes and in the TODO. Agenzia delle Entrate publishes the domains used for phishing against it: those 63 (from its page and its 2026 notices) are now a new `knownFakeDomains` list, and a link to one or to a subdomain counts as a look-alike of Agenzia delle Entrate even without its name in it ("avenzstr.click"). Nothing leaves our server. The other outside link checks (shortened links, domain age, blocklists) were researched; each needs a decision, set out with sources in `docs/link-checks.md`.

526cde7

## 2026-11-11 16:19 — feat(site): privacy and disclaimer pages, a link preview, and browser tests

The privacy notice and the disclaimer are on the site (`/privacy` and `/avvertenze`, `/en/privacy` and `/en/disclaimer`), linked from every footer, and every answer ends with "Bufala ti aiuta a riconoscere i segnali di truffa, ma non può garantire che un messaggio sia sicuro. Leggi le avvertenze". The texts are the drafts as written, now Markdown files in `src/content/legal/` that can be edited without code; every open "[DA CONFERMARE]" point is highlighted and a "Bozza" banner shows until none is left. A shared link now gets a preview picture (logo, the opening question, "Gratis · Senza account"), one per language; its address skips the language redirect, which preview fetchers don't reliably follow. `npm run e2e` runs browser tests (Playwright) of every page and every 🔴 🟠 ⚪ answer at computer and phone size, light and dark, with automatic accessibility checks (axe): no problems found. Answers are faked, so the tests cost nothing. Axe can't judge text on a gradient, so the answer cards were measured by hand: white on the light end of the orange card was 4.4:1, now 4.9:1.

526cde7

## 2026-11-11 15:51 — fix(form): errors appear where they can be seen

Errors such as "paste a message first" appeared under the reassurance chips, below the bottom edge of an 800 px laptop screen or of a phone where the person had just scrolled to the button, so they went unseen. They now appear inside the form card, right under the button, and the page scrolls just enough to show them (smoothly, or instantly for anyone who asked their device for less motion). Measured: fully on screen at 1280 x 800 and 390 x 844. The answer's scroll on phones, checked with a real answer, stops the verdict card 20 px from the top of the screen.

d7b6d82

## 2026-11-11 15:43 — feat(design): the answer comes into view on phones, and a legend on computers

On a phone the answer appears below the form, out of sight, so the page now scrolls to it when it arrives (instantly instead of smoothly for anyone who asked their device for less motion). On a computer, before the first check, the place beside the form shows "Le tre risposte possibili": the three colours with their icons and a line each, ⚪ worded as "no signs, but not safe". Before, the form sat in a centred column and jumped left when the answer arrived. Errors now sit under the form in their own live region, so the legend stays where it is. Below 1024 px nothing changes before a check. Also fixed: between 640 and 1024 px an answer made the form and the answer as wide as the page.

02a459b

## 2026-11-11 15:40 — feat(design): a new look, dark mode and a paste button

The site looked like a plain form. It now has a warm, rounded look: cards on a soft cream background, the logo in the header, and two fonts chosen for reading, Lexend for headings and Atkinson Hyperlegible (designed for low vision) for text. next/font downloads them at build time and serves them from our own domain, so visitors never contact Google. The answer opens with a coloured card (red, orange, or grey for ⚪, never green) with its own icon and a risk meter: three bars "Rischio alto", two "Rischio medio", none and "Nessun segnale trovato" for ⚪, so it never reads as "safe". Under 🔴 and 🟠 come three tiles, "Non aprire link · Non chiamare numeri · Non rispondere", then "Perché" with an icon for each reason, "Cosa fare", and the "already acted" steps. On a computer the answer sits beside the form, which stays in view; on a phone it stays below the form. Dark mode follows the device's setting, with a dark background, a warm glow and an orange main button. New: an "Incolla" button that pastes from the clipboard (shown only where the browser supports it; a refusal or an empty clipboard explains the long-press way), and three chips under the form: "Gratis · Senza account · Non salviamo il messaggio". "Chi siamo", the 404 and the error page use the same cards and buttons. Checked with one real check per colour at 1280, 390 and 320 px, in light and dark; the paste button was tested allowed, empty and refused.

95dd3c3

## 2026-11-11 14:45 — feat(site): who runs Bufala, a contact email, and what to do if you already acted

"Chi siamo" / "About us" now says "Bufala è un progetto di Tucanico" and gives tech@jacopolombardo.com as a tappable email link, in place of the placeholders. The address lives in one place, `src/lib/contact.ts`, so it can change to a bufala.app address once the domain and free forwarding exist; the privacy draft uses the same address. On a 320 px screen the address, one long word, pushed the page sideways (332 px wide); it now wraps. Under every 🔴 and 🟠 answer a new box, "Hai già cliccato, pagato o dato un codice?", gives three steps: call your bank and block cards and account, change the passwords you may have typed, report it to the Polizia Postale (commissariatodips.it, checked as its site) or any police or Carabinieri station. It isn't shown under ⚪, where there is nothing to have fallen for. Seen on screen after one real check: at 320 px "commissariatodips.it" ran out of the box, so the box's text now wraps too.

b269692, 40f4d34

## 2026-11-11 14:31 — feat(site): who we are, Italian error pages, security headers, "check another message"

Four gaps found before launch. A "Chi siamo" / "About us" page (`/chi-siamo`, `/en/about`), because an anti-scam site with no visible owner can look like a scam itself: what Bufala is, that it's free and will never ask for money or codes, that it's independent, how it works, plus who runs it and a contact email still marked to complete. A footer links the pages, and the language switch now stays on the page you're on. Unknown addresses showed Next.js's default English 404; a catch-all route now shows our own "Pagina non trovata" / "Page not found" inside the normal layout, and unexpected crashes get a localised error page with "Riprova". The site sent no security headers; it now forbids being framed by other sites (where a fake page around it could fake its answers), stops content-type guessing, trims the referrer, turns off camera, microphone and location, and asks for HTTPS only. A full script policy is left for later, because with Next.js it needs per-request nonces and turns off static rendering. After an answer, a "Controlla un altro messaggio" button clears the text, screenshot and answer and puts the cursor back in the text box. Also: the Chrome extension and mail add-ons, and six post-launch items, added to the TODO.

bb496e0

## 2026-11-11 14:09 — feat(brand): a favicon

The site showed the browser's blank icon in tabs and bookmarks. The new icon is a bold cream "B" with two small buffalo horns on a rounded square in the brand's brick red, readable at 16 px on light and dark tabs. `src/app/icon.svg` serves modern browsers and `src/app/favicon.ico` (16, 32 and 48 px, rendered from the same SVG) the rest; Next.js links both on every page. The B is drawn as a path, because a favicon can't rely on fonts, and the SVG's comment avoids double hyphens, which XML forbids (the first version didn't render because of one).

45e911a

## 2026-11-11 13:59 — fix(deploy): ship the OCR engine on Vercel

Vercel only ships the files Next.js's build trace finds, and the trace missed what screenshot reading needs at runtime: tesseract.js starts its worker from a file path and picks one of six WebAssembly engine builds by CPU, so the worker's code and `tesseract.js-core` were left out. On Vercel every screenshot would have failed; pasted text was unaffected. Reproduced locally with a standalone build, which ships only traced files: uploading a screenshot crashed the worker with "Cannot find module '..'". `outputFileTracingIncludes` in `next.config.ts` now ships tesseract.js's full dependency tree (12 packages, about 49 MB) and `ocr-data/`; with it, the same standalone build read the screenshot and reached the Mistral step. Still to confirm on the real deployment: one screenshot, and that the Italian home page loads (the local standalone server looped on `/`, the normal one doesn't).

082fcb1

## 2026-11-11 12:58 — docs: the visitor limit is 10 checks per 10 minutes

The founder chose 10 checks per 10 minutes per IP (at most 60 an hour), so families or care homes sharing one connection are rarely blocked, at a worst case of about €0.06 an hour per IP. It is set in the Vercel Firewall rule, not in the code: the README's deployment steps, the privacy draft and the TODO now give the numbers.

bc3e8bc

## 2026-11-11 12:51 — feat(check): a per-visitor limit through the Vercel Firewall

Every check costs Mistral credit, and with no accounts (decided 2026-11-11) the only thing to count by is the IP address. Before anything that costs, the check asks the Vercel Firewall through `@vercel/firewall` (rate limit ID `bufala-check`) and, when over the limit, answers "Hai fatto molti controlli in poco tempo" instead. Vercel keeps the counters; we never see or store the IP. It fails open: if the firewall can't be reached or the rule is missing, the check goes ahead and the problem is logged, so a misconfiguration can't lock everyone out, and the Mistral spending cap is the hard ceiling. On Hobby and Pro a rule's window is at most 10 minutes, so the founder's "20 per hour" becomes a per-10-minutes number set in the dashboard. The README has the deployment steps. It can only really be tested on Vercel; here the empty-form path was checked in the built app (the limiter logs and lets it through).

792239b

## 2026-11-11 12:43 — feat(data): 11 more organisations, SDA under Poste

The list grows from 12 to 23, again with every fact from the organisation's own site, its source and date, and notes for the review: GLS, UPS, PayPal, WindTre, Iliad, Fastweb, Nexi, BPER Banca, Banco BPM, Hera and A2A Energia. SDA Express Courier joins the Poste entry, because since 2019 its consumer courier service is part of Poste Italiane and sda.it sends people to poste.it, so an "SDA" message gets Poste's parcels number. UPS and PayPal refused automated reading, so they have only their main domain for now, enough to catch look-alikes and to stop real links counting as fakes; WindTre is partial for the same reason. GLS and A2A say they do ask for payment by message, so they join DHL and Telepass under the genuine-payment rule once reviewed. Iliad's brand word only matches a whole part of a site name, because "iliad" is also the start of "iliade" (a bookshop's site would otherwise get 🔴). Three new number labels (free, to block your card, customer service), and numbers printed as "( +39) …" are now recognised.

1d70f2c

## 2026-11-11 12:40 — docs(legal): draft privacy notice and disclaimer, Italian and English

Bufala needs both before launch, and neither should go on the site unapproved. `docs/legal/privacy.md` describes what the code does today (no accounts, messages not stored, screenshots read in memory, IBANs, card numbers and email names hidden before Mistral, three calls per check, a session cookie for the language) and marks everything about Vercel, Mistral and the controller as to confirm. `docs/legal/disclaimer.md` has a one-line notice for under every answer and a full page, including what to do if someone already clicked, paid or gave a code. Both end with what to confirm and where they would go on the site.

26c0358

## 2026-11-11 12:15 — feat(i18n): a link to switch between Italian and English

The site was in Italian and English, but a person could only get the other language by typing `/en` or having a browser set to it. A link at the top right now leads to the other language, written in that language ("English" on the Italian page, "Italiano" on the English one), so someone who can't read the current page still recognises it. It is the first thing the Tab key reaches, the page's `lang` attribute follows the switch, and the choice sticks until the browser is closed (next-intl's language cookie is a session cookie): an English-language browser that picks Italiano stays on Italian for the rest of the session. Checked in the browser at 1280, 390 and 320 px.

5285c73

## 2026-11-07 14:38 — feat(check): two labelled official numbers, and genuine payment requests get 🟠

From the founder's first review decisions. "What to do" can now give two official numbers, each with a label, because for several organisations the free number only works from a landline: INPS 803 164 (free from a landline) or 06 164 164 (from a mobile), Agenzia delle Entrate 800.90.96.96 or 06.97617689, TIM 119 or 187, Poste one line for accounts and cards and one for parcels. DHL's 199 line is shown marked "a pagamento". Intesa Sanpaolo's older FAQ card-loss numbers are deleted, and dhl.it stays as covered by DHL's rule on national domains. DHL (customs duties) and Telepass (unpaid amounts) say on their own sites that they do ask for payment by message, so for a reviewed entry a payment request whose links all go to its own site is now at most 🟠, with a line telling people to check on the site before paying; a look-alike link or any other high-risk sign still gives 🔴. Nothing is reviewed yet, so none of this shows until review.

8639e2b

## 2026-11-07 14:26 — feat(check): our own link and phone checks, and 12 organisations from their official sites

The model can only guess whether a link or number belongs to who the message claims; our own code can check. A link or email domain that borrows a known organisation's brand without being its official site is now a high-risk sign (🔴), with look-alike letters folded first (`amaz0n`, Cyrillic letters through punycode, `rn` for `m`), and its reason names who it imitates. Shortened links add a warning, and so do premium-rate numbers from AGCOM's numbering plan (892 to 899; 6-digit ones only after a calling word, so one-time codes don't count). The organisation a message is about is recognised from its name, links or numbers, and replaces the model's guess of the sender type. 12 organisations (Poste Italiane, Intesa Sanpaolo, UniCredit, Telepass, INPS, Agenzia delle Entrate, Enel Energia, TIM, Vodafone, BRT, DHL, Amazon) were researched on their own sites, every fact with its source page and date, plus notes on anything unclear. None is reviewed yet: until a person reviews an entry it can add warnings but never remove one, and its phone number is never shown; once reviewed, its official links and numbers lift the matching warning and "What to do" gives its official number. Tests check every source is on the organisation's own site, that the real list catches scam-style sites and leaves real sites and ordinary words alone, and that our checks add no warning to any normal test-set message.

99fa483

## 2026-11-07 13:57 — feat(check): ask the model three times and go with the majority

The test set judges by a majority of three runs, but the app made a single call, so the occasional flips the tests saw (normal messages turning 🟠, once 🔴) reached people. Each check now makes three calls in parallel and goes with the majority colour, or 🟠 when there is none; reasons and sender come from the answers that reached that colour. One or two failed calls no longer make the check fail. It costs about €0.001 a check and takes no longer than before (1.8 s for the bank test message). The test set combines its runs with the same code, and has 12 new "held-" messages written after the prompt's examples and unlike them: 10 of 12 as expected. The code pattern and all five new scams carry over. A real UPS tracking link on `ups.com` gets 🟠 every time, because the model can't know the domain is official (added to the link-check TODO), and a toll-pass scam was rightly 🔴 without its penalty counting as a threat.

62c6ba1

## 2026-11-07 13:04 — fix(check): examples in the prompt, and only our rules can give 🔴

Reworded definitions kept fixing one case and breaking another: the model labels by topic (a parcel, a code) more than by definition. Three identical test runs also disagreed (10 of 40 cases changed signs, 3 changed colour), so a single run couldn't judge a change. Now the prompt ends with six made-up example messages and the exact answer we want, three of them normal messages that look alarming. The definitions describe intent ("call this number" means to fix a problem, not an appointment line; keeping a code private is not secrecy). The model's own verdict can raise the answer only to 🟠, because it called a genuine bank code SMS a scam on its own. The test set now runs each case 3 times and judges by majority, retries when the rate limit is hit, and writes its table to `evals/last-run.txt`. Result: 40 of 40 by majority. Two normal messages are unstable: a doctor's reminder (one 🟠 in three) and a parcel notice (one 🔴 in three).

f716ff4

## 2026-11-07 12:54 — fix(check): a code SMS is suspicious, and three warning signs are sharper

From the first test run. A genuine code SMS can't be called safe: we can't know whether the person started the operation, and an unexpected code means someone may be using their account or a scammer is about to ask for it. A new ordinary sign, "shows a code", gives it 🟠 with its own reason. The refund sign now covers money the reader is told they are owed, and passwords and credentials count only as codes, no longer also as personal data. The test report now shows the signs found and the model's own verdict. Result: 38 of 40. Still wrong: the code SMS comes out 🔴, because the model reads "don't give it to anyone" as asking for the code and as secrecy, and its own verdict is "scam"; and a doctor's reminder with a cancellation number gets 🟠 for "call this number".

17ea10f

## 2026-11-07 12:44 — test(eval): measure the model's answers on 40 made-up messages

The unit tests prove our own code but not what the model answers, and the model's labels can flip on small changes in a message (the same parcel scam got two different sender types from two screenshots). `npm run eval` runs 40 made-up messages through the real Mistral call: 26 scams across banks, Poste, couriers, family, public bodies, utilities and prizes, 3 messages that try to instruct the model, and 11 normal ones. Each case lists the verdicts that count as right and the signs that must be found. It is paid (about €0.01 a run), reads the key from `.env.local`, and is never part of `npm test`. First run: 37 of 40 as expected. The only wrong verdict was a false alarm: a genuine bank code SMS got 🔴. Two scams were rightly 🔴 but missed a required sign (an INPS refund, SPID credentials).

2cb20b1

## 2026-11-07 12:23 — feat(check): check a screenshot of the message

People can now upload a screenshot instead of, or as well as, pasting the text. The browser shrinks it to a 1600px JPEG, and our server reads the text with tesseract.js (Italian and English) and runs it through the same redaction, model call and answer as pasted text. The image itself never reaches Mistral, so other notifications, contact names and numbers on the screen are not sent anywhere, and it is not stored. An image with too little readable text stops with its own message before any paid call. The language files live in `ocr-data/` because tesseract.js 7.0.0 cannot load languages passed as data. Tested on five made-up screenshots (SMS and chat, light and dark, a blurred photo of a screen): 93 to 100% of words read, under half a second per image, all three end-to-end checks answered 🔴. Two follow-ups from those checks: the "asks for a code" sign now also covers typing in a code that will arrive by SMS (the prize scam asked for one and the model missed it), and a prize or refund now ranks above being rushed among the reasons shown.

461e837

## 2026-11-07 11:21 — feat(check): check a pasted message with Mistral Small and show the answer

The home page now takes a pasted message and answers 🔴 very likely a scam, 🟠 suspicious or ⚪ no warning signs found, with up to two reasons, a safe next step for the kind of sender (warnings only) and the standing reminder about money and codes. Mistral Small (`mistral-small-2603`, pinned) only returns codes from fixed lists through a strict JSON schema, and every word people read is ours, in Italian and English, so a scam message cannot write its own answer. The code decides the colour from the warning signs; the model's verdict can only make it stricter. Before the call, IBANs, card numbers and email addresses are hidden and links are cut to their site name. The message goes in as quoted data that cannot close its own block, nothing is stored, and errors are logged without message text. Checked end to end with five made-up messages, including one that tells the model it is safe.

470f98b, 2a55b6c

## 2026-11-07 10:18 — chore(setup): create the Next.js project with Italian and English

Starting point for the Bufala MVP. Next.js 16 (App Router, Cache Components, Tailwind 4), next-intl with Italian at `/` and English at `/en`, a placeholder home page with a 20px base font for older readers, ESLint, a type check that also checks translation keys, and Vitest tests that keep both locales in step. `@types/node` moved from 20 to 24 to match the Node runtime and to satisfy Vitest 5. An npm override gives typescript-eslint minimatch 11.0.5 instead of 10.x, which has a denial-of-service advisory (GHSA-g3hv-75wg-m249) with no fixed 10.x release; `npm audit fix --force` would instead have downgraded eslint-config-next to the Next 15 version. typescript-eslint only calls the plain `minimatch()` function, which 11 keeps. `.env.local` holds `MISTRAL_API_KEY`, server-only. No scam checks and no AI calls yet.

f75bfd7, c48fcab

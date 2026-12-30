# How a check works

For developers. Last updated 2026-12-22. The product reasons behind these choices are in [plan.md](plan.md).

## The path of a message

0. **The visitor limit** ([rate-limit.ts](../src/lib/check/rate-limit.ts)). Before anything else, the Server Action asks the Vercel Firewall whether this IP has made too many checks (the rule and its numbers are in the dashboard, see the README). If the firewall can't be reached or the rule is missing, the check goes ahead and the problem is logged.
1. **Input** ([check-form.tsx](../src/app/[locale]/check-form.tsx)). On the home page, forwarding comes first: a WhatsApp message to Bufala's number (see Checks by WhatsApp below), then an email to controlla@bufala.app ([forward-by-email.tsx](../src/app/[locale]/forward-by-email.tsx), steps and the address, which breaks after the "@" on a narrow phone), since a forward carries the real address behind each link and the sender's, which pasting loses (see Checks by email below). The form follows, under "È un SMS? Incollalo qui:": the person pastes text (up to 4,000 characters), uploads a screenshot, or both. The browser shrinks a screenshot to a 1600px JPEG at quality 0.8 through a canvas, which also converts formats such as HEIC. A file the browser can't decode is refused before upload. The form submits to a Server Action ([actions.ts](../src/app/[locale]/actions.ts)).
2. **Reading the screenshot** ([screenshot.ts](../src/lib/check/screenshot.ts), [ocr.ts](../src/lib/check/ocr.ts)). Only files up to 3 MB whose bytes really are JPEG, PNG or WebP are read; the Server Action body limit is 4 MB ([next.config.ts](../next.config.ts)). tesseract.js reads the text with the Italian and English models in [ocr-data/](../ocr-data/), using one worker per server process. Lines ending in a hyphen are rejoined, because chat bubbles wrap long links there. A confidence under 50 or fewer than 15 characters counts as unreadable and stops before any paid call. The image is only held in memory.
3. **Combining** ([submission.ts](../src/lib/check/submission.ts)). Pasted text and screenshot text are checked as one message. Screenshot text is cut to fit the 4,000-character limit rather than failing as too long.
4. **Hiding personal details** ([redact.ts](../src/lib/check/redact.ts)). See the table below.
5. **The model calls** ([mistral.ts](../src/lib/check/mistral.ts), [analyse.ts](../src/lib/check/analyse.ts)). Three identical REST calls in parallel, because the model doesn't answer the same message the same way every time; see "Combining three answers" below. Each goes to `mistral-small-2603` with temperature 0, at most 400 output tokens, a 20-second timeout and a strict JSON schema. The message goes inside `<message>` tags, and any such tag inside the message is neutralised so it can't close the block early. The system prompt tells the model to treat the message as data, and to count an attempt to instruct it as suspicious. It defines every warning sign and ends with eight made-up example messages and the exact answer we want for each: in testing, the model followed examples where reworded definitions alone didn't help. The key comes from `MISTRAL_API_KEY` and only exists on the server.
6. **Checking the reply** ([schema.ts](../src/lib/check/schema.ts)). The reply must name a sender type, a pressure level and a verdict from fixed lists, plus lists of requested actions and warning signs. Unknown list entries are dropped; anything else malformed becomes "unavailable", never a wrong answer.
7. **The verdict** ([verdict.ts](../src/lib/check/verdict.ts)). See the rules below.
8. **The answer** ([check-result.tsx](../src/app/[locale]/check-result.tsx)). Every word comes from [messages/it.json](../messages/it.json) and [messages/en.json](../messages/en.json): the title and line for the verdict, up to two reasons, the safe next step for the sender type (warnings only), and the standing reminder, then the address for checks by email ([forward-address.tsx](../src/app/[locale]/forward-address.tsx); the home page and Come funziona give it first, in [forward-by-email.tsx](../src/app/[locale]/forward-by-email.tsx), see Input), which the voice skips. When the message is about a reviewed organisation, the safe next step names it and gives up to two of its official numbers (those marked `shownAs`), each with a label such as "gratis da telefono fisso". If that organisation answers a forwarded email to say whether it sent it (`verifyAddress`: Amazon's verify@amazon.it), a second line gives that address; Amazon's also says to look in Centro messaggi (wording under `result.verifyAddress`). A look-alike link's reason names the organisation it imitates.

## What is hidden before the model

| In the message | Sent to Mistral as | Why |
|---|---|---|
| A link (`https://`, `www.`, or a bare domain with a path or a common TLD) | `[link: site name]` | The path often carries an id that points at the victim; the site name is what matters. Look-alike characters show up as `xn--` punycode. |
| An email address | `[email @domain]` | The domain can be a look-alike; the name before `@` is personal. |
| An IBAN (upper case) | `[IBAN]` | Personal. |
| A card number that passes the Luhn check | `[card number]` | Personal. |
| Phone numbers | unchanged | The model needs them to spot "call this number". |
| Names, one-time codes | unchanged | Not hidden yet. |

## Our own checks on links and numbers

[facts.ts](../src/lib/check/facts.ts) runs once per check on the message before redaction (it never leaves the server), using the organisations in [src/data/organisations.ts](../src/data/organisations.ts) and the premium-rate prefixes in [src/data/phone-prefixes.ts](../src/data/phone-prefixes.ts).

| Finding | Effect | Needs a reviewed entry? |
|---|---|---|
| A link or email domain borrows an organisation's brand word but isn't its official domain ([links.ts](../src/lib/check/links.ts)). Look-alike letters are folded first: `0`/`o`, `1`/`l`, Cyrillic and Greek look-alikes (through punycode), `rn`/`m`. Brand words under 5 letters must be a whole part of the name. Organisation names in the text are matched after the same folding, Cyrillic and Greek capitals included, so "ВNL" is BNL. | adds "look-alike link" (high risk: 🔴) | no |
| A link or email domain the organisation itself declares fake (`knownFakeDomains`: Agenzia delle Entrate's 63), or a subdomain of one | adds "look-alike link" (high risk: 🔴), naming that organisation | no |
| A link that hides where it leads: a name before an `@`, which the browser skips (`http://hotmail.it@861087794/…` opens 51.83.40.50, from real scam emails), or a bare number address ([facts.ts](../src/lib/check/facts.ts)). An `@` later in the link (`medium.com/@name`) doesn't count, nor does a home router's own address (192.168.x.x, 10.x.x.x and the like) | adds "disguised link" (high risk: 🔴) | no |
| A linked site we know nothing about that Google's Web Risk lists as phishing, malware or unwanted software ([web-risk.ts](../src/lib/check/web-risk.ts)): Lookup API only, the link sent without what follows `?` or `#`, at most three links, only answers still valid. Off without `WEB_RISK_API_KEY`. The answer then shows "Advisory provided by Google" and a learn-more link per threat, as Google requires | adds "dangerous link" (high risk: 🔴) | no |
| A link shortener (`bit.ly`, `tinyurl.com`, …) | adds "shortened link" | no |
| A bit.ly or is.gd link: the shortener is asked where it leads, through bit.ly's info page (`+`) and is.gd's lookup service ([short-links.ts](../src/lib/check/short-links.ts)), never opening the destination. The destination is then checked like a link written in the message (look-alike, declared fake, domain age). If the shortener doesn't answer, nothing changes | as for that link | no |
| An is.gd link that is.gd says it has switched off ("disabled. It may have been used abusively or in violation of our terms"), from the same lookup. A link that doesn't exist, or any other answer, adds nothing | adds "short link switched off" (high risk: 🔴) | no |
| A linked site we know nothing about (not official, not a shortener or look-alike) registered under 30 days ago, from its registry's RDAP service ([domain-age.ts](../src/lib/check/domain-age.ts)). Only the site name is sent, asked at the same time as the model; endings without RDAP (.it today) are skipped, and a failed or slow lookup counts as not new | adds "site created days ago" | no |
| A number starting with a premium-rate prefix (892, 893, 894, 895, 899, from AGCOM's numbering plan) ([phones.ts](../src/lib/check/phones.ts)). Runs of 8 to 11 digits count; a shorter 89x number counts only a few words after a calling word ("chiama il 892 424"), so one-time codes, amounts and dates don't | adds "premium-rate number" (high risk: 🔴) | no |
| A word mixing Latin letters with Cyrillic or Greek ones that look the same ("ВNL", "Bаncа", from a real phishing email) ([facts.ts](../src/lib/check/facts.ts)). A word wholly in another alphabet, accented letters and emoji don't count | adds "letters from another alphabet" (high risk: 🔴) | no |
| Every link is on a reviewed organisation's official domain | removes the model's "open a link" sign | yes |
| Every number is a reviewed organisation's official number | removes the model's "call this number" sign | yes |
| The message is about a reviewed organisation that says it asks for payment by message (DHL, Telepass), and every link goes to its own site | a payment request alone gives at most 🟠, with a line telling people to check on its site first; any other high-risk sign still gives 🔴 | yes |

The facts also say who the message claims to be from: the organisation named earliest in the text, otherwise the owner of an official link, the organisation a look-alike site poses as, or the owner of an official number. That organisation's type replaces the model's guess of the sender type. How an entry gets reviewed is in [data-review.md](data-review.md).

## The verdict rules

The model reports warning signs, the actions the message asks for and how hard it pushes. Our code collects the signs:

- every warning sign the model listed;
- a sign for each risky request, even if the model didn't list it: pay, give a code, give personal data, install an app;
- "urgency" when the pressure is high;
- the signs our own checks add or remove (above).

Then:

| Signs | Verdict |
|---|---|
| any of: link Google lists as dangerous, look-alike link, disguised link, short link switched off, letters from another alphabet, asks for a code, a code that names no company or service, asks for payment, asks for personal data, install an app, relative on a new number, premium-rate number | 🔴 scam |
| two or more of any kind | 🔴 scam |
| exactly one | 🟠 suspicious |
| none | ⚪ no warning signs |

One exception to "two or more": a code plus urgency, in a message that asks for nothing, stays 🟠, because genuine code messages often say how long the code stays valid and the model reads that as urgency ([verdict.ts](../src/lib/check/verdict.ts), 2026-12-22).

The model's own verdict can raise the answer to 🟠 but never to 🔴, so only these rules give 🔴; a milder verdict from the model is ignored. In testing, the model alone called a genuine bank code SMS a scam. One exception: when our own checks disproved every sign the model reported (a link or number that is a reviewed organisation's own) and the message asks for nothing beyond using it, the model's verdict is dropped too, so a genuine tracking link can be ⚪. The reasons shown are the first two signs in the priority order of `SIGN_ORDER` in [schema.ts](../src/lib/check/schema.ts).

## Combining three answers

Each of the three replies gets its own colour by the rules above. Then [combine.ts](../src/lib/check/combine.ts) decides:

- **The colour** is the one most replies reached. If no colour has a majority (all three differ, or one call failed and the other two disagree), the answer is 🟠.
- **The reasons** come from the replies that reached the final colour: the signs most of them share, in priority order. If they share none, the first one's signs are used.
- **The sender type** is the most common among those replies.

If one or two calls fail, the others still give an answer. Only if all three fail is the result "unavailable". In testing, normal messages flipped to 🟠, and once to 🔴, in one run of three; a majority stops a single bad run from deciding. It costs three calls per check, about €0.001 with Mistral Small, and takes no longer than one call.

## Errors

| Code | When | Calls Mistral? |
|---|---|---|
| `rate_limited` | this IP made too many checks within the Vercel Firewall rule's window; checked first, before anything that costs ([rate-limit.ts](../src/lib/check/rate-limit.ts)) | no |
| `empty` | no text and no screenshot | no |
| `too_long` | pasted text over 4,000 characters | no |
| `invalid_image` | not a JPEG, PNG or WebP, empty, or over 3 MB | no |
| `unreadable_image` | OCR found too little text or had low confidence | no |
| `unavailable` | all three Mistral calls failed, timed out or replied in the wrong shape | yes |

Logs only ever contain the error type or HTTP status, never message text or image content.

## Tests

| File | Covers |
|---|---|
| `tests/redact.test.ts` | what is hidden and what is kept |
| `tests/verdict.test.ts` | the verdict rules and the order of reasons |
| `tests/schema.test.ts` | checking the model's reply |
| `tests/mistral.test.ts` | the request (pinned model, quoted data, strict schema) and reply handling, with a fake `fetch` |
| `tests/links.test.ts` | official, look-alike and shortened links, folding of look-alike letters (capitals too) |
| `tests/phones.test.ts` | finding numbers without catching codes, amounts, dates or card numbers; premium and official numbers |
| `tests/facts.test.ts` | added and removed signs (disguised links and words mixing alphabets included), the review rule, which organisation a message is about |
| `tests/data.test.ts` | the real organisation list: every source on the organisation's own site, real-looking scam sites caught, real sites and ordinary words left alone, BNL named in disguised letters |
| `tests/read-aloud.test.ts` | "Ascolta la risposta": choosing a voice that runs on the device, phone numbers read digit by digit |
| `tests/email-case.test.ts` | turning a real email into a test case: what is shown, your details replaced, hidden blocks, the visible-text cut |
| `tests/combine.test.ts` | the majority of three answers: outvoting a flip, no majority, reasons and sender |
| `tests/analyse.test.ts` | the whole check with a fake model: three calls, majority, one failed call, and logs without message text |
| `tests/screenshot.test.ts` | image checks, unreadable images, rejoined links |
| `tests/submission.test.ts` | combining text and screenshot |
| `tests/ocr.test.ts` | real OCR on a made-up screenshot in `tests/fixtures/` |
| `tests/whatsapp-webhook.test.ts` | Meta's address check, the signature, reading notifications (user IDs without a number, receipts, other numbers), answering at once |
| `tests/whatsapp-limits.test.ts` | the WhatsApp limits and repeats, run on a real SQLite database made from `usage/schema.sql`; only hashes stored |
| `tests/whatsapp-meta.test.ts` | sending the reply to a number or a user ID, downloading a screenshot only from Meta's hosts |
| `tests/whatsapp-check.test.ts` | what each kind of message gets, name and number hidden, limits first, the longest answer within 4,096 characters |
| `tests/messages.test.ts` | both languages have the same keys, every code has wording, no empty strings or em dashes |

No test calls Mistral. The model's own answers are measured separately by `npm run eval`: 55 made-up messages in [evals/cases.ts](../evals/cases.ts), each with the verdicts that count as right and the signs that must be found, run through the real model. The model doesn't answer identically twice, even at temperature 0, so each case runs 3 times (`EVAL_RUNS` changes that) and is combined exactly as the app combines its three calls; a case whose single runs disagree is marked unstable. Cases starting with `held-` were written after the prompt's examples, and unlike them, to check the examples carry over. A full run makes 165 calls (about €0.05), waits and retries when Mistral's rate limit is hit, and writes its table to `evals/last-run.txt`.

## Changing things safely

- **A new warning sign or sender type:** add the code to [schema.ts](../src/lib/check/schema.ts), its definition to `SYSTEM_PROMPT` in [mistral.ts](../src/lib/check/mistral.ts), and its wording to both messages files. The tests fail until all three are done.
- **A prompt, schema or model change:** run `npm run eval` before and after, and compare. The unit tests don't cover the model's answers.

## Look: colours, light and dark

The style follows the Tucanico TV app: rounded boxes, see-through fields, one strong pill for the main button, the menu beside the logo on a computer and as tabs at the bottom on a phone ([main-nav.tsx](../src/app/[locale]/main-nav.tsx)). The colours are named in [globals.css](../src/app/globals.css): teal for Bufala, red and orange only for the answers.

Everyone starts in light, whatever their device is set to. The switch in the header ([theme-switch.tsx](../src/app/[locale]/theme-switch.tsx)) sets `data-theme="dark"` on `<html>`, which changes the values of the same names. The choice is kept in the browser's `localStorage` (`bufala-theme`) only while dark is on, and never leaves the device. A short script in the page head ([theme.ts](../src/app/[locale]/theme.ts)) reads it before anything is drawn, so a dark page doesn't flash light.

The logo is `src/app/icon.svg`. The header copy ([icons.tsx](../src/app/[locale]/icons.tsx)), `favicon.ico`, `apple-icon.png` and `public/icons/` are made from it, so a new logo means changing them all.

## Installing, and sharing a message to Bufala

[manifest.ts](../src/app/manifest.ts) makes the site installable ("Aggiungi a schermata Home"): its own icon (`public/icons/`, `src/app/apple-icon.png`), full screen, no app store. On Android an installed Bufala also appears in the share menu: sharing a message opens `/?text=…` (with `title` and `url` when the app sends them), and [check-form.tsx](../src/app/[locale]/check-form.tsx) fills the box with it, checks it at once, and removes it from the address so a reload doesn't check it again. iPhone doesn't let websites into the share menu. Under the form, [install-hint.tsx](../src/app/[locale]/install-hint.tsx) shows "Aggiungi Bufala alla schermata Home" when Chrome offers installing on a touch screen, and on iPhone Safari a line explaining its Share button.

## Checks by email

People forward a suspicious email to controlla@bufala.app, or send it screenshots of an SMS or a chat, and get the answer back by email, in Italian or English. The setup is in the README.

1. **Counting** ([email-worker/src/limits.js](../email-worker/src/limits.js)). Cloudflare Email Routing hands the email to the Worker `bufala-email`. It keeps the day's counters in Cloudflare KV: 10 checks per sender (the 11th gets one notice, later ones nothing) and 300 in total. Senders are stored only as an HMAC of their address with `EMAIL_CHECK_SECRET`, and counters expire after two days. The Message-ID's hash is kept too: Cloudflare delivers an email again when a Worker runs too long, and a repeat gets no second check. Emails over 4 MB (Vercel's body limit is 4.5 MB) are not sent on; the person gets a notice. The free plan gives a Worker 10 ms of CPU per email, so it only counts and passes the email on.
2. **The private endpoint** ([route.ts](../src/app/api/email-check/route.ts)). The Worker posts the raw email to `/api/email-check` with the shared secret and the limit state. Without the secret on Vercel the endpoint answers 503; with a wrong one, 401. Only the outcome is logged, never the email.
3. **Who gets a reply** ([email-check.ts](../src/lib/email/email-check.ts)). None when Cloudflare's own result, the first `Authentication-Results` header, doesn't say `dmarc=pass`: the sender could be faked, and the reply would reach someone else. Cloudflare's `reply()` also refuses those. None to auto-replies, bounces, mailing lists or our own addresses, so two robots can't answer each other forever.
4. **Finding the original** ([forwarded.ts](../src/lib/email/forwarded.ts)). An email forwarded as an attachment is read as itself. Otherwise the text from the forward line on ("---------- Messaggio inoltrato ---------", Outlook's "Da: … Oggetto:" block, Apple's "Inizio messaggio inoltrato:", or a quoted reply's "Il giorno … ha scritto:"), with the original's sender and subject lines kept and `>` marks removed. Gmail keeps a forward inside a `gmail_quote` block and Apple Mail inside `<blockquote type="cite">`: what follows the last of them, such as the signature Gmail puts below a forward by default, is left out. That cut is skipped when a forward line comes before the first such block, since the block is then a quote inside the original and its text after the quote would be lost. With none of those lines, the whole email under its subject without "I:" or "Fwd:".
5. **Hiding the person** ([read-email.ts](../src/lib/email/read-email.ts)). The forwarder's address, and any name written next to it in the forward or the attached original, are replaced with made-up ones before the model sees the text; then the usual redaction (above) runs too. Another address of theirs (an original sent to their work address, forwarded from a personal one) is not replaced: replacing every recipient would also hide a scam's own address when it is sent "to" itself. Each link is written out with its real address, as in the real test set ([evals/email-case.ts](../evals/email-case.ts) uses the same code).
6. **The check.** The same as a pasted message (`analyseMessage`), but up to 20,000 characters, because emails are longer than chat messages and the model only reads the text. Fewer than 20 visible characters gets "nothing to check". Screenshots: when an email has no forwarded original but carries images, the three largest (screenshots are bigger than logos and signature icons) are read in the order they were attached, with the same reader as the site's screenshots (step 2 above, so JPEG, PNG or WebP up to 3 MB, never stored), and checked with the person's own words, as text typed next to a screenshot on the site is; the person's address and name are replaced in what the images say too. A forwarded email's own images (logos, banners) aren't read. Images with no readable text and nothing else get "we can't read the text in the image" ([email-check.ts](../src/lib/email/email-check.ts)). An email over 4 MB never reaches the app (the Worker answers it), which a large photo can exceed.
7. **The reply** ([email-reply.ts](../src/lib/email/email-reply.ts)). In the language of the person's mail program, read from the first label it wrote on the forward (`forwardLanguage` in forwarded.ts): "From:", "Begin forwarded message:", "On … wrote:" or "Original Message" give English, their Italian versions Italian. Gmail's "Forwarded message" line is in English whatever the language, so it doesn't count; Gmail in Italian writes "Da:" below it. With no label (an attached original, a retyped message) and for an email too big to send here, Italian. The answer card's wording ([answer-text.ts](../src/lib/check/answer-text.ts) is shared with [check-result.tsx](../src/app/[locale]/check-result.tsx)), as plain text and simple HTML, with links written out, since an email can't show the card's icons and buttons. Text from the checked message is escaped in the HTML.

## Checks by WhatsApp

On Bufala's own number since 2026-12-29 (Meta's test number before): people send it a suspicious message, forwarded or as a screenshot, and get the answer back on WhatsApp. The number is in a card that comes first on the home page and on Come funziona ([forward-by-whatsapp.tsx](../src/app/[locale]/forward-by-whatsapp.tsx)), and in the answer card's line about forwarding next time. WhatsApp only forwards to a saved contact or a chat you already have, so the card's button opens a chat with Bufala with a greeting already written (`wa.me/...?text=Ciao`): once it's sent, Bufala is among the chats, and its answer says how to forward. The setup is in the README. Meta's pages behind it were read on 2026-12-29.

1. **The webhook** ([route.ts](../src/app/api/whatsapp/route.ts), [webhook.ts](../src/lib/whatsapp/webhook.ts)). Meta first checks the address with a GET carrying the verify token, which must match `WHATSAPP_VERIFY_TOKEN`; the answer is Meta's challenge. Then each notification is a POST signed with the app secret (`X-Hub-Signature-256`, an HMAC-SHA-256 of the body); an unsigned or wrongly signed one gets 401 and nothing is checked. Only messages to our own number (`WHATSAPP_PHONE_NUMBER_ID`) are taken; delivery receipts are left out, except our replies reported as failed, which are noted for the hourly alert (Alerts, below). Meta gets its 200 at once and the checks run afterwards (`after()`, up to 60 seconds), because Meta sends again, for up to 36 hours, what isn't acknowledged.
2. **Who sent it.** Meta gives the sender's number and, since 2026, a user ID of its own; someone with a WhatsApp username may come with the ID only, and the reply then goes to the ID ([meta.ts](../src/lib/whatsapp/meta.ts)).
3. **Counting** ([limits.ts](../src/lib/whatsapp/limits.ts)). In the usage database, in tables of their own ([usage/schema.sql](../usage/schema.sql)): each message ID noted once, so a message delivered again gets no second answer, and the day's checks per sender plus the day's total. As by email: 10 per sender (the 11th gets one notice, later ones nothing) and 300 in total. Senders and message IDs are stored only as an HMAC with the app secret, and rows older than yesterday are deleted every hour, by the hourly check (Alerts, below), so a counter is gone within the hour after the following day ends, even when nobody writes. If the database can't be reached, nothing is checked and the person is told to try again: without the counters, nothing would bound the cost.
4. **What is checked** ([whatsapp-check.ts](../src/lib/whatsapp/whatsapp-check.ts)). A text of at least 20 characters, as on the site (up to 4,000). A screenshot: downloaded from Meta with the token (first its address, valid five minutes, then the image, and only from Meta's own hosts), read by the site's reader (JPEG, PNG or WebP up to 3 MB, never stored), and checked with its caption, as text typed next to a screenshot on the site is. A shorter text, such as "ciao", gets how to use it, unless the same person sent a message to check in the last five minutes: then it's most likely "è vero?" about that message, which the answer covers, and it gets no reply. For this, the time of each sender's last checked message is noted (as the same HMAC, table `whatsapp_recent`) when the check starts, since a check takes seconds and the question may arrive first, and the hourly check deletes it once it's older than five minutes. A longer question ("mi è arrivato questo, è vero?") is still checked as a message. A voice note, video, document, sticker, place or contact gets "we can only check written messages and screenshots"; these count towards the limit, as every reply does. Reactions, system notices and types we don't know get no reply, so nothing can answer itself. The sender's profile name and number are replaced in the text before the check (the email check's helpers), then the usual redaction runs.
5. **The reply** ([whatsapp-reply.ts](../src/lib/whatsapp/whatsapp-reply.ts)). The email reply's sections ([email-reply.ts](../src/lib/email/email-reply.ts), the card's wording) as one WhatsApp text, with bold titles (`*…*`) and no link preview. The longest possible answer stays under Meta's 4,096 characters (a test checks it). Every reply and notice ends with info@bufala.app, so a person can be reached. The language ([language.ts](../src/lib/whatsapp/language.ts)): a WhatsApp message carries no language setting and, unlike a forwarded email, no label from the person's own app, so common words that are only English or only Italian decide, in the caption first (the person wrote it) and then in the message. English when there are more English ones, Italian otherwise: an Italian scam forwarded without a caption gets Italian, whatever the person speaks. A greeting such as "Hi", sent from the English page's button, is enough.

## Usage numbers

For grant reports: how many checks, by channel and by colour ([usage.ts](../src/lib/usage.ts)). Each check with an answer adds one to a row for its day (Italian time), channel (`site`, `email` or `whatsapp`) and colour, in the `checks` table ([usage/schema.sql](../usage/schema.sql)) of the D1 database `bufala-usage`, created with Cloudflare's EU jurisdiction so it is stored in the EU. The app writes through Cloudflare's API with a token that can only edit D1 databases. No message, address, IP or time finer than the day is stored, and there are no cookies. Errors, limits and notices aren't counted. A site check is counted after the answer is sent (`after()` in [actions.ts](../src/app/[locale]/actions.ts)), an email check before the reply goes back to the Worker, which waits anyway, a WhatsApp check after its reply is sent. A count that fails is logged with its status only and never costs an answer. Without the three `USAGE_D1_*` variables nothing is counted, as on this machine and in the tests. `npm run usage` ([usage/report.mjs](../usage/report.mjs)) reads the totals with the founder's own Cloudflare login.

## Alerts

The Worker emails the founder at `ALERT_TO`, a Worker secret, so the address stays out of the repository ([alerts.js](../email-worker/src/alerts.js)). On Cloudflare's free plan it can only send to verified addresses, which the inbox info@bufala.app forwards to already is.

- **Email checks:** the Worker alerts when its counters fail, when the app refuses or can't be reached (as when the two copies of `EMAIL_CHECK_SECRET` differed on 2026-12-22, and every forward went unanswered), and when Cloudflare refuses a reply.
- **Every hour** (a cron trigger, on the hour UTC) it posts to `/api/health` ([route.ts](../src/app/api/health/route.ts), [health.ts](../src/lib/health.ts)). That probes Mistral with a one-token request and Web Risk with a lookup of bufala.app, so a revoked key, credit running out or Google billing switched off shows within the hour, not when someone's check fails. It also reads one row of the usage database ([usage.ts](../src/lib/usage.ts)), so a revoked `USAGE_D1_TOKEN`, a wrong ID or a missing table shows within the hour; that email has its own text ("Bufala: checks aren't being counted"), since checks still work while counting fails. It also reads the WhatsApp number's ID with the reply token (`WHATSAPP_ACCESS_TOKEN`), so a token that expired or was revoked shows within the hour, with Meta's own error code (190 expired, 0 revoked, 100 a wrong number ID); that email ("Bufala: WhatsApp replies have stopped") says the site and email checks still work. And it reads the WhatsApp replies that Meta refused, or accepted and then reported as failed, since the start of the previous hour ([replies.ts](../src/lib/whatsapp/replies.ts)): each is counted per hour (UTC) and Meta's error code in `whatsapp_failures`, with nothing about the person, so the founder hears of them ("Bufala: some WhatsApp replies didn't arrive", with what the codes mean) instead of people silently getting nothing, as would happen past the month's free replies with no payment method (code 131042). The same hourly call deletes the WhatsApp counters older than yesterday ([limits.ts](../src/lib/whatsapp/limits.ts)), since the app has no clock of its own.
- **At most one email a day per problem**, each failing service counting as its own: a KV key `a:<day>:<kind>` is written after the email is sent, so a failed send is tried again. The first hourly run sends "Bufala alerts are working" once ever.
- **From outside Cloudflare:** the Worker, its cron and the alert emails all run on Cloudflare, so a failure there would be silent. Better Stack loads `https://bufala.app/` every 3 minutes, and expects a heartbeat every hour: after the hourly check the Worker calls `HEARTBEAT_URL`, a Worker secret ([alerts.js](../email-worker/src/alerts.js)), but only when the app answered and every alert it needed went out. A missing heartbeat means the Worker didn't run, the app couldn't be reached or an alert couldn't be sent, and Better Stack emails the founder. A service failing while its alert goes out doesn't stop the heartbeat, so the same problem isn't reported twice. The call carries nothing.
- **Nothing personal:** an alert names what failed and its error code, never an address or a message.

Not covered: a bug in our own code that breaks checks while the services answer. The tests are there for that.

## Status

`GET /api/status` ([route.ts](../src/app/api/status/route.ts), [status.ts](../src/lib/status.ts)) is for the founder's admin page. It asks for its own token, `STATUS_TOKEN`, and not the Worker's secret, so whoever holds it can read but never start a check, a probe or a clean-up. It answers `no-store`, so no cache keeps an old state.

The answer follows the [format shared by the founder's apps](https://github.com/Tucanico/tucanico-dev/blob/main/docs/status-format.md), version 1: Bufala decides what is a problem and gives it a level (`ok`, `warning`, `error`, `unknown`), and the admin page only shows it. Each problem appears once.

It only reads the usage database: opening the admin page probes nothing and costs no Mistral call. Each part is read on its own, and one that fails stays in its place as `unknown`, with the code, so an empty part isn't taken for a quiet day.

- **`deploy`:** the short commit and the first line of its message, from Vercel's variables. Vercel gives the app no deploy time, so there's no `startedAt`.
- **`usage`:** today's WhatsApp messages against the 300-a-day limit (the `*` row of `whatsapp_counts`), and this month's replies against Meta's 1,000 free ones, counted in `whatsapp_replies` per Italian day each time Meta accepts a reply ([replies.ts](../src/lib/whatsapp/replies.ts)), notices included, since every reply counts for Meta. A `warning` from 80%, an `error` once the limit is reached. Meta's month may start an hour apart from the Italian one; it doesn't matter far from 1,000.
- **Health:** what the last hourly check found and when, one item per service. `/api/health` saves its list of failing services in `app_state` each hour. A last check more than 75 minutes old means the Worker didn't run or couldn't reach the app, the same thing a missed Better Stack heartbeat says: only the hourly check is then an `error`, and the services keep their last result with its time.
- **Checks made by users:** the `checks` table summed for today and for the month, by channel and colour (Italian days, as in Usage numbers).
- **WhatsApp:** the failed replies of the last 24 hours by code, a `warning`. The hourly check looks at failed replies too, but Health doesn't repeat them.
- **Email worker:** what the email Worker alerted about in the last 7 days, per day (UTC) and kind, with the last code and how many times. A `warning` for 24 hours after the last time, then listed without a level. The Worker notes every problem in `worker_problems` through its D1 binding before deciding whether to email ([alerts.js](../email-worker/src/alerts.js)), so the page also shows the second and later times of a day, and an app the Worker couldn't reach at all (`health:app`), which the app itself can't report. An alert email that Cloudflare couldn't send is noted too, as `alert_failed` with which alert and Cloudflare's code, since that email was the founder's only other way to hear of it. The failing services it notes (`health:mistral` and the like) are left out, since Health shows them; so one that failed and recovered isn't listed. The hourly check deletes the notes after 31 days.
- **`deadlines`:** dates set by hand in `DEADLINES`, also in TODO.md.

Nothing personal: counts, codes and times, as in the alert emails. `whatsapp_replies` is a count per day like `checks`, and is kept like it.

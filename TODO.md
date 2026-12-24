# TODO

## MVP
- Check all 33 organisations again around 2027-05-20 (every six months, `docs/data-review.md`)
- Google Cloud billing: the project runs on the $300 free trial, which ends around 2027-02-10 (90 days from 2026-11-12). Upgrade to a paid account before then (Billing > Overview > "Activate full account"), or Google turns billing off and Web Risk lookups stop. Lookups stay free under 100,000 a month; keep the €5 budget alert
- Privacy notice and disclaimer (approved by the founder on 2026-11-20; providers' facts checked on 2026-12-22, see `docs/legal/privacy.md`): see which Google company the Google Cloud billing account is with, and have a lawyer check both texts, including that Vercel's Hobby plan comes with no data processing agreement and whether a postal address is needed (checklist in `docs/legal/privacy.md`)
- Bufala's Mistral organisation: turn on pay-as-you-go (prepaid, €10 minimum), replace the development key in `.env.local` (it belongs to the other organisation), ask support for zero data retention, and check its rate limits: each check is 3 calls of about 2,000 tokens

## After launch
- "Was this answer right?" feedback, so mistakes can improve the data. Needs storage (Supabase) and a line in the privacy notice
- Usage numbers for grant reports: set up on 2026-12-24 (database, token, Vercel variables). Left: confirm that a real check is counted (`npm run usage` after one check on the site and one by email)

## Phase 2
- Checks by email (controlla@bufala.app): working since 2026-12-22 and shown on the site and in the answer card; tested with real Hotmail forwards, and with made-up Gmail and Apple Mail ones written from how they lay out a forward. Left: real forwards from Gmail and from Apple Mail on a phone
- Forwarding by WhatsApp: researched on 2026-12-24, go for a pilot on a dedicated number through Meta's Cloud API (people's messages free, 1,000 free replies a month per number, then about €0.025 each; forwarded texts arrive marked as forwarded, screenshots can be downloaded). Waiting on the founder: a new number not on WhatsApp, a Meta business portfolio and app, storage in Germany switched on before the number is registered, and Meta's written answer on its AI-provider rule (Italian numbers allowed as of 2026-12-15). Then the webhook, which can reuse the email check, a way to reach a person in every reply (info@bufala.app), and a privacy section on Meta (processor, keeps messages up to 30 days) and phone numbers

## Later
Both after email forwarding (phase 2), which works on any phone and provider with nothing to install.
- Chrome extension: a "Controlla con Bufala" button while reading an email in Gmail on the web (about 2 to 4 days), then Outlook on the web and Libero (about 1 to 2 days each). Limits: computers only (Chrome on Android and iPhone has no extensions); it sees only what's on screen, not the headers needed for the SPF/DKIM/DMARC check; it breaks whenever a provider changes its pages; Chrome Web Store review. Needs a public check endpoint with the same visitor limit
- Gmail add-on and Outlook add-in: they also run inside the Gmail and Outlook phone apps and can read the headers. Publishing a Gmail add-on means Google's review of its access to email; check whether that includes the paid security assessment for the permissions it needs

## Maintenance
- tesseract.js 7.0.0 breaks languages passed as data (it uses `l.data` as the language name). Once fixed, `ocr-data/` could come from the `@tesseract.js-data` packages again

## Outside the code
- Name: trademark check (UIBM, EUIPO) and the overlap with Bufale.net. A first search on 2026-12-22 couldn't read any register (TMview, EUIPO, WIPO and UIBM need a browser or a login), so it is no clearance. Web searches found no other anti-scam or fact-checking app called Bufala, only food marks for "bufala" (mozzarella), and no registered "Bufale" mark for Bufale.net (run by its curator, funded on Patreon). Similar services: MEMO (an Italian Android app that judges suspicious messages), Bitdefender Scamio, Malwarebytes Scam Guard. By hand, about 5 minutes: search "bufala" and "bufale" on TMview (tmdn.org/tmview) and the WIPO Global Brand Database (branddb.wipo.int), limited to the EU and Italy, in classes 9, 38, 41, 42 and 45. Then a trademark attorney, asked also whether "bufala" (hoax) alone is too descriptive to register for a hoax-checking service, as EU law refuses marks that describe a service's subject, and whether a logo or the name with a design is the way

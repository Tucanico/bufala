# TODO

## MVP
- Check all 33 organisations again around 2027-05-20 (every six months, `docs/data-review.md`)
- Google Cloud billing: the project runs on the $300 free trial, which ends around 2027-02-10 (90 days from 2026-11-12). Upgrade to a paid account before then (Billing > Overview > "Activate full account"), or Google turns billing off and Web Risk lookups stop. Lookups stay free under 100,000 a month; keep the €5 budget alert
- Privacy notice and disclaimer (approved by the founder on 2026-11-20; providers' facts checked on 2026-12-22, see `docs/legal/privacy.md`): see which Google company the Google Cloud billing account is with, and have a lawyer check both texts, including that Vercel's Hobby plan comes with no data processing agreement, whether WhatsApp's data processing terms apply to the WhatsApp pilot, and whether a postal address is needed (checklist in `docs/legal/privacy.md`)
- Mistral (the Tucanico organisation since 2026-12-28, shared with other small projects; zero data retention on since 2026-12-29): check its rate limits: each check is 3 calls of about 2,000 tokens

## After launch
- "Was this answer right?" feedback, so mistakes can improve the data. Needs storage (Supabase) and a line in the privacy notice

## Phase 2
- Checks by email (controlla@bufala.app): working since 2026-12-22 and shown on the site and in the answer card; tested with real Hotmail forwards, and with made-up Gmail and Apple Mail ones written from how they lay out a forward. Left: real forwards from Gmail and from Apple Mail on a phone
- Forwarding by WhatsApp: on Bufala's own number since 2026-12-29 (registered with storage in Germany switched on first, shown on the site, answered tests from the founder's phone in Italian and English; the privacy notice covers it). Still open: a test from a phone that was never on the test number's list (Meta says some webhooks aren't sent while the app is in Development mode), and Meta's answer to the founder's email of 2026-12-29 to wabp_aiprovider@meta.com, asking whether Bufala counts as an "AI Provider" (Meta's page, read 2026-12-29: AI Providers may reply to Italian (+39) numbers since 2026-02-16 and to UK (+44) ones since 2026-12-15; other countries vary)
- A payment method for WhatsApp, once replies near 1,000 a month (the founder's call on 2026-12-29: not needed yet). Meta delivers 1,000 replies a month per number for free and, without a payment method, delivers none past that for the rest of the month: the person gets no answer, and the hourly check emails the founder once Meta reports those replies as failed (code 131042, a payment problem). It goes in Billing Hub on the Tucanico portfolio. Watch "Free WhatsApp replies this month" on the admin page (`whatsapp-replies` in `/api/status`), a warning from 800 (every reply Meta accepted, notices included). Past 1,000, about €0.025 a reply in Italy (rate card of October 2026; the rates of 2027-01-01 not checked); at the 300-a-day limit the worst case is about €200 a month, so look at that limit when adding it

## Later
Both after email forwarding (phase 2), which works on any phone and provider with nothing to install.
- Chrome extension: a "Controlla con Bufala" button while reading an email in Gmail on the web (about 2 to 4 days), then Outlook on the web and Libero (about 1 to 2 days each). Limits: computers only (Chrome on Android and iPhone has no extensions); it sees only what's on screen, not the headers needed for the SPF/DKIM/DMARC check; it breaks whenever a provider changes its pages; Chrome Web Store review. Needs a public check endpoint with the same visitor limit
- Gmail add-on and Outlook add-in: they also run inside the Gmail and Outlook phone apps and can read the headers. Publishing a Gmail add-on means Google's review of its access to email; check whether that includes the paid security assessment for the permissions it needs

## Maintenance
- tesseract.js 7.0.0 breaks languages passed as data (it uses `l.data` as the language name). Once fixed, `ocr-data/` could come from the `@tesseract.js-data` packages again

## Outside the code
- Name: trademark check (UIBM, EUIPO) and the overlap with Bufale.net. A first search on 2026-12-22 couldn't read any register (TMview, EUIPO, WIPO and UIBM need a browser or a login), so it is no clearance. Web searches found no other anti-scam or fact-checking app called Bufala, only food marks for "bufala" (mozzarella), and no registered "Bufale" mark for Bufale.net (run by its curator, funded on Patreon). Similar services: MEMO (an Italian Android app that judges suspicious messages), Bitdefender Scamio, Malwarebytes Scam Guard. By hand, about 5 minutes: search "bufala" and "bufale" on TMview (tmdn.org/tmview) and the WIPO Global Brand Database (branddb.wipo.int), limited to the EU and Italy, in classes 9, 38, 41, 42 and 45. Then a trademark attorney, asked also whether "bufala" (hoax) alone is too descriptive to register for a hoax-checking service, as EU law refuses marks that describe a service's subject, and whether a logo or the name with a design is the way

# Privacy notice: status

**Status:** on the site since 2026-11-12 (open points taken out of the text). Approved by the founder on 2026-11-20; the "Ascolta la risposta" paragraph was added and approved on 2026-11-24, and info@bufala.app with a line on its Cloudflare forwarding was added at the founder's request on 2026-12-22 (dated 22 December 2026), and the lines on checks by email (controlla@bufala.app) were approved by the founder the same day. Still to be checked by a lawyer, and the sentences below are still unconfirmed.

The text itself is in `src/content/legal/privacy.it.md` and `privacy.en.md`, shown on the site at `/privacy` and `/en/privacy`. Nothing is highlighted any more: the points below are what the text now states, or leaves out, without having been confirmed. Statements about what Bufala itself does come from the code as of 2026-11-11.

## Sentences written on 2026-11-12 without confirmation

- "Mistral può conservarlo fino a 30 giorni per controllare gli abusi" and "Presso Mistral: fino a 30 giorni": true without zero data retention. If support approves zero data retention, change both to "non conserva i dati".
- "Vercel conserva per un periodo limitato i registri tecnici delle richieste al sito, secondo le proprie regole": the period itself is unchecked (it depends on the Vercel plan).
- "Il controllo dei messaggi avviene sui suoi server di Francoforte": set in `vercel.json` (`fra1`) on 2026-11-12; confirm on the deployment (Functions tab) after the next push.
- "Cloudflare Inc. (Stati Uniti), che riceve le email scritte a info@bufala.app e le inoltra" (2026-12-22): what Email Routing does, from its setup; whether Cloudflare keeps anything along the way is unchecked, so the text doesn't say.
- The lines on forwarded emails (2026-12-22): what the code in `email-worker/` and `src/lib/email/` does. Unchecked: whether Cloudflare keeps forwarded emails or the replies it sends, and how long its Email Routing activity log keeps sender addresses. "Codice cifrato" is a keyed hash (HMAC-SHA-256), which can't be turned back into the address without the secret.
- Left out, to add once checked: the data processing agreements with Vercel, Mistral, Google and Cloudflare, the basis for transfers to the United States (Vercel, Google, Cloudflare), which Google company provides Web Risk, and that Mistral doesn't train on our data.
- With a lawyer: what the notice must say about people who write to info@bufala.app (what is kept in the founder's inbox, for how long, on what legal basis), whether a postal address is needed for the controller, what forwarded emails add (other people's data in the original, such as other recipients; the forwarder's address used to reply; the daily counter kept at Cloudflare, a US transfer), the legal basis (including other people's data in a message), and that technical cookies alone need no consent.

## The full checklist

1. The controller: Jacopo Lombardo, who runs Bufala (stated 2026-11-11). Contact email: info@bufala.app, forwarded by Cloudflare Email Routing to the founder's inbox (2026-12-22). Still to add, if the lawyer says so, a postal address.
2. Vercel: the server region (we'd choose the EU), the data processing agreement, the transfer basis, and how long Vercel keeps request logs.
3. Mistral: pay-as-you-go on the Bufala organisation, "use API calls to train" off, zero data retention approved, EU processing.
4. The check limit: decided (10 checks per 10 minutes per IP, counted by Vercel); confirm the published Vercel Firewall rule matches. By email: 10 a day per sender and 300 a day in total, counted by the Worker in Cloudflare KV (decided 2026-12-22).
5. With a lawyer: the legal basis (including third parties' data in a message), and that a technical cookie alone needs no banner.
6. Any change to the code that adds an outside service (blocklists, domain-age lookups) must update this notice first.
7. The date of the last update, in both files (set to 22 December 2026; change it with every edit).

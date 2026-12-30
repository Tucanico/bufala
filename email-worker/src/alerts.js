import { sendRaw } from "./mail.js";

// Emails to the founder when checks fail. On the free plan Cloudflare sends
// only to verified addresses, so ALERT_TO (a Worker secret, kept out of the
// repository) is the inbox info@bufala.app already forwards to. Nothing here
// carries an address or a message: only what failed and its error code.
const FROM = "avvisi@bufala.app";
const KEEP_SECONDS = 2 * 24 * 60 * 60;

const HINTS =
  "What the codes usually mean: mistral http_401 = the key is wrong or revoked; mistral http_402 or http_429 = no credit left or a rate limit; " +
  "web_risk http_403 = Google billing is off (the free trial ended) or the key is restricted; " +
  "app http_401 = EMAIL_CHECK_SECRET differs between the Worker and Vercel; app http_503 = it is missing on Vercel; " +
  "unreachable or timeout = the service is down.";

const TEXTS = {
  setup: {
    subject: "Bufala alerts are working",
    body: () => "This is the one-time test email: from now on, this inbox hears when Bufala's checks fail.",
  },
  limits: {
    subject: "Bufala: email checks have stopped",
    body: (detail) => `The daily counters in Cloudflare KV failed (${detail}), so no forwarded email is checked until they work again.`,
  },
  check: {
    subject: "Bufala: email checks are failing",
    body: (detail) => `The Worker couldn't get an answer from the app for a forwarded email (app ${detail}), so that person got no reply. ${HINTS}`,
  },
  reply: {
    subject: "Bufala: email replies are failing",
    body: (detail) => `Cloudflare refused to send a reply to a forwarded email (${detail}).`,
  },
  // Counting is the one part whose failure doesn't stop checks.
  "health:usage": {
    subject: "Bufala: checks aren't being counted",
    body: (detail) =>
      `The hourly check couldn't read the usage database (${detail}). Checks still work, but they aren't counted for the grant reports. ` +
      "usage http_401 or http_403 = USAGE_D1_TOKEN on Vercel is wrong, revoked or lacks D1 Edit; http_404 = USAGE_D1_ACCOUNT_ID or USAGE_D1_DATABASE_ID is wrong; " +
      "query_failed = the checks table is missing (README, Usage numbers, step 2); not_set_up = a USAGE_D1_ variable is missing on Vercel.",
  },
  // Only messages to the WhatsApp number go unanswered; the rest still works.
  "health:whatsapp": {
    subject: "Bufala: WhatsApp replies have stopped",
    body: (detail) =>
      `The hourly check couldn't reach the WhatsApp number with Bufala's token (${detail}), so messages to it get no answer. ` +
      "Checks on the site and by email still work. " +
      "What the codes usually mean (Meta's error codes): code_190 = WHATSAPP_ACCESS_TOKEN on Vercel has expired, code_0 = it was invalidated or revoked: " +
      "either way make a new one (README, Checks by WhatsApp, step 2) and redeploy; code_100 = WHATSAPP_PHONE_NUMBER_ID is wrong; " +
      "not_set_up = a WHATSAPP_ variable is missing on Vercel; unreachable or timeout = Meta is down.",
  },
  // Some replies didn't reach people; the rest still works.
  "health:whatsapp_replies": {
    subject: "Bufala: some WhatsApp replies didn't arrive",
    body: (detail) =>
      `In the last hour Meta refused, or couldn't deliver, some of Bufala's WhatsApp replies (${detail}), so those people got no answer. ` +
      "Checks on the site and by email still work. What the codes mean (Meta's error codes): " +
      "code_131042 = a payment problem: the month's 1,000 free replies are used up and there's no payment method (TODO, payment method); " +
      "code_131026 = that person couldn't be reached (not on WhatsApp, an old app, or WhatsApp's terms not accepted): nothing to fix if it's one; " +
      "code_131047 = more than 24 hours after their message; code_130429 or code_131056 = too many messages too fast; " +
      "code_131048, code_131031 or code_368 = Meta has limited or blocked the number: look at WhatsApp Manager; " +
      "code_131000 = an unknown error on Meta's side; code_190 or code_0 = the token (README, Checks by WhatsApp, step 2); " +
      "timeout or unreachable = Meta didn't answer; query_failed = the whatsapp_failures table is missing (README, Checks by WhatsApp, step 1).",
  },
  health: {
    subject: "Bufala: checks are failing",
    body: (detail) => `The hourly check found a failing service: ${detail}. While it fails, checks on the site and by email fail too. ${HINTS}`,
  },
};

export function alertMessage(to, subject, body, now) {
  return [
    `From: Bufala <${FROM}>`,
    `To: <${to}>`,
    `Subject: ${subject}`,
    `Date: ${now.toUTCString()}`,
    `Message-ID: <${now.getTime()}.${crypto.randomUUID()}@bufala.app>`,
    "Auto-Submitted: auto-generated",
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    body,
    "",
    "At most one email a day for each problem. Logs: Vercel > bufala > Logs.",
    "",
  ].join("\r\n");
}

// kind is a key of TEXTS, or "health:<part>" so each failing service gets its
// own daily email, with that part's own text where it has one. "setup" is sent once ever. Never throws: an alert must not
// break the check it reports on.
// Every problem also goes in the usage database (worker_problems in
// usage/schema.sql, through the USAGE binding), so the admin page sees it
// (/api/status) even after that day's email has gone, and when the app itself
// can't be reached. Only the kind, the code and how many times. Never throws.
async function noteProblem(env, kind, detail, now) {
  if (!env.USAGE) return;
  try {
    await env.USAGE.prepare(
      "INSERT INTO worker_problems (day, kind, detail, n, last_at) VALUES (?, ?, ?, 1, ?) " +
        "ON CONFLICT (day, kind) DO UPDATE SET n = n + 1, detail = excluded.detail, last_at = excluded.last_at",
    )
      .bind(now.toISOString().slice(0, 10), kind, String(detail).slice(0, 200), now.toISOString())
      .run();
  } catch (error) {
    console.error("problem note failed:", error?.message ?? error);
  }
}

export async function sendAlert(env, kind, detail = "", now = new Date()) {
  if (kind !== "setup") await noteProblem(env, kind, detail, now);
  if (!env.ALERTS || !env.ALERT_TO) return "not_set_up";
  try {
    const key = kind === "setup" ? "a:setup" : `a:${now.toISOString().slice(0, 10)}:${kind}`;
    if (await env.LIMITS.get(key)) return "already_sent";
    const text = TEXTS[kind] ?? TEXTS[kind.split(":")[0]];
    await sendRaw(env.ALERTS, FROM, env.ALERT_TO, alertMessage(env.ALERT_TO, text.subject, text.body(detail), now));
    // Written after sending, so a failed send is tried again next time.
    await env.LIMITS.put(key, "1", kind === "setup" ? {} : { expirationTtl: KEEP_SECONDS });
    return "sent";
  } catch (error) {
    console.error("alert failed:", error?.code ?? error?.message ?? error);
    // The email that should have told the founder didn't go, so the admin page
    // is the only place left to see it: which alert, and Cloudflare's code.
    await noteProblem(env, "alert_failed", `${kind} ${error?.code ?? error?.name ?? "error"}`, now);
    return "failed";
  }
}

// Better Stack emails the founder when an hour passes without this call, so a
// Worker that stopped running, an app it can't reach or alert emails Cloudflare
// can't send still get noticed, from outside Cloudflare. The call carries
// nothing. HEARTBEAT_URL is a Worker secret: whoever has it could report that
// all is well. Never throws: a lost heartbeat is what Better Stack watches for.
export async function sendHeartbeat(env) {
  if (!env.HEARTBEAT_URL) return "not_set_up";
  try {
    const response = await fetch(env.HEARTBEAT_URL, { signal: AbortSignal.timeout(10_000) });
    if (response.ok) return "sent";
    console.error("heartbeat failed:", response.status);
  } catch (error) {
    console.error("heartbeat failed:", error?.name ?? error);
  }
  return "failed";
}

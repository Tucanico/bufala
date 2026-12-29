import { italianDay, usageDatabase } from "../usage";
import { query } from "./limits";

// What became of our WhatsApp replies, in the usage database (usage/schema.sql),
// with nothing about the person or the message.
// - Sent: how many Meta accepted each day (Italian time), against its 1,000
//   free replies a month per number, for /api/status (status.ts). Notices count,
//   since every reply does; the daily checks in `checks` don't include them.
// - Failed: the ones Meta refused or couldn't deliver, per hour (UTC) and
//   reason, so the hourly check can tell the founder (health.ts): otherwise the
//   person just gets no answer, and Vercel keeps its logs for an hour. A reason
//   is Meta's error code, such as "code_131042" (no payment method once the
//   month's free replies are used up) or "http_401_code_190".

const ADD_SENT =
  "INSERT INTO whatsapp_replies (day, n) VALUES (?, 1) ON CONFLICT (day) DO UPDATE SET n = n + 1";
const ADD_ONE =
  "INSERT INTO whatsapp_failures (hour, reason, n) VALUES (?, ?, 1) " +
  "ON CONFLICT (hour, reason) DO UPDATE SET n = n + 1";
const SINCE = "SELECT reason, SUM(n) AS n FROM whatsapp_failures WHERE hour >= ? GROUP BY reason ORDER BY reason";
const HOUR_MS = 60 * 60 * 1000;

type Options = { fetcher?: typeof fetch; env?: Record<string, string | undefined>; now?: Date };

const hourOf = (date: Date) => date.toISOString().slice(0, 13);

// Never throws: a reply that can't be counted is logged.
export async function countSentReply({ fetcher = fetch, env = process.env, now = new Date() }: Options = {}): Promise<void> {
  const db = usageDatabase(env);
  if (!db) return;
  await query(db, fetcher, ADD_SENT, [italianDay(now)]).catch((error: Error) => {
    console.error("WhatsApp reply count failed:", error?.message ?? "unknown");
  });
}

// Never throws: a failure that can't be noted is logged.
export async function noteFailedReply(
  reason: string,
  { fetcher = fetch, env = process.env, now = new Date() }: Options = {},
): Promise<void> {
  const db = usageDatabase(env);
  if (!db) return;
  await query(db, fetcher, ADD_ONE, [hourOf(now), reason]).catch((error: Error) => {
    console.error("WhatsApp failed-reply note failed:", error?.message ?? "unknown");
  });
}

// For the hourly check: the failures since the start of the previous hour, so
// each is reported once, as "code_131042 x3, http_401_code_190 x1". Undefined
// when there are none. "query_failed" when the database answers but the table
// can't be read; a database that can't be reached or refuses the token is
// left to the usage probe, which reports it already.
export async function recentFailedReplies({
  fetcher = fetch,
  env = process.env,
  now = new Date(),
}: Options = {}): Promise<string | undefined> {
  const db = usageDatabase(env);
  if (!db) return undefined;
  try {
    const rows = await query(db, fetcher, SINCE, [hourOf(new Date(now.getTime() - HOUR_MS))]);
    return rows.length > 0 ? rows.map((row) => `${row.reason} x${row.n}`).join(", ") : undefined;
  } catch (error) {
    return /^http_(?:200|400)$/.test((error as Error)?.message) ? "query_failed" : undefined;
  }
}

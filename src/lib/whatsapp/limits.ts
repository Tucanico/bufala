import { createHmac } from "node:crypto";
import { italianDay, usageDatabase } from "../usage";

// The daily limits for checks on WhatsApp, the same as by email (decided for
// email on 2026-12-22). Counted in the D1 database that keeps the usage counts
// (usage/schema.sql): every message reaches us from Meta's servers, so the
// site's limit per IP address can't tell people apart. Meta also delivers a
// message again when it isn't sure we got it, so each one is noted once.
export const PER_SENDER = 10;
export const PER_DAY = 300;

// "ok" to check it, "sender" or "total" to say a limit is reached (once a day
// for the sender), "silent" for no reply after that, "repeat" for a message
// already answered, "failed" when the counters can't be reached.
export type WhatsAppLimit = "ok" | "sender" | "total" | "silent" | "repeat" | "failed";

const NOTE_MESSAGE = "INSERT INTO whatsapp_seen (id, day) VALUES (?, ?) ON CONFLICT (id) DO NOTHING RETURNING id";
const ADD_ONE =
  "INSERT INTO whatsapp_counts (day, sender, n) VALUES (?, ?, 1) " +
  "ON CONFLICT (day, sender) DO UPDATE SET n = n + 1 RETURNING n";
const NOTE_CHECKED =
  "INSERT INTO whatsapp_recent (sender, at) VALUES (?, ?) ON CONFLICT (sender) DO UPDATE SET at = excluded.at";
const LAST_CHECKED = "SELECT at FROM whatsapp_recent WHERE sender = ?";
// The day's total is a row of its own; a hash is never this short.
const TOTAL = "*";
const TIMEOUT_MS = 5_000;
const DAY_MS = 24 * 60 * 60 * 1000;

// A short message soon after one we checked is most likely a question about it
// ("è vero?"), which the answer already covers, so it gets no "how to use
// Bufala" reply (whatsapp-check.ts). For this alone, the time of each sender's
// last checked message is kept, and deleted by the hourly check once older.
export const FOLLOW_UP_MS = 5 * 60 * 1000;

type Env = Record<string, string | undefined>;
type Options = { fetcher?: typeof fetch; env?: Env; now?: Date };

// Senders and message IDs are stored only as keyed hashes, so the tables
// can't be turned back into numbers without the app secret.
function hash(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

// One statement on the usage database through Cloudflare's REST API; throws when it fails.
export async function query(
  db: { url: string; token: string },
  fetcher: typeof fetch,
  sql: string,
  params: (string | number)[],
): Promise<Record<string, unknown>[]> {
  const response = await fetcher(db.url, {
    method: "POST",
    headers: { authorization: `Bearer ${db.token}`, "content-type": "application/json" },
    body: JSON.stringify({ sql, params }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = (await response.json().catch(() => null)) as
    | { success?: boolean; result?: { results?: Record<string, unknown>[] }[] }
    | null;
  if (!response.ok || body?.success !== true) throw new Error(`http_${response.status}`);
  return body.result?.[0]?.results ?? [];
}

// `sender`: the ID Meta gives the person (their WhatsApp user ID, or their number).
export async function decideLimit(
  { messageId, sender }: { messageId: string; sender: string },
  { fetcher = fetch, env = process.env, now = new Date() }: Options = {},
): Promise<WhatsAppLimit> {
  const db = usageDatabase(env);
  const secret = env.WHATSAPP_APP_SECRET;
  if (!db || !secret) {
    console.error("WhatsApp limits: not set up");
    return "failed";
  }
  const day = italianDay(now);
  try {
    const noted = await query(db, fetcher, NOTE_MESSAGE, [hash(secret, `m:${messageId}`), day]);
    if (noted.length === 0) return "repeat";
    const [mine] = await query(db, fetcher, ADD_ONE, [day, hash(secret, `s:${sender}`)]);
    const n = Number(mine?.n);
    if (n > PER_SENDER + 1) return "silent";
    if (n === PER_SENDER + 1) return "sender";
    const [all] = await query(db, fetcher, ADD_ONE, [day, TOTAL]);
    return Number(all?.n) > PER_DAY ? "total" : "ok";
  } catch (error) {
    console.error("WhatsApp limits failed:", (error as Error)?.message ?? "unknown");
    return "failed";
  }
}

// Notes that a message from `sender` is being checked, for FOLLOW_UP_MS.
// Never throws: if it can't be noted, a question that follows gets the usual reply.
export async function noteChecked(
  sender: string,
  { fetcher = fetch, env = process.env, now = new Date() }: Options = {},
): Promise<void> {
  const db = usageDatabase(env);
  const secret = env.WHATSAPP_APP_SECRET;
  if (!db || !secret) return;
  await query(db, fetcher, NOTE_CHECKED, [hash(secret, `s:${sender}`), now.getTime()]).catch((error: Error) => {
    console.error("WhatsApp follow-up note failed:", error?.message ?? "unknown");
  });
}

// Whether a message from `sender` was checked in the last FOLLOW_UP_MS; false when it can't be told.
export async function checkedRecently(
  sender: string,
  { fetcher = fetch, env = process.env, now = new Date() }: Options = {},
): Promise<boolean> {
  const db = usageDatabase(env);
  const secret = env.WHATSAPP_APP_SECRET;
  if (!db || !secret) return false;
  try {
    const [row] = await query(db, fetcher, LAST_CHECKED, [hash(secret, `s:${sender}`)]);
    return row !== undefined && now.getTime() - Number(row.at) < FOLLOW_UP_MS;
  } catch (error) {
    console.error("WhatsApp follow-up lookup failed:", (error as Error)?.message ?? "unknown");
    return false;
  }
}

// Deletes the rows older than yesterday, so a counter is gone once the day
// after it ends, as the privacy notice says, and the follow-up times once
// they're past FOLLOW_UP_MS. Run by the hourly check (/api/health), so it
// happens even on days nobody writes. Never throws: a failed run is logged,
// and the next hour tries again.
export async function forgetOldDays({ fetcher = fetch, env = process.env, now = new Date() }: Options = {}): Promise<
  "done" | "not_set_up" | "failed"
> {
  const db = usageDatabase(env);
  if (!db) return "not_set_up";
  const yesterday = italianDay(new Date(now.getTime() - DAY_MS));
  // A failure hour ("2026-12-28T15") sorts after its day ("2026-12-28"), so it goes with that day's counters.
  const forget: [string, (string | number)[]][] = [
    ["DELETE FROM whatsapp_seen WHERE day < ?", [yesterday]],
    ["DELETE FROM whatsapp_counts WHERE day < ?", [yesterday]],
    ["DELETE FROM whatsapp_failures WHERE hour < ?", [yesterday]],
    ["DELETE FROM whatsapp_recent WHERE at < ?", [now.getTime() - FOLLOW_UP_MS]],
  ];
  let result: "done" | "failed" = "done";
  for (const [sql, params] of forget) {
    await query(db, fetcher, sql, params).catch((error: Error) => {
      console.error("WhatsApp limits clean-up failed:", error?.message ?? "unknown");
      result = "failed";
    });
  }
  return result;
}

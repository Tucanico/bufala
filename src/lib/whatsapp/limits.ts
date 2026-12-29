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
const FORGET = ["DELETE FROM whatsapp_seen WHERE day < ?", "DELETE FROM whatsapp_counts WHERE day < ?"];
// The day's total is a row of its own; a hash is never this short.
const TOTAL = "*";
const TIMEOUT_MS = 5_000;
const DAY_MS = 24 * 60 * 60 * 1000;

type Env = Record<string, string | undefined>;
type Options = { fetcher?: typeof fetch; env?: Env; now?: Date };

// Senders and message IDs are stored only as keyed hashes, so the tables
// can't be turned back into numbers without the app secret.
function hash(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

async function query(
  db: { url: string; token: string },
  fetcher: typeof fetch,
  sql: string,
  params: string[],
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

// Deletes the rows older than yesterday, so a counter is gone once the day
// after it ends, as the privacy notice says. Run by the hourly check
// (/api/health), so it happens even on days nobody writes. Never throws: a
// failed run is logged, and the next hour tries again.
export async function forgetOldDays({ fetcher = fetch, env = process.env, now = new Date() }: Options = {}): Promise<
  "done" | "not_set_up" | "failed"
> {
  const db = usageDatabase(env);
  if (!db) return "not_set_up";
  const yesterday = italianDay(new Date(now.getTime() - DAY_MS));
  let result: "done" | "failed" = "done";
  for (const sql of FORGET) {
    await query(db, fetcher, sql, [yesterday]).catch((error: Error) => {
      console.error("WhatsApp limits clean-up failed:", error?.message ?? "unknown");
      result = "failed";
    });
  }
  return result;
}

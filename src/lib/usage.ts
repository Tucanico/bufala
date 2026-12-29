import type { Verdict } from "./check/schema";

// Daily counts of checks, for grant reports: how many, by channel and by the
// answer's colour. One row per day, channel and colour (usage/schema.sql) in a
// Cloudflare D1 database kept in the EU, set up by hand as the README says.
// Nothing about the message or the person: no text, no address, no IP, and no
// time finer than the day. Until the three variables are set, nothing is counted.

export type Channel = "site" | "email" | "whatsapp";

const ADD_ONE =
  "INSERT INTO checks (day, channel, verdict, count) VALUES (?, ?, ?, 1) " +
  "ON CONFLICT (day, channel, verdict) DO UPDATE SET count = count + 1";
const TIMEOUT_MS = 5_000;

// The day in Italy, where the users are, so a report's days are theirs.
export function italianDay(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

type Env = Record<string, string | undefined>;
type Options = { fetcher?: typeof fetch; env?: Env; now?: Date };

// Where the queries go and the token that may make them, or null while the
// three variables aren't all set. Shared with the hourly check (health.ts).
export function usageDatabase(env: Env): { url: string; token: string } | null {
  const { USAGE_D1_ACCOUNT_ID: account, USAGE_D1_DATABASE_ID: database, USAGE_D1_TOKEN: token } = env;
  if (!account || !database || !token) return null;
  return { url: `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${database}/query`, token };
}

// Never throws: a lost count must not cost anyone their answer.
export async function countCheck(
  channel: Channel,
  verdict: Verdict,
  { fetcher = fetch, env = process.env, now = new Date() }: Options = {},
): Promise<"counted" | "not_set_up" | "failed"> {
  const db = usageDatabase(env);
  if (!db) return "not_set_up";
  try {
    const response = await fetcher(db.url, {
      method: "POST",
      headers: { authorization: `Bearer ${db.token}`, "content-type": "application/json" },
      body: JSON.stringify({ sql: ADD_ONE, params: [italianDay(now), channel, verdict] }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = (await response.json().catch(() => null)) as { success?: boolean } | null;
    if (!response.ok || body?.success !== true) {
      console.error(`Usage count failed: http_${response.status}`);
      return "failed";
    }
    return "counted";
  } catch (error) {
    console.error("Usage count failed:", (error as Error)?.name ?? "unknown");
    return "failed";
  }
}

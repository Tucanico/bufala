import type { Failure } from "./health";
import { italianDay, usageDatabase } from "./usage";
import { PER_DAY, query } from "./whatsapp/limits";

// What /api/status tells the founder's admin page about Bufala: the last
// hourly check, the checks counted, WhatsApp against its limits, and the
// problems the email Worker saw. Counts, codes and times only: never a
// message, an address, a number or a key. Read from the usage database
// (usage/schema.sql), so opening the admin page runs no probe and costs no
// Mistral call.

// Meta's free service replies per number and month (its pricing page, read 2026-12-29).
export const FREE_REPLIES_PER_MONTH = 1000;

// Dates set by hand, also in TODO.md: change both together.
export const DEADLINES = [
  { date: "2027-02-10", what: "Google Cloud free trial ends: upgrade billing, or Web Risk lookups stop" },
  { date: "2027-05-20", what: "Check all 33 organisations again (docs/data-review.md)" },
];

const SAVE_HEALTH =
  "INSERT INTO app_state (key, value, at) VALUES ('health', ?, ?) " +
  "ON CONFLICT (key) DO UPDATE SET value = excluded.value, at = excluded.at";
const FORGET_PROBLEMS = "DELETE FROM worker_problems WHERE day < ?";
const PROBLEM_DAYS = 31;
const DAY_MS = 24 * 60 * 60 * 1000;

type Options = { fetcher?: typeof fetch; env?: Record<string, string | undefined>; now?: Date };
type Counts = Record<string, Record<string, number>>;

const utcDay = (date: Date) => date.toISOString().slice(0, 10);

// Called by the hourly check (/api/health) with what it found, and, being the
// app's clock, it deletes the Worker's problems older than PROBLEM_DAYS.
// Never throws: a result that can't be saved is logged, and the next hour saves its own.
export async function saveHealth(
  failing: Failure[],
  { fetcher = fetch, env = process.env, now = new Date() }: Options = {},
): Promise<void> {
  const db = usageDatabase(env);
  if (!db) return;
  const statements: [string, (string | number)[]][] = [
    [SAVE_HEALTH, [JSON.stringify(failing), now.toISOString()]],
    [FORGET_PROBLEMS, [utcDay(new Date(now.getTime() - PROBLEM_DAYS * DAY_MS))]],
  ];
  for (const [sql, params] of statements) {
    await query(db, fetcher, sql, params).catch((error: Error) => {
      console.error("Status save failed:", error?.message ?? "unknown");
    });
  }
}

export type Status = {
  project: "bufala";
  version: string | null;
  generatedAt: string;
  health: { checkedAt: string; failing: Failure[] } | null;
  checks: { today: Counts; month: Counts } | null;
  whatsapp: {
    messagesToday: number;
    dayLimit: number;
    repliesThisMonth: number;
    freeRepliesPerMonth: number;
    failedReplies24h: Record<string, number>;
  } | null;
  workerProblems: { day: string; kind: string; detail: string; times: number; lastAt: string }[] | null;
  deadlines: typeof DEADLINES;
  // The parts that couldn't be read, so a null isn't taken for "nothing happened".
  errors: string[];
};

// Every part is read on its own: one that fails is null, and named in `errors`.
export async function readStatus({ fetcher = fetch, env = process.env, now = new Date() }: Options = {}): Promise<Status> {
  const today = italianDay(now);
  const monthStart = `${today.slice(0, 7)}-01`;
  const base = {
    project: "bufala" as const,
    version: env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null,
    generatedAt: now.toISOString(),
    deadlines: DEADLINES,
  };
  const db = usageDatabase(env);
  if (!db) {
    return { ...base, health: null, checks: null, whatsapp: null, workerProblems: null, errors: ["usage_not_set_up"] };
  }
  const read = (sql: string, params: (string | number)[]) => query(db, fetcher, sql, params);
  const [health, checks, whatsapp, workerProblems] = await Promise.allSettled([
    read("SELECT value, at FROM app_state WHERE key = 'health'", []).then(([row]) =>
      row ? { checkedAt: String(row.at), failing: JSON.parse(String(row.value)) as Failure[] } : null,
    ),
    read(
      "SELECT channel, verdict, SUM(count) AS month, SUM(CASE WHEN day = ? THEN count ELSE 0 END) AS today " +
        "FROM checks WHERE day >= ? GROUP BY channel, verdict",
      [today, monthStart],
    ).then((rows) => {
      const counts = { today: {} as Counts, month: {} as Counts };
      for (const row of rows) {
        for (const period of ["today", "month"] as const) {
          const n = Number(row[period]);
          if (n > 0) (counts[period][String(row.channel)] ??= {})[String(row.verdict)] = n;
        }
      }
      return counts;
    }),
    Promise.all([
      read("SELECT n FROM whatsapp_counts WHERE day = ? AND sender = '*'", [today]),
      read("SELECT SUM(n) AS n FROM whatsapp_replies WHERE day >= ?", [monthStart]),
      read("SELECT reason, SUM(n) AS n FROM whatsapp_failures WHERE hour >= ? GROUP BY reason ORDER BY reason", [
        new Date(now.getTime() - DAY_MS).toISOString().slice(0, 13),
      ]),
    ]).then(([[total], [replies], failures]) => ({
      messagesToday: Number(total?.n ?? 0),
      dayLimit: PER_DAY,
      repliesThisMonth: Number(replies?.n ?? 0),
      freeRepliesPerMonth: FREE_REPLIES_PER_MONTH,
      failedReplies24h: Object.fromEntries(failures.map((row) => [String(row.reason), Number(row.n)])),
    })),
    read("SELECT day, kind, detail, n, last_at FROM worker_problems WHERE day >= ? ORDER BY day DESC, kind", [
      utcDay(new Date(now.getTime() - 6 * DAY_MS)),
    ]).then((rows) =>
      rows.map((row) => ({
        day: String(row.day),
        kind: String(row.kind),
        detail: String(row.detail),
        times: Number(row.n),
        lastAt: String(row.last_at),
      })),
    ),
  ]);
  const parts = { health, checks, whatsapp, workerProblems };
  const errors = Object.entries(parts)
    .filter(([, result]) => result.status === "rejected")
    .map(([name]) => `${name}_unreadable`);
  const value = <T,>(result: PromiseSettledResult<T>) => (result.status === "fulfilled" ? result.value : null);
  return {
    ...base,
    health: value(health),
    checks: value(checks),
    whatsapp: value(whatsapp),
    workerProblems: value(workerProblems),
    errors,
  };
}

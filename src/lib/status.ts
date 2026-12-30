import type { Verdict } from "./check/schema";
import type { Failure } from "./health";
import { type Channel, italianDay, usageDatabase } from "./usage";
import { PER_DAY, query } from "./whatsapp/limits";

// What /api/status tells the founder's admin page about Bufala: the last
// hourly check, the checks counted, WhatsApp against its limits, and the
// problems the email Worker saw. Counts, codes and times only: never a
// message, an address, a number or a key. Read from the usage database
// (usage/schema.sql), so opening the admin page runs no probe and costs no
// Mistral call. The shape is the one every app of the founder's shares:
// https://github.com/Tucanico/tucanico-dev/blob/main/docs/status-format.md
// (version 1). Bufala decides here what is a problem; the page only shows it.

// Meta's free service replies per number and month (its pricing page, read 2026-12-29).
export const FREE_REPLIES_PER_MONTH = 1000;

// Dates set by hand, also in TODO.md: change both together.
export const DEADLINES = [
  { id: "google-trial-end", date: "2027-02-10", what: "Google Cloud free trial ends: upgrade billing, or Web Risk lookups stop" },
  { id: "organisations-review", date: "2027-05-20", what: "Check all 33 organisations again (docs/data-review.md)" },
];

// The Worker calls every hour; past this, it didn't run or couldn't reach the app.
const HOURLY_CHECK_MAX_AGE_MS = 75 * 60 * 1000;
// The share of a limit from which it's a warning.
const WARN_FROM = 0.8;

// The hourly check's parts, without whatsapp_replies: the failed replies of
// the last 24 hours have their own item, and a problem is shown once.
const SERVICES: { part: Failure["part"]; label: string }[] = [
  { part: "mistral", label: "Mistral" },
  { part: "web_risk", label: "Web Risk" },
  { part: "usage", label: "Usage database" },
  { part: "whatsapp", label: "WhatsApp number" },
];
const PERIODS = [
  { period: "today", label: "today" },
  { period: "month", label: "this month" },
] as const;
const CHANNELS: { channel: Channel; label: string }[] = [
  { channel: "site", label: "Checks on the site" },
  { channel: "email", label: "Checks by email" },
  { channel: "whatsapp", label: "Checks by WhatsApp" },
];
const VERDICTS: { verdict: Verdict; label: string }[] = [
  { verdict: "scam", label: "scam" },
  { verdict: "suspicious", label: "suspicious" },
  { verdict: "no_signs", label: "no signs" },
];
// The kinds in email-worker/src/alerts.js; one not listed here shows as it is.
const WORKER_PROBLEMS: Record<string, string> = {
  limits: "daily counters failed",
  check: "no answer from the app for an email",
  reply: "replies refused",
  alert_failed: "alert email not sent",
  "health:app": "hourly check couldn't reach the app",
};

const SAVE_HEALTH =
  "INSERT INTO app_state (key, value, at) VALUES ('health', ?, ?) " +
  "ON CONFLICT (key) DO UPDATE SET value = excluded.value, at = excluded.at";
const FORGET_PROBLEMS = "DELETE FROM worker_problems WHERE day < ?";
const PROBLEM_DAYS = 31;
const DAY_MS = 24 * 60 * 60 * 1000;

type Options = { fetcher?: typeof fetch; env?: Record<string, string | undefined>; now?: Date };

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

type Level = "ok" | "warning" | "error" | "unknown";
type Item = { id: string; label: string; value: string | number; level?: Level; detail?: string; at?: string };
type Usage = { id: string; label: string; used: number | null; limit: number; level: Level; detail?: string };

export type Status = {
  schema: 1;
  app: "bufala";
  generatedAt: string;
  deploy: { version: string | null; detail?: string };
  usage: Usage[];
  sections: { title: string; items: Item[] }[];
  deadlines: typeof DEADLINES;
};

type Row = Record<string, unknown>;
type Read<T> = { ok: true; value: T } | { ok: false; code: string };

// A part that can't be read keeps its place in the answer, with why.
const notRead = (code: string) => ({ value: "Not read", level: "unknown" as const, detail: code });

function errorCode(error: unknown): string {
  if (!(error instanceof Error)) return "unreadable";
  if (error.name === "TimeoutError") return "timeout";
  if (error instanceof SyntaxError) return "unreadable";
  return /^http_\d+$/.test(error.message) ? error.message : "unreachable";
}

function healthItems(health: Read<{ checkedAt: string; failing: Failure[] } | null>, now: Date): Item[] {
  const services = (rest: (part: Failure["part"]) => Omit<Item, "id" | "label">): Item[] =>
    SERVICES.map(({ part, label }) => ({ id: `service-${part}`, label, ...rest(part) }));
  const hourly = { id: "hourly-check", label: "Hourly check" };
  if (!health.ok) return [{ ...hourly, ...notRead(health.code) }, ...services(() => notRead(health.code))];
  if (!health.value) {
    return [{ ...hourly, value: "Never ran", level: "error" }, ...services(() => ({ value: "Not checked yet" }))];
  }
  const { checkedAt: at, failing } = health.value;
  const silent = now.getTime() - Date.parse(at) > HOURLY_CHECK_MAX_AGE_MS;
  return [
    silent
      ? { ...hourly, value: "Stopped", level: "error", detail: "The Worker didn't run or couldn't reach the app", at }
      : { ...hourly, value: "Running", level: "ok", at },
    // Also when the check is silent: its last result, with its time, so one problem isn't shown as many.
    ...services((part) => {
      const failure = failing.find((f) => f.part === part);
      return failure ? { value: "Failing", level: "error", detail: failure.error, at } : { value: "Working", level: "ok", at };
    }),
  ];
}

function checkItems(checks: Read<Row[]>): Item[] {
  return PERIODS.flatMap(({ period, label: when }) =>
    CHANNELS.map(({ channel, label }) => {
      const item = { id: `checks-${period}-${channel}`, label: `${label} ${when}` };
      if (!checks.ok) return { ...item, ...notRead(checks.code) };
      const counts = VERDICTS.flatMap(({ verdict, label: name }) => {
        const n = Number(checks.value.find((row) => row.channel === channel && row.verdict === verdict)?.[period] ?? 0);
        return n > 0 ? [`${n} ${name}`] : [];
      });
      return { ...item, value: counts.join(", ") || "None" };
    }),
  );
}

function failedReplyItem(failures: Read<Row[]>): Item {
  const item = { id: "whatsapp-failed-replies", label: "WhatsApp replies that failed in 24 hours" };
  if (!failures.ok) return { ...item, ...notRead(failures.code) };
  const total = failures.value.reduce((sum, row) => sum + Number(row.n), 0);
  if (total === 0) return { ...item, value: 0, level: "ok" };
  return { ...item, value: total, level: "warning", detail: failures.value.map((row) => `${row.reason} x${row.n}`).join(", ") };
}

function workerItems(problems: Read<Row[]>, now: Date): Item[] {
  const all = { id: "worker-problems", label: "Email worker problems in 7 days" };
  if (!problems.ok) return [{ ...all, ...notRead(problems.code) }];
  // The Worker also notes the failing services it emails about, which the
  // Health and WhatsApp sections show already. Only an app it couldn't reach
  // (health:app) is known to it alone.
  const own = problems.value.filter(({ kind }) => kind === "health:app" || !String(kind).startsWith("health:"));
  if (own.length === 0) return [{ ...all, value: "None", level: "ok" }];
  return own.map((row) => {
    const kind = String(row.kind);
    const at = String(row.last_at);
    // Older ones stay listed without a level, so a fixed problem doesn't count for a week.
    const recent = now.getTime() - Date.parse(at) <= DAY_MS;
    return {
      id: `worker-${row.day}-${kind.replace(":", "-")}`,
      label: `Email worker, ${row.day}: ${WORKER_PROBLEMS[kind] ?? kind}`,
      value: Number(row.n) === 1 ? "Once" : `${row.n} times`,
      ...(recent && { level: "warning" as const }),
      detail: String(row.detail),
      at,
    };
  });
}

function limitUsage(id: string, label: string, limit: number, count: Read<Row[]>): Usage {
  if (!count.ok) return { id, label, used: null, limit, level: "unknown", detail: count.code };
  const used = Number(count.value[0]?.n ?? 0);
  return { id, label, used, limit, level: used >= limit ? "error" : used >= limit * WARN_FROM ? "warning" : "ok" };
}

// Every part is read on its own: one that fails is "unknown" in its place, and the rest still shows.
export async function readStatus({ fetcher = fetch, env = process.env, now = new Date() }: Options = {}): Promise<Status> {
  const today = italianDay(now);
  const monthStart = `${today.slice(0, 7)}-01`;
  const db = usageDatabase(env);
  const read = async <T = Row[],>(
    sql: string,
    params: (string | number)[],
    parse: (rows: Row[]) => T = (rows) => rows as T,
  ): Promise<Read<T>> => {
    if (!db) return { ok: false, code: "not_set_up" };
    try {
      return { ok: true, value: parse(await query(db, fetcher, sql, params)) };
    } catch (error) {
      return { ok: false, code: errorCode(error) };
    }
  };
  const [health, checks, messages, replies, failures, problems] = await Promise.all([
    read("SELECT value, at FROM app_state WHERE key = 'health'", [], ([row]) =>
      row ? { checkedAt: String(row.at), failing: JSON.parse(String(row.value)) as Failure[] } : null,
    ),
    read(
      "SELECT channel, verdict, SUM(count) AS month, SUM(CASE WHEN day = ? THEN count ELSE 0 END) AS today " +
        "FROM checks WHERE day >= ? GROUP BY channel, verdict",
      [today, monthStart],
    ),
    read("SELECT n FROM whatsapp_counts WHERE day = ? AND sender = '*'", [today]),
    read("SELECT SUM(n) AS n FROM whatsapp_replies WHERE day >= ?", [monthStart]),
    read("SELECT reason, SUM(n) AS n FROM whatsapp_failures WHERE hour >= ? GROUP BY reason ORDER BY reason", [
      new Date(now.getTime() - DAY_MS).toISOString().slice(0, 13),
    ]),
    read("SELECT day, kind, detail, n, last_at FROM worker_problems WHERE day >= ? ORDER BY day DESC, kind", [
      utcDay(new Date(now.getTime() - 6 * DAY_MS)),
    ]),
  ]);
  const commit = env.VERCEL_GIT_COMMIT_MESSAGE?.split("\n")[0].trim();
  return {
    schema: 1,
    app: "bufala",
    generatedAt: now.toISOString(),
    deploy: { version: env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null, ...(commit && { detail: commit }) },
    usage: [
      limitUsage("whatsapp-messages", "WhatsApp messages today", PER_DAY, messages),
      limitUsage("whatsapp-replies", "Free WhatsApp replies this month", FREE_REPLIES_PER_MONTH, replies),
    ],
    sections: [
      { title: "Health", items: healthItems(health, now) },
      { title: "Checks made by users", items: checkItems(checks) },
      { title: "WhatsApp", items: [failedReplyItem(failures)] },
      { title: "Email worker", items: workerItems(problems, now) },
    ],
    deadlines: DEADLINES,
  };
}

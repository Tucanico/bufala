import { afterEach, describe, expect, test, vi } from "vitest";
import { GET } from "../src/app/api/status/route";
import { DEADLINES, readStatus, saveHealth } from "../src/lib/status";
import { fakeD1, USAGE_ENV } from "./fake-d1";

const TOKEN = "status-token";
const NOW = new Date("2026-12-29T15:00:00Z");
const call = (authorization: string) => GET(new Request("https://bufala.app/api/status", { headers: { authorization } }));

describe("the status endpoint", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  test("answers only STATUS_TOKEN, not the Worker's secret, and is never cached", async () => {
    vi.stubEnv("STATUS_TOKEN", "");
    vi.stubEnv("EMAIL_CHECK_SECRET", "worker-secret");
    expect((await call(`Bearer ${TOKEN}`)).status).toBe(503);
    vi.stubEnv("STATUS_TOKEN", TOKEN);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect((await call("Bearer worker-secret")).status).toBe(401);
    for (const [key, value] of Object.entries(USAGE_ENV)) vi.stubEnv(key, value);
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "d6732b6aabbccdd");
    vi.stubGlobal("fetch", fakeD1().fetcher);
    const response = await call(`Bearer ${TOKEN}`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ project: "bufala", version: "d6732b6", errors: [] });
  });
});

describe("what the status says", () => {
  test("the last hourly check, this month's checks, WhatsApp against its limits and the Worker's problems", async () => {
    const { db, fetcher } = fakeD1();
    const seed = (sql: string, ...rows: (string | number)[][]) => rows.forEach((row) => db.prepare(sql).run(...row));
    seed(
      "INSERT INTO checks (day, channel, verdict, count) VALUES (?, ?, ?, ?)",
      ["2026-11-30", "site", "scam", 9],
      ["2026-12-03", "site", "scam", 2],
      ["2026-12-29", "site", "scam", 1],
      ["2026-12-29", "whatsapp", "safe", 3],
      ["2026-12-10", "email", "suspicious", 4],
    );
    seed("INSERT INTO whatsapp_counts (day, sender, n) VALUES (?, ?, ?)", ["2026-12-29", "*", 5], ["2026-12-29", "hash", 2]);
    seed("INSERT INTO whatsapp_replies (day, n) VALUES (?, ?)", ["2026-11-30", 50], ["2026-12-01", 7], ["2026-12-29", 6]);
    seed(
      "INSERT INTO whatsapp_failures (hour, reason, n) VALUES (?, ?, ?)",
      ["2026-12-28T10", "code_131026", 1],
      ["2026-12-28T16", "code_131042", 1],
      ["2026-12-29T14", "code_131042", 2],
    );
    seed(
      "INSERT INTO worker_problems (day, kind, detail, n, last_at) VALUES (?, ?, ?, ?, ?)",
      ["2026-12-20", "check", "http_500", 1, "2026-12-20T09:00:00.000Z"],
      ["2026-12-28", "reply", "E_SEND", 3, "2026-12-28T12:00:00.000Z"],
      ["2026-12-29", "health:app", "app unreachable", 2, "2026-12-29T14:00:00.000Z"],
    );
    await saveHealth([{ part: "web_risk", error: "http_403" }], { fetcher, env: USAGE_ENV, now: new Date("2026-12-29T14:00:05Z") });

    expect(await readStatus({ fetcher, env: { ...USAGE_ENV, VERCEL_GIT_COMMIT_SHA: "abcdef123" }, now: NOW })).toEqual({
      project: "bufala",
      version: "abcdef1",
      generatedAt: "2026-12-29T15:00:00.000Z",
      health: { checkedAt: "2026-12-29T14:00:05.000Z", failing: [{ part: "web_risk", error: "http_403" }] },
      checks: {
        today: { site: { scam: 1 }, whatsapp: { safe: 3 } },
        month: { site: { scam: 3 }, whatsapp: { safe: 3 }, email: { suspicious: 4 } },
      },
      whatsapp: {
        messagesToday: 5,
        dayLimit: 300,
        repliesThisMonth: 13,
        freeRepliesPerMonth: 1000,
        failedReplies24h: { code_131042: 3 },
      },
      workerProblems: [
        { day: "2026-12-29", kind: "health:app", detail: "app unreachable", times: 2, lastAt: "2026-12-29T14:00:00.000Z" },
        { day: "2026-12-28", kind: "reply", detail: "E_SEND", times: 3, lastAt: "2026-12-28T12:00:00.000Z" },
      ],
      deadlines: DEADLINES,
      errors: [],
    });
  });

  test("before anything happened: no check yet, empty counts", async () => {
    const { fetcher } = fakeD1();
    expect(await readStatus({ fetcher, env: USAGE_ENV, now: NOW })).toMatchObject({
      health: null,
      checks: { today: {}, month: {} },
      whatsapp: { messagesToday: 0, repliesThisMonth: 0, failedReplies24h: {} },
      workerProblems: [],
      errors: [],
    });
  });

  test("a part that can't be read is null and named, and the rest still shows", async () => {
    const { fetcher } = fakeD1();
    const status = await readStatus({ fetcher: failingOn("worker_problems", fetcher), env: USAGE_ENV, now: NOW });
    expect(status.workerProblems).toBeNull();
    expect(status.errors).toEqual(["workerProblems_unreadable"]);
    expect(status.checks).toEqual({ today: {}, month: {} });
    expect(await readStatus({ fetcher, env: {}, now: NOW })).toMatchObject({
      health: null,
      checks: null,
      whatsapp: null,
      workerProblems: null,
      deadlines: DEADLINES,
      errors: ["usage_not_set_up"],
    });
  });

  test("each hourly result replaces the last, and the Worker's problems go after 31 days", async () => {
    const { db, fetcher } = fakeD1();
    db.prepare("INSERT INTO worker_problems (day, kind, detail, n, last_at) VALUES (?, ?, ?, ?, ?)").run("2026-11-27", "check", "http_500", 1, "x");
    db.prepare("INSERT INTO worker_problems (day, kind, detail, n, last_at) VALUES (?, ?, ?, ?, ?)").run("2026-11-28", "check", "http_500", 1, "x");
    await saveHealth([{ part: "mistral", error: "http_401" }], { fetcher, env: USAGE_ENV, now: new Date("2026-12-29T13:00:00Z") });
    await saveHealth([], { fetcher, env: USAGE_ENV, now: new Date("2026-12-29T14:00:00Z") });
    expect(db.prepare("SELECT * FROM app_state").all()).toEqual([{ key: "health", value: "[]", at: "2026-12-29T14:00:00.000Z" }]);
    expect(db.prepare("SELECT day FROM worker_problems").all()).toEqual([{ day: "2026-11-28" }]);
  });

  test("saving never throws", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const lost = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    await expect(saveHealth([], { fetcher: lost, env: USAGE_ENV })).resolves.toBeUndefined();
    await expect(saveHealth([], { fetcher: lost, env: {} })).resolves.toBeUndefined();
    error.mockRestore();
  });
});

// D1 answers a query on a missing table with an error, as the real one does.
function failingOn(table: string, fetcher: typeof fetch): typeof fetch {
  return (async (url: string | URL | Request, init?: RequestInit) =>
    String(init?.body).includes(table)
      ? Response.json({ success: false, errors: [{ message: `no such table: ${table}` }] }, { status: 400 })
      : fetcher(url, init)) as typeof fetch;
}

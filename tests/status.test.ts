import { afterEach, describe, expect, test, vi } from "vitest";
import { GET } from "../src/app/api/status/route";
import type { Failure } from "../src/lib/health";
import { DEADLINES, readStatus, saveHealth, type Status } from "../src/lib/status";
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
    expect(await response.json()).toMatchObject({ schema: 1, app: "bufala", deploy: { version: "d6732b6" } });
  });
});

const itemsOf = (status: Status) => status.sections.flatMap((section) => section.items);
const item = (status: Status, id: string) => itemsOf(status).find((i) => i.id === id);
const PROBLEM = "INSERT INTO worker_problems (day, kind, detail, n, last_at) VALUES (?, ?, ?, ?, ?)";

describe("what the status says", () => {
  test("the whole answer, in the shared format", async () => {
    const { db, fetcher } = fakeD1();
    const seed = (sql: string, ...rows: (string | number)[][]) => rows.forEach((row) => db.prepare(sql).run(...row));
    seed(
      "INSERT INTO checks (day, channel, verdict, count) VALUES (?, ?, ?, ?)",
      ["2026-11-30", "site", "scam", 9],
      ["2026-12-03", "site", "scam", 2],
      ["2026-12-29", "site", "scam", 1],
      ["2026-12-29", "site", "suspicious", 2],
      ["2026-12-29", "whatsapp", "no_signs", 3],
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
      PROBLEM,
      ["2026-12-20", "check", "http_500", 1, "2026-12-20T09:00:00.000Z"],
      ["2026-12-28", "reply", "E_SEND", 3, "2026-12-28T12:00:00.000Z"],
      ["2026-12-29", "health:app", "app unreachable", 1, "2026-12-29T14:00:00.000Z"],
      ["2026-12-29", "health:web_risk", "web_risk http_403", 1, "2026-12-29T14:00:00.000Z"],
    );
    const failing: Failure[] = [
      { part: "web_risk", error: "http_403" },
      { part: "whatsapp_replies", error: "code_131042 x2" },
    ];
    await saveHealth(failing, { fetcher, env: USAGE_ENV, now: new Date("2026-12-29T14:00:05Z") });

    const at = "2026-12-29T14:00:05.000Z";
    const env = { ...USAGE_ENV, VERCEL_GIT_COMMIT_SHA: "abcdef123", VERCEL_GIT_COMMIT_MESSAGE: "fix: something\n\nWhy." };
    expect(await readStatus({ fetcher, env, now: NOW })).toEqual({
      schema: 1,
      app: "bufala",
      generatedAt: "2026-12-29T15:00:00.000Z",
      deploy: { version: "abcdef1", detail: "fix: something" },
      usage: [
        { id: "whatsapp-messages", label: "WhatsApp messages today", used: 5, limit: 300, level: "ok" },
        { id: "whatsapp-replies", label: "Free WhatsApp replies this month", used: 13, limit: 1000, level: "ok" },
      ],
      sections: [
        {
          title: "Health",
          items: [
            { id: "hourly-check", label: "Hourly check", value: "Running", level: "ok", at },
            { id: "service-mistral", label: "Mistral", value: "Working", level: "ok", at },
            { id: "service-web_risk", label: "Web Risk", value: "Failing", level: "error", detail: "http_403", at },
            { id: "service-usage", label: "Usage database", value: "Working", level: "ok", at },
            { id: "service-whatsapp", label: "WhatsApp number", value: "Working", level: "ok", at },
          ],
        },
        {
          title: "Checks made by users",
          items: [
            { id: "checks-today-site", label: "Checks on the site today", value: "1 scam, 2 suspicious" },
            { id: "checks-today-email", label: "Checks by email today", value: "None" },
            { id: "checks-today-whatsapp", label: "Checks by WhatsApp today", value: "3 no signs" },
            { id: "checks-month-site", label: "Checks on the site this month", value: "3 scam, 2 suspicious" },
            { id: "checks-month-email", label: "Checks by email this month", value: "4 suspicious" },
            { id: "checks-month-whatsapp", label: "Checks by WhatsApp this month", value: "3 no signs" },
          ],
        },
        {
          title: "WhatsApp",
          items: [
            {
              id: "whatsapp-failed-replies",
              label: "WhatsApp replies that failed in 24 hours",
              value: 3,
              level: "warning",
              detail: "code_131042 x3",
            },
          ],
        },
        {
          title: "Email worker",
          items: [
            {
              id: "worker-2026-12-29-health-app",
              label: "Email worker, 2026-12-29: hourly check couldn't reach the app",
              value: "Once",
              level: "warning",
              detail: "app unreachable",
              at: "2026-12-29T14:00:00.000Z",
            },
            // More than 24 hours old: listed, but no longer a problem.
            {
              id: "worker-2026-12-28-reply",
              label: "Email worker, 2026-12-28: replies refused",
              value: "3 times",
              detail: "E_SEND",
              at: "2026-12-28T12:00:00.000Z",
            },
          ],
        },
      ],
      deadlines: DEADLINES,
    });
  });

  test("before anything happened: only the hourly check that never ran is a problem", async () => {
    const { fetcher } = fakeD1();
    const status = await readStatus({ fetcher, env: USAGE_ENV, now: NOW });
    expect(status.deploy).toEqual({ version: null });
    expect(status.usage.map(({ used, level }) => [used, level])).toEqual([[0, "ok"], [0, "ok"]]);
    expect(itemsOf(status).filter(({ level }) => level && level !== "ok")).toEqual([
      { id: "hourly-check", label: "Hourly check", value: "Never ran", level: "error" },
    ]);
    expect(item(status, "worker-problems")).toMatchObject({ value: "None", level: "ok" });
  });

  test("an hourly check silent for over 75 minutes is one error, and the services keep their last result", async () => {
    const { fetcher } = fakeD1();
    await saveHealth([], { fetcher, env: USAGE_ENV, now: new Date("2026-12-29T13:45:00Z") });
    const read = (now: string) => readStatus({ fetcher, env: USAGE_ENV, now: new Date(now) });
    expect(item(await read("2026-12-29T15:00:00Z"), "hourly-check")).toMatchObject({ value: "Running", level: "ok" });
    const silent = await read("2026-12-29T15:00:01Z");
    expect(item(silent, "hourly-check")).toMatchObject({ value: "Stopped", level: "error", at: "2026-12-29T13:45:00.000Z" });
    expect(item(silent, "service-mistral")).toMatchObject({ value: "Working", level: "ok", at: "2026-12-29T13:45:00.000Z" });
  });

  test.each([
    [239, 799, "ok"],
    [240, 800, "warning"],
    [299, 999, "warning"],
    [300, 1000, "error"],
  ])("%i messages today and %i replies this month: %s", async (messages, replies, level) => {
    const { db, fetcher } = fakeD1();
    db.prepare("INSERT INTO whatsapp_counts (day, sender, n) VALUES ('2026-12-29', '*', ?)").run(messages);
    db.prepare("INSERT INTO whatsapp_replies (day, n) VALUES ('2026-12-29', ?)").run(replies);
    const { usage } = await readStatus({ fetcher, env: USAGE_ENV, now: NOW });
    expect(usage.map((u) => [u.used, u.level])).toEqual([[messages, level], [replies, level]]);
  });

  test("a part that can't be read is unknown in its place, and the rest still shows", async () => {
    const { fetcher } = fakeD1();
    const status = await readStatus({ fetcher: failingOn("whatsapp_replies", fetcher), env: USAGE_ENV, now: NOW });
    expect(status.usage[1]).toMatchObject({ used: null, level: "unknown", detail: "http_400" });
    expect(status.usage[0]).toMatchObject({ used: 0, level: "ok" });
    const worker = await readStatus({ fetcher: failingOn("worker_problems", fetcher), env: USAGE_ENV, now: NOW });
    expect(item(worker, "worker-problems")).toMatchObject({ value: "Not read", level: "unknown", detail: "http_400" });
  });

  test("with no database every part is unknown, and none is left out", async () => {
    const { fetcher } = fakeD1();
    const status = await readStatus({ fetcher, env: {}, now: NOW });
    expect(status.sections.map(({ items }) => items.length)).toEqual([5, 6, 1, 1]);
    for (const part of [...status.usage, ...itemsOf(status)]) expect(part).toMatchObject({ level: "unknown", detail: "not_set_up" });
    expect(status.deadlines).toEqual(DEADLINES);
  });

  test("every id is unique in the answer", async () => {
    const { db, fetcher } = fakeD1();
    for (const kind of ["limits", "check"]) db.prepare(PROBLEM).run("2026-12-29", kind, "x", 1, "2026-12-29T14:00:00.000Z");
    const status = await readStatus({ fetcher, env: USAGE_ENV, now: NOW });
    const ids = [...status.usage, ...itemsOf(status), ...status.deadlines].map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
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

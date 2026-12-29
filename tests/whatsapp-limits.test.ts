import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, test, vi } from "vitest";
import { decideLimit, PER_DAY, PER_SENDER } from "../src/lib/whatsapp/limits";

// The counters run against a real SQLite database made from usage/schema.sql,
// behind a stand-in for D1's REST API, so the SQL itself is tested.
const ENV = { USAGE_D1_ACCOUNT_ID: "acc", USAGE_D1_DATABASE_ID: "db", USAGE_D1_TOKEN: "tok", WHATSAPP_APP_SECRET: "secret" };

function fakeD1() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("usage/schema.sql", "utf8"));
  const sent: { sql: string; params: string[] }[] = [];
  const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const { sql, params } = JSON.parse(String(init?.body)) as { sql: string; params: string[] };
    sent.push({ sql, params });
    const statement = db.prepare(sql);
    const results = /\bRETURNING\b/.test(sql) ? statement.all(...params) : (statement.run(...params), []);
    return Response.json({ success: true, result: [{ results, success: true }] });
  });
  return { db, sent, fetcher: fetcher as unknown as typeof fetch };
}

const at = (iso: string) => new Date(iso);
const NOON = at("2026-12-29T11:00:00Z");

describe("the WhatsApp limits", () => {
  test("a message delivered again is answered once", async () => {
    const { fetcher } = fakeD1();
    const message = { messageId: "wamid.1", sender: "39333" };
    expect(await decideLimit(message, { fetcher, env: ENV, now: NOON })).toBe("ok");
    expect(await decideLimit(message, { fetcher, env: ENV, now: NOON })).toBe("repeat");
  });

  test("ten checks a day per sender, then one notice, then silence; the next day starts again", async () => {
    const { fetcher } = fakeD1();
    const answers: string[] = [];
    for (let i = 1; i <= PER_SENDER + 3; i++) {
      answers.push(await decideLimit({ messageId: `m${i}`, sender: "39333" }, { fetcher, env: ENV, now: NOON }));
    }
    expect(answers).toEqual([...Array(PER_SENDER).fill("ok"), "sender", "silent", "silent"]);
    // Someone else still gets their checks.
    expect(await decideLimit({ messageId: "other", sender: "39444" }, { fetcher, env: ENV, now: NOON })).toBe("ok");
    expect(await decideLimit({ messageId: "next", sender: "39333" }, { fetcher, env: ENV, now: at("2026-12-30T11:00:00Z") })).toBe("ok");
  });

  test("past the day's total, everyone is told", async () => {
    const { db, fetcher } = fakeD1();
    db.prepare("INSERT INTO whatsapp_counts (day, sender, n) VALUES ('2026-12-29', '*', ?)").run(PER_DAY);
    expect(await decideLimit({ messageId: "m", sender: "39333" }, { fetcher, env: ENV, now: NOON })).toBe("total");
  });

  test("the day is Italy's, and only hashes are stored", async () => {
    const { db, sent, fetcher } = fakeD1();
    // 23:30 UTC on 31 December is already 1 January in Italy.
    await decideLimit({ messageId: "wamid.HBgM", sender: "393331234567" }, { fetcher, env: ENV, now: at("2026-12-31T23:30:00Z") });
    const rows = JSON.stringify([db.prepare("SELECT * FROM whatsapp_seen").all(), db.prepare("SELECT * FROM whatsapp_counts").all()]);
    expect(rows).toContain("2027-01-01");
    expect(rows).not.toMatch(/wamid|393331234567/);
    expect(JSON.stringify(sent)).not.toMatch(/wamid|393331234567/);
  });

  test("on the day's first check, rows older than yesterday go", async () => {
    const { db, fetcher } = fakeD1();
    for (const day of ["2026-12-27", "2026-12-28"]) {
      db.prepare("INSERT INTO whatsapp_seen (id, day) VALUES (?, ?)").run(`id-${day}`, day);
      db.prepare("INSERT INTO whatsapp_counts (day, sender, n) VALUES (?, '*', 5)").run(day);
    }
    await decideLimit({ messageId: "m", sender: "39333" }, { fetcher, env: ENV, now: NOON });
    expect(db.prepare("SELECT day FROM whatsapp_seen ORDER BY day").all().map((r) => r.day)).toEqual(["2026-12-28", "2026-12-29"]);
    expect(db.prepare("SELECT DISTINCT day FROM whatsapp_counts ORDER BY day").all().map((r) => r.day)).toEqual(["2026-12-28", "2026-12-29"]);
  });

  test("without the database or the secret, or when D1 fails, nothing is checked", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { fetcher } = fakeD1();
    const message = { messageId: "m", sender: "39333" };
    expect(await decideLimit(message, { fetcher, env: { ...ENV, USAGE_D1_TOKEN: "" } })).toBe("failed");
    expect(await decideLimit(message, { fetcher, env: { ...ENV, WHATSAPP_APP_SECRET: undefined } })).toBe("failed");
    for (const answer of [
      async () => new Response("down", { status: 500 }),
      async () => Response.json({ success: false }),
      async () => {
        throw new TypeError("fetch failed");
      },
    ]) {
      expect(await decideLimit(message, { fetcher: answer as unknown as typeof fetch, env: ENV })).toBe("failed");
    }
    error.mockRestore();
  });
});

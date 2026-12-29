import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { vi } from "vitest";

// The usage database as a real SQLite database made from usage/schema.sql, so
// the SQL itself is tested: behind a stand-in for D1's REST API (the app) and
// as a D1 binding (the email Worker).
export const USAGE_ENV = { USAGE_D1_ACCOUNT_ID: "acc", USAGE_D1_DATABASE_ID: "db", USAGE_D1_TOKEN: "tok" };

export function fakeD1() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("usage/schema.sql", "utf8"));
  const sent: { sql: string; params: (string | number)[] }[] = [];
  const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const { sql, params } = JSON.parse(String(init?.body)) as { sql: string; params: (string | number)[] };
    sent.push({ sql, params });
    const statement = db.prepare(sql);
    const results = /^SELECT\b|\bRETURNING\b/.test(sql) ? statement.all(...params) : (statement.run(...params), []);
    return Response.json({ success: true, result: [{ results, success: true }] });
  });
  const binding = {
    prepare: (sql: string) => ({
      bind: (...params: (string | number)[]) => ({
        run: async () => (db.prepare(sql).run(...params), { success: true }),
      }),
    }),
  };
  return { db, sent, fetcher: fetcher as unknown as typeof fetch, binding };
}

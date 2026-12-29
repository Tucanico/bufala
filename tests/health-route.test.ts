import { afterEach, describe, expect, test, vi } from "vitest";
import { POST } from "../src/app/api/health/route";
import { findFailures } from "../src/lib/health";

const SECRET = "test-secret";
const USAGE = { USAGE_D1_ACCOUNT_ID: "acc", USAGE_D1_DATABASE_ID: "db", USAGE_D1_TOKEN: "tok" };
const WHATSAPP = { WHATSAPP_ACCESS_TOKEN: "wa", WHATSAPP_PHONE_NUMBER_ID: "111" };
const call = (authorization: string) =>
  POST(new Request("https://bufala.app/api/health", { method: "POST", headers: { authorization } }));

describe("the health endpoint", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  test("answers only the Worker", async () => {
    vi.stubEnv("EMAIL_CHECK_SECRET", "");
    expect((await call(`Bearer ${SECRET}`)).status).toBe(503);
    vi.stubEnv("EMAIL_CHECK_SECRET", SECRET);
    expect((await call("Bearer wrong")).status).toBe(401);
  });

  test("lists the failing services", async () => {
    vi.stubEnv("EMAIL_CHECK_SECRET", SECRET);
    vi.stubEnv("MISTRAL_API_KEY", "m");
    vi.stubEnv("WEB_RISK_API_KEY", "w");
    for (const [key, value] of Object.entries({ ...USAGE, ...WHATSAPP })) vi.stubEnv(key, value);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.includes("webrisk") ? new Response("{}", { status: 403 }) : Response.json({ success: true }),
      ),
    );
    expect(await (await call(`Bearer ${SECRET}`)).json()).toEqual({ failing: [{ part: "web_risk", error: "http_403" }] });
  });

  test("each hourly call also deletes the WhatsApp counters older than yesterday, and the Worker's old problems", async () => {
    vi.stubEnv("EMAIL_CHECK_SECRET", SECRET);
    for (const [key, value] of Object.entries(USAGE)) vi.stubEnv(key, value);
    const fetcher = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => Response.json({ success: true, result: [] }));
    vi.stubGlobal("fetch", fetcher);
    await call(`Bearer ${SECRET}`);
    const sql = fetcher.mock.calls.map(([, init]) => (init?.body ? JSON.parse(String(init.body)).sql : "")).filter((s) => s.startsWith("DELETE"));
    expect(sql).toEqual([
      "DELETE FROM whatsapp_seen WHERE day < ?",
      "DELETE FROM whatsapp_counts WHERE day < ?",
      "DELETE FROM whatsapp_failures WHERE hour < ?",
      "DELETE FROM whatsapp_recent WHERE at < ?",
      "DELETE FROM worker_problems WHERE day < ?",
    ]);
  });

  test("each hourly call saves what it found, for the status page", async () => {
    vi.stubEnv("EMAIL_CHECK_SECRET", SECRET);
    for (const [key, value] of Object.entries(USAGE)) vi.stubEnv(key, value);
    const fetcher = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (url) =>
      url.includes("mistral") ? new Response("{}", { status: 401 }) : Response.json({ success: true, result: [] }),
    );
    vi.stubGlobal("fetch", fetcher);
    vi.stubEnv("MISTRAL_API_KEY", "m");
    await call(`Bearer ${SECRET}`);
    const saved = fetcher.mock.calls
      .map(([, init]) => (init?.body ? JSON.parse(String(init.body)) : {}))
      .find(({ sql }) => String(sql).startsWith("INSERT INTO app_state"));
    expect(JSON.parse(saved.params[0])).toContainEqual({ part: "mistral", error: "http_401" });
  });
});

describe("the probes", () => {
  test("a missing key, a down service and a slow one are each a failure", async () => {
    const timeout = Object.assign(new Error("slow"), { name: "TimeoutError" });
    const fetcher = vi.fn(async (url: RequestInfo | URL) => {
      if (String(url).includes("mistral")) throw timeout;
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect(await findFailures(fetcher, { MISTRAL_API_KEY: "m", WEB_RISK_API_KEY: "w", ...USAGE, ...WHATSAPP })).toEqual([
      { part: "mistral", error: "timeout" },
      { part: "web_risk", error: "unreachable" },
      { part: "usage", error: "unreachable" },
      { part: "whatsapp", error: "unreachable" },
    ]);
    expect(await findFailures(fetcher, {})).toEqual([
      { part: "mistral", error: "missing_api_key" },
      { part: "web_risk", error: "missing_api_key" },
      { part: "usage", error: "not_set_up" },
      { part: "whatsapp", error: "not_set_up" },
    ]);
  });

  test("Mistral is asked for one token, and Web Risk only about bufala.app", async () => {
    const fetcher = vi.fn(async () => Response.json({ success: true })) as unknown as typeof fetch;
    expect(await findFailures(fetcher, { MISTRAL_API_KEY: "m", WEB_RISK_API_KEY: "w", ...USAGE, ...WHATSAPP })).toEqual([]);
    const [[, mistral], [webRisk], [usageUrl, usage], [whatsappUrl, whatsapp], [, replies]] = vi.mocked(fetcher).mock
      .calls as unknown as [[string, RequestInit], [string], [string, RequestInit], [string, RequestInit], [string, RequestInit]];
    expect(JSON.parse(String(mistral.body))).toMatchObject({ max_tokens: 1, messages: [{ role: "user", content: "ok" }] });
    expect(new URL(webRisk).searchParams.get("uri")).toBe("https://bufala.app/");
    expect(usageUrl).toBe("https://api.cloudflare.com/client/v4/accounts/acc/d1/database/db/query");
    // Reads, and never writes, the counts.
    expect(JSON.parse(String(usage.body))).toEqual({ sql: "SELECT 1 FROM checks LIMIT 1" });
    // WhatsApp: only the number's ID is read, with the reply token; nothing is sent.
    expect(whatsappUrl).toBe("https://graph.facebook.com/v27.0/111?fields=id");
    expect(whatsapp.method ?? "GET").toBe("GET");
    expect(new Headers(whatsapp.headers).get("authorization")).toBe("Bearer wa");
    // Failed WhatsApp replies: read too, never written.
    expect(JSON.parse(String(replies.body)).sql).toMatch(/^SELECT .* FROM whatsapp_failures WHERE hour >= \?/);
  });

  test("WhatsApp replies that failed in the last hour are reported, by Meta's code", async () => {
    const env = { MISTRAL_API_KEY: "m", WEB_RISK_API_KEY: "w", ...USAGE, ...WHATSAPP };
    const fetcher = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) =>
      String(init?.body).includes("whatsapp_failures")
        ? Response.json({ success: true, result: [{ results: [{ reason: "code_131042", n: 4 }] }] })
        : Response.json({ success: true }),
    ) as unknown as typeof fetch;
    expect(await findFailures(fetcher, env, new Date("2026-12-29T15:00:00Z"))).toEqual([
      { part: "whatsapp_replies", error: "code_131042 x4" },
    ]);
    const replies = vi.mocked(fetcher).mock.calls.find(([, init]) => String(init?.body).includes("whatsapp_failures"));
    // From the start of the previous hour, so each hour's failures are reported once.
    expect(JSON.parse(String(replies?.[1]?.body)).params).toEqual(["2026-12-29T14"]);
  });

  test("a refused WhatsApp token reports Meta's own error code", async () => {
    const env = { MISTRAL_API_KEY: "m", WEB_RISK_API_KEY: "w", ...USAGE, ...WHATSAPP };
    const answer = (whatsapp: Response) =>
      vi.fn(async (url: RequestInfo | URL) => (String(url).includes("graph.facebook") ? whatsapp : Response.json({ success: true }))) as unknown as typeof fetch;
    const expired = Response.json({ error: { message: "Error validating access token", type: "OAuthException", code: 190 } }, { status: 400 });
    expect(await findFailures(answer(expired), env)).toEqual([{ part: "whatsapp", error: "http_400_code_190" }]);
    expect(await findFailures(answer(new Response("down", { status: 500 })), env)).toEqual([{ part: "whatsapp", error: "http_500" }]);
  });

  test("the usage database fails on a refused token, and on a query that fails inside a 200 answer", async () => {
    const env = { MISTRAL_API_KEY: "m", WEB_RISK_API_KEY: "w", ...USAGE, ...WHATSAPP };
    // Each call gets its own answer, as from D1; a refused token is refused for every query.
    const answer = (usage: () => Response) =>
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        if (!String(url).includes("cloudflare")) return new Response("{}");
        return String(init?.body).includes("FROM checks") || usage().status !== 200 ? usage() : Response.json({ success: true });
      }) as unknown as typeof fetch;
    expect(await findFailures(answer(() => Response.json({ success: false }, { status: 403 })), env)).toEqual([
      { part: "usage", error: "http_403" },
    ]);
    expect(
      await findFailures(answer(() => Response.json({ success: false, errors: [{ message: "no such table: checks" }] })), env),
    ).toEqual([{ part: "usage", error: "query_failed" }]);
  });
});

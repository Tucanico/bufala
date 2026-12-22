import { afterEach, describe, expect, test, vi } from "vitest";
import { POST } from "../src/app/api/health/route";
import { findFailures } from "../src/lib/health";

const SECRET = "test-secret";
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
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response("{}", { status: url.includes("mistral") ? 200 : 403 })));
    expect(await (await call(`Bearer ${SECRET}`)).json()).toEqual({ failing: [{ part: "web_risk", error: "http_403" }] });
  });
});

describe("the probes", () => {
  test("a missing key, a down service and a slow one are each a failure", async () => {
    const timeout = Object.assign(new Error("slow"), { name: "TimeoutError" });
    const fetcher = vi.fn(async (url: RequestInfo | URL) => {
      if (String(url).includes("mistral")) throw timeout;
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect(await findFailures(fetcher, { MISTRAL_API_KEY: "m", WEB_RISK_API_KEY: "w" })).toEqual([
      { part: "mistral", error: "timeout" },
      { part: "web_risk", error: "unreachable" },
    ]);
    expect(await findFailures(fetcher, {})).toEqual([
      { part: "mistral", error: "missing_api_key" },
      { part: "web_risk", error: "missing_api_key" },
    ]);
  });

  test("Mistral is asked for one token, and Web Risk only about bufala.app", async () => {
    const fetcher = vi.fn(async () => new Response("{}")) as unknown as typeof fetch;
    expect(await findFailures(fetcher, { MISTRAL_API_KEY: "m", WEB_RISK_API_KEY: "w" })).toEqual([]);
    const [[, mistral], [webRisk]] = vi.mocked(fetcher).mock.calls as unknown as [[string, RequestInit], [string]];
    expect(JSON.parse(String(mistral.body))).toMatchObject({ max_tokens: 1, messages: [{ role: "user", content: "ok" }] });
    expect(new URL(webRisk).searchParams.get("uri")).toBe("https://bufala.app/");
  });
});

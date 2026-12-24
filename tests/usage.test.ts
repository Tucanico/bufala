import { describe, expect, test, vi } from "vitest";
import { countCheck, italianDay } from "../src/lib/usage";

const ENV = { USAGE_D1_ACCOUNT_ID: "acc", USAGE_D1_DATABASE_ID: "db", USAGE_D1_TOKEN: "tok" };
const ok = async () => Response.json({ success: true, result: [] });

describe("the daily count of checks", () => {
  test("counts nothing, and calls nobody, until all three variables are set", async () => {
    const fetcher = vi.fn(ok);
    for (const env of [{}, { ...ENV, USAGE_D1_TOKEN: "" }, { ...ENV, USAGE_D1_DATABASE_ID: undefined }]) {
      expect(await countCheck("site", "scam", { fetcher, env })).toBe("not_set_up");
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  test("adds one to the day, channel and colour, and sends nothing else", async () => {
    const fetcher = vi.fn(ok);
    // 23:30 UTC on 31 December is already 1 January in Italy.
    const now = new Date("2026-12-31T23:30:00Z");
    expect(await countCheck("email", "suspicious", { fetcher, env: ENV, now })).toBe("counted");
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.cloudflare.com/client/v4/accounts/acc/d1/database/db/query");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer tok");
    const body = JSON.parse(String(init.body));
    expect(body.sql).toMatch(/^INSERT INTO checks .* DO UPDATE SET count = count \+ 1$/);
    expect(body.params).toEqual(["2027-01-01", "email", "suspicious"]);
  });

  test("the day is Italy's, summer time included", () => {
    expect(italianDay(new Date("2026-07-15T22:30:00Z"))).toBe("2026-07-16");
    expect(italianDay(new Date("2026-07-15T21:30:00Z"))).toBe("2026-07-15");
  });

  test("a refused, failed or unreachable count never throws", async () => {
    const answers = [
      async () => Response.json({ success: false }, { status: 400 }),
      async () => new Response("down", { status: 500 }),
      async () => Response.json({ success: false }),
      async () => {
        throw new TypeError("fetch failed");
      },
    ];
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const answer of answers) {
      expect(await countCheck("site", "no_signs", { fetcher: vi.fn(answer), env: ENV })).toBe("failed");
    }
    // Only the status or the error's name reaches the logs.
    expect(error.mock.calls.flat().join(" ")).not.toContain("tok");
    error.mockRestore();
  });
});

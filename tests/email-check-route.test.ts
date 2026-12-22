import { afterEach, describe, expect, test, vi } from "vitest";
import { POST } from "../src/app/api/email-check/route";

// Only cases that never reach the model: the endpoint's own checks.
const SECRET = "test-secret";
const call = (headers: Record<string, string>, body: BodyInit = "From: a@example.org\r\n\r\nciao") =>
  POST(new Request("https://bufala.app/api/email-check", { method: "POST", headers, body }));

describe("the email check endpoint", () => {
  afterEach(() => vi.unstubAllEnvs());

  test("does nothing until the secret is set", async () => {
    vi.stubEnv("EMAIL_CHECK_SECRET", "");
    expect((await call({ authorization: `Bearer ${SECRET}` })).status).toBe(503);
  });

  test("refuses anyone without the secret", async () => {
    vi.stubEnv("EMAIL_CHECK_SECRET", SECRET);
    for (const authorization of ["", "Bearer wrong", SECRET, `Bearer ${SECRET}x`]) {
      expect((await call({ authorization })).status).toBe(401);
    }
  });

  test("refuses a limit it doesn't know", async () => {
    vi.stubEnv("EMAIL_CHECK_SECRET", SECRET);
    expect((await call({ authorization: `Bearer ${SECRET}`, "x-bufala-limit": "nope" })).status).toBe(400);
  });

  test("answers a reached limit and a too-big email with their notices", async () => {
    vi.stubEnv("EMAIL_CHECK_SECRET", SECRET);
    const vouched = "Authentication-Results: mx.cloudflare.net; dmarc=pass header.from=example.org\r\nFrom: a@example.org\r\n\r\nciao";
    const sender = await (await call({ authorization: `Bearer ${SECRET}`, "x-bufala-limit": "sender" }, vouched)).json();
    expect(sender.reply.text).toContain("numero massimo di controlli");
    const big = await (await call({ authorization: `Bearer ${SECRET}` }, new Uint8Array(4 * 1024 * 1024 + 1))).json();
    expect(big.reply.text).toContain("troppo grande");
  });

  test("an email Cloudflare couldn't vouch for gets no reply", async () => {
    vi.stubEnv("EMAIL_CHECK_SECRET", SECRET);
    expect(await (await call({ authorization: `Bearer ${SECRET}` })).json()).toEqual({ skip: "not_authenticated" });
  });
});

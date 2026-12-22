import { afterEach, describe, expect, test, vi } from "vitest";
import worker from "../email-worker/src/index.js";
import { decideLimit, MAX_RAW_BYTES, PER_DAY, PER_SENDER } from "../email-worker/src/limits.js";

// Cloudflare KV as a plain map; get(key, "json") parses, as KV does.
function fakeKv() {
  const store = new Map<string, string>();
  return {
    store,
    get: async (key: string, type?: string) => {
      const value = store.get(key) ?? null;
      return value !== null && type === "json" ? JSON.parse(value) : value;
    },
    put: async (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

const SECRET = "test-secret";
const NOW = new Date("2026-12-22T10:00:00Z");
const email = (n: number, extra: Partial<{ sender: string; rawSize: number }> = {}) => ({
  sender: "Giulia@example.org",
  messageId: `<m${n}@example.org>`,
  rawSize: 1000,
  ...extra,
});

describe("daily limits", () => {
  test("ten checks a day per sender, one notice, then silence", async () => {
    const kv = fakeKv();
    const answers = [];
    for (let n = 0; n < PER_SENDER + 3; n++) answers.push(await decideLimit(kv, SECRET, email(n), NOW));
    expect(answers).toEqual([...Array(PER_SENDER).fill("ok"), "sender", "silent", "silent"]);
    // Another sender still gets checked; and so does Giulia the next day.
    expect(await decideLimit(kv, SECRET, email(99, { sender: "luca@example.org" }), NOW)).toBe("ok");
    expect(await decideLimit(kv, SECRET, email(100), new Date("2026-12-23T10:00:00Z"))).toBe("ok");
  });

  test("the same email delivered again is not checked twice", async () => {
    const kv = fakeKv();
    expect(await decideLimit(kv, SECRET, email(1), NOW)).toBe("ok");
    expect(await decideLimit(kv, SECRET, email(1), NOW)).toBe("repeat");
  });

  test("past the day's total, everyone gets the notice", async () => {
    const kv = fakeKv();
    kv.store.set("t:2026-12-22", String(PER_DAY));
    expect(await decideLimit(kv, SECRET, email(1), NOW)).toBe("total");
  });

  test("an email too big for Vercel is not sent there", async () => {
    expect(await decideLimit(fakeKv(), SECRET, email(1, { rawSize: MAX_RAW_BYTES + 1 }), NOW)).toBe("too_big");
  });

  test("addresses are stored only as keyed hashes, the same however they're capitalised", async () => {
    const kv = fakeKv();
    await decideLimit(kv, SECRET, email(1), NOW);
    await decideLimit(kv, SECRET, email(2, { sender: "giulia@EXAMPLE.org" }), NOW);
    const keys = [...kv.store.keys()];
    expect(keys.join(" ")).not.toMatch(/giulia|example/i);
    expect(keys.filter((key) => key.startsWith("s:"))).toHaveLength(1);
  });
});

describe("the worker", () => {
  afterEach(() => vi.unstubAllGlobals());

  function message(subject = "I: Il suo conto è sospeso") {
    const headers = new Map([["subject", subject], ["message-id", "<abc@example.org>"]]);
    return {
      from: "giulia@example.org",
      to: "controlla@bufala.app",
      rawSize: 1000,
      raw: new Blob(["raw email"]).stream(),
      headers: { get: (key: string) => headers.get(key) ?? null },
      reply: vi.fn(async () => {}),
    };
  }
  const env = () => ({ LIMITS: fakeKv(), EMAIL_CHECK_SECRET: SECRET, CHECK_URL: "https://bufala.app/api/email-check" });

  test("sends the email to the app with the secret and the limit, and replies with its answer", async () => {
    const fetch = vi.fn(async () => Response.json({ reply: { text: "testo", html: "<p>testo</p>" } }));
    vi.stubGlobal("fetch", fetch);
    const msg = message();
    await worker.email(msg, env());
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe("https://bufala.app/api/email-check");
    expect(init.headers.authorization).toBe(`Bearer ${SECRET}`);
    expect(init.headers["x-bufala-limit"]).toBe("ok");
    expect(msg.reply).toHaveBeenCalledWith({
      from: "controlla@bufala.app",
      subject: "Re: I: Il suo conto è sospeso",
      text: "testo",
      html: "<p>testo</p>",
    });
  });

  test("no reply when the app says to skip, or doesn't answer", async () => {
    for (const response of [Response.json({ skip: "automatic" }), new Response("", { status: 500 })]) {
      vi.stubGlobal("fetch", vi.fn(async () => response));
      const msg = message();
      await worker.email(msg, env());
      expect(msg.reply).not.toHaveBeenCalled();
    }
  });

  test("a repeated delivery isn't sent to the app again", async () => {
    const fetch = vi.fn(async () => Response.json({ skip: "automatic" }));
    vi.stubGlobal("fetch", fetch);
    const shared = env();
    await worker.email(message(), shared);
    await worker.email(message(), shared);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

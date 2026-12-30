import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { alertMessage, sendAlert, sendHeartbeat } from "../email-worker/src/alerts.js";
import worker from "../email-worker/src/index.js";
// Cloudflare's email sender only exists in its runtime: a stand-in records what would be sent.
import { sendRaw } from "../email-worker/src/mail.js";
import { decideLimit, MAX_RAW_BYTES, PER_DAY, PER_SENDER } from "../email-worker/src/limits.js";
import { fakeD1 } from "./fake-d1";

vi.mock("../email-worker/src/mail.js", () => ({ sendRaw: vi.fn(async () => {}) }));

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

  function message(subject = "I: Il suo conto è sospeso", id = "<abc@example.org>") {
    const headers = new Map([["subject", subject], ["message-id", id]]);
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

describe("alerts to the founder", () => {
  const FOUNDER = "founder@example.org";
  const alertEnv = () => ({
    LIMITS: fakeKv(),
    EMAIL_CHECK_SECRET: SECRET,
    CHECK_URL: "https://bufala.app/api/email-check",
    HEALTH_URL: "https://bufala.app/api/health",
    ALERTS: {},
    ALERT_TO: FOUNDER,
  });
  const sent = () => vi.mocked(sendRaw).mock.calls.map(([, from, to, raw]) => ({ from, to, raw }));
  const subjects = () => sent().map(({ raw }) => /^Subject: (.*)$/m.exec(raw)?.[1]);

  beforeEach(() => vi.mocked(sendRaw).mockClear());
  afterEach(() => vi.unstubAllGlobals());

  function message(id: string) {
    const headers = new Map([["subject", "I: test"], ["message-id", id]]);
    return {
      from: "giulia@example.org",
      to: "controlla@bufala.app",
      rawSize: 1000,
      raw: new Blob(["raw email"]).stream(),
      headers: { get: (key: string) => headers.get(key) ?? null },
      reply: vi.fn(async () => {}),
    };
  }

  test("a refused check emails the founder once a day, with the code and no one's address", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 401 })));
    const env = alertEnv();
    await worker.email(message("<one@example.org>"), env);
    await worker.email(message("<two@example.org>"), env);
    expect(subjects()).toEqual(["Bufala: email checks are failing"]);
    const [{ from, to, raw }] = sent();
    expect([from, to]).toEqual(["avvisi@bufala.app", FOUNDER]);
    expect(raw).toContain("app http_401");
    expect(raw).not.toContain("giulia");
  });

  test("nothing is sent until ALERT_TO is set", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    await worker.email(message("<one@example.org>"), { ...alertEnv(), ALERT_TO: undefined });
    expect(sent()).toEqual([]);
  });

  test("the hourly check: one setup email ever, then one email a day per failing service", async () => {
    const env = alertEnv();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ failing: [] })));
    await worker.scheduled({}, env);
    await worker.scheduled({}, env);
    expect(subjects()).toEqual(["Bufala alerts are working"]);

    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ failing: [{ part: "web_risk", error: "http_403" }] })));
    await worker.scheduled({}, env);
    await worker.scheduled({}, env);
    expect(subjects()).toEqual(["Bufala alerts are working", "Bufala: checks are failing"]);
    expect(sent()[1].raw).toContain("web_risk http_403");
  });

  test("a usage database that fails gets its own email, which says checks still work", async () => {
    const env = alertEnv();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ failing: [{ part: "usage", error: "http_403" }] })));
    await worker.scheduled({}, env);
    expect(subjects().at(-1)).toBe("Bufala: checks aren't being counted");
    expect(sent().at(-1)?.raw).toContain("usage http_403");
    expect(sent().at(-1)?.raw).toContain("Checks still work");
  });

  test("a WhatsApp token that fails gets its own email, which says the rest still works", async () => {
    const env = alertEnv();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ failing: [{ part: "whatsapp", error: "http_400_code_190" }] })));
    await worker.scheduled({}, env);
    expect(subjects().at(-1)).toBe("Bufala: WhatsApp replies have stopped");
    expect(sent().at(-1)?.raw).toContain("whatsapp http_400_code_190");
    expect(sent().at(-1)?.raw).toContain("Checks on the site and by email still work");
  });

  test("WhatsApp replies that didn't arrive get their own email, which explains the codes", async () => {
    const env = alertEnv();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ failing: [{ part: "whatsapp_replies", error: "code_131042 x4" }] })));
    await worker.scheduled({}, env);
    expect(subjects().at(-1)).toBe("Bufala: some WhatsApp replies didn't arrive");
    expect(sent().at(-1)?.raw).toContain("whatsapp_replies code_131042 x4");
    expect(sent().at(-1)?.raw).toContain("code_131042 = a payment problem");
    expect(sent().at(-1)?.raw).toContain("Checks on the site and by email still work");
  });

  test("the hourly check reports an app it can't reach or that refuses it", async () => {
    const env = alertEnv();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    await worker.scheduled({}, env);
    expect(sent().at(-1)?.raw).toContain("app http_503");
  });

  test("a failed send is tried again, not marked as sent", async () => {
    const env = alertEnv();
    vi.mocked(sendRaw).mockRejectedValueOnce(Object.assign(new Error("down"), { code: "E_INTERNAL" }));
    expect(await sendAlert(env, "check", "http_500")).toBe("failed");
    expect(await sendAlert(env, "check", "http_500")).toBe("sent");
  });

  test("every problem is also noted in the usage database, after its email has gone too, with codes only", async () => {
    const { db, binding } = fakeD1();
    const env = { ...alertEnv(), USAGE: binding };
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    await worker.email(message("<one@example.org>"), env);
    await worker.email(message("<two@example.org>"), env);
    await worker.scheduled({}, env);
    expect(subjects()).toEqual(["Bufala: email checks are failing", "Bufala alerts are working", "Bufala: checks are failing"]);
    const rows = db.prepare("SELECT kind, detail, n FROM worker_problems ORDER BY kind").all();
    expect(rows).toEqual([
      { kind: "check", detail: "http_503", n: 2 },
      { kind: "health:app", detail: "app http_503", n: 1 },
    ]);
    expect(JSON.stringify(rows)).not.toContain("giulia");
  });

  test("a problem is noted even before ALERT_TO is set, and a database that fails doesn't stop the email", async () => {
    const { db, binding } = fakeD1();
    await sendAlert({ ...alertEnv(), USAGE: binding, ALERT_TO: undefined }, "reply", "E_SEND");
    expect(db.prepare("SELECT kind, n FROM worker_problems").all()).toEqual([{ kind: "reply", n: 1 }]);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = { prepare: () => ({ bind: () => ({ run: async () => Promise.reject(new Error("D1_ERROR")) }) }) };
    expect(await sendAlert({ ...alertEnv(), USAGE: broken }, "reply", "E_SEND")).toBe("sent");
    expect(error).toHaveBeenCalledWith("problem note failed:", "D1_ERROR");
    error.mockRestore();
  });

  test("an alert email that can't be sent is noted too, with which alert and Cloudflare's code", async () => {
    const { db, binding } = fakeD1();
    const env = { ...alertEnv(), USAGE: binding };
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(sendRaw).mockRejectedValueOnce(Object.assign(new Error("not verified"), { code: "E_SENDER_NOT_VERIFIED" }));
    expect(await sendAlert(env, "setup")).toBe("failed");
    vi.mocked(sendRaw).mockRejectedValueOnce(new TypeError("down"));
    expect(await sendAlert(env, "check", "http_500")).toBe("failed");
    expect(db.prepare("SELECT kind, detail, n FROM worker_problems ORDER BY kind").all()).toEqual([
      { kind: "alert_failed", detail: "check TypeError", n: 2 },
      { kind: "check", detail: "http_500", n: 1 },
    ]);
    error.mockRestore();
  });

  describe("the heartbeat to Better Stack", () => {
    const HEARTBEAT = "https://uptime.example.org/heartbeat/abc";
    const beats = (fetcher: ReturnType<typeof vi.fn>) => fetcher.mock.calls.filter(([url]) => url === HEARTBEAT).length;
    const health = (body: object | Response) =>
      vi.fn(async (url: string) => (url === HEARTBEAT ? new Response("") : body instanceof Response ? body : Response.json(body)));

    test("goes when the app answered, also with a failing service whose alert went out", async () => {
      const env = { ...alertEnv(), HEARTBEAT_URL: HEARTBEAT };
      const quiet = health({ failing: [] });
      vi.stubGlobal("fetch", quiet);
      await worker.scheduled({}, env);
      expect(beats(quiet)).toBe(1);
      const failing = health({ failing: [{ part: "web_risk", error: "http_403" }] });
      vi.stubGlobal("fetch", failing);
      await worker.scheduled({}, env);
      expect(beats(failing)).toBe(1);
    });

    test("doesn't go when the app can't be reached or refuses, or an alert can't be sent", async () => {
      const env = { ...alertEnv(), HEARTBEAT_URL: HEARTBEAT };
      const refused = health(new Response("", { status: 401 }));
      vi.stubGlobal("fetch", refused);
      await worker.scheduled({}, env);
      expect(beats(refused)).toBe(0);
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      vi.mocked(sendRaw).mockRejectedValueOnce(Object.assign(new Error("down"), { code: "E_INTERNAL" }));
      const unsent = health({ failing: [{ part: "mistral", error: "http_401" }] });
      vi.stubGlobal("fetch", unsent);
      await worker.scheduled({}, { ...env, LIMITS: fakeKv() });
      expect(beats(unsent)).toBe(0);
      error.mockRestore();
    });

    test("waits for HEARTBEAT_URL, and a lost one doesn't throw", async () => {
      expect(await sendHeartbeat({})).toBe("not_set_up");
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
      expect(await sendHeartbeat({ HEARTBEAT_URL: HEARTBEAT })).toBe("failed");
      error.mockRestore();
    });
  });

  test("the alert email has the headers Cloudflare requires", () => {
    const raw = alertMessage(FOUNDER, "Subject line", "Body", new Date("2026-12-22T10:00:00Z"));
    expect(raw).toMatch(/^From: Bufala <avvisi@bufala\.app>\r\n/);
    expect(raw).toMatch(/\r\nMessage-ID: <\d+\.[0-9a-f-]+@bufala\.app>\r\n/);
    expect(raw).toContain("\r\nDate: Tue, 22 Dec 2026 10:00:00 GMT\r\n");
  });
});

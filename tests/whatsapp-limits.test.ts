import { describe, expect, test, vi } from "vitest";
import { countSentReply, noteFailedReply, recentFailedReplies } from "../src/lib/whatsapp/replies";
import { checkedRecently, decideLimit, FOLLOW_UP_MS, forgetOldDays, noteChecked, PER_DAY, PER_SENDER } from "../src/lib/whatsapp/limits";
import { fakeD1, USAGE_ENV } from "./fake-d1";

// The counters run against the SQLite stand-in for the usage database (fake-d1.ts).
const ENV = { ...USAGE_ENV, WHATSAPP_APP_SECRET: "secret" };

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

  test("the hourly clean-up deletes the rows older than yesterday, Italian days, and nothing else", async () => {
    const { db, fetcher } = fakeD1();
    for (const day of ["2026-12-27", "2026-12-28", "2026-12-29"]) {
      db.prepare("INSERT INTO whatsapp_seen (id, day) VALUES (?, ?)").run(`id-${day}`, day);
      db.prepare("INSERT INTO whatsapp_counts (day, sender, n) VALUES (?, '*', 5)").run(day);
    }
    db.prepare("INSERT INTO checks (day, channel, verdict, count) VALUES ('2026-12-01', 'whatsapp', 'scam', 1)").run();
    // 23:30 UTC on 28 December is already the 29th in Italy, so the 27th goes.
    expect(await forgetOldDays({ fetcher, env: ENV, now: at("2026-12-28T23:30:00Z") })).toBe("done");
    expect(db.prepare("SELECT day FROM whatsapp_seen ORDER BY day").all().map((r) => r.day)).toEqual(["2026-12-28", "2026-12-29"]);
    expect(db.prepare("SELECT day FROM whatsapp_counts ORDER BY day").all().map((r) => r.day)).toEqual(["2026-12-28", "2026-12-29"]);
    // The usage counts are kept.
    expect(db.prepare("SELECT COUNT(*) AS n FROM checks").get()).toEqual({ n: 1 });
  });

  test("the clean-up does nothing without the database, and a failure never throws", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn() as unknown as typeof fetch;
    expect(await forgetOldDays({ fetcher, env: {} })).toBe("not_set_up");
    expect(fetcher).not.toHaveBeenCalled();
    const down = (async () => new Response("down", { status: 500 })) as unknown as typeof fetch;
    expect(await forgetOldDays({ fetcher: down, env: ENV })).toBe("failed");
    error.mockRestore();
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

describe("a question right after a check", () => {
  test("counts as a follow-up for five minutes after the sender's last check, and only for that sender", async () => {
    const { fetcher, db } = fakeD1();
    const options = (now: Date) => ({ fetcher, env: ENV, now });
    expect(await checkedRecently("39333", options(NOON))).toBe(false);
    await noteChecked("39333", options(NOON));
    expect(await checkedRecently("39333", options(new Date(NOON.getTime() + FOLLOW_UP_MS - 1000)))).toBe(true);
    expect(await checkedRecently("39444", options(NOON))).toBe(false);
    expect(await checkedRecently("39333", options(new Date(NOON.getTime() + FOLLOW_UP_MS)))).toBe(false);
    // Stored by a keyed hash, never the number.
    expect(JSON.stringify(db.prepare("SELECT * FROM whatsapp_recent").all())).not.toContain("39333");
  });

  test("the hourly clean-up deletes follow-up times older than five minutes", async () => {
    const { fetcher, db } = fakeD1();
    await noteChecked("39333", { fetcher, env: ENV, now: NOON });
    await noteChecked("39444", { fetcher, env: ENV, now: new Date(NOON.getTime() + 9 * 60 * 1000) });
    await forgetOldDays({ fetcher, env: ENV, now: new Date(NOON.getTime() + 10 * 60 * 1000) });
    expect(db.prepare("SELECT COUNT(*) AS n FROM whatsapp_recent").get()).toEqual({ n: 1 });
  });

  test("without the database it is never a follow-up, and noting it does nothing", async () => {
    const fetcher = vi.fn() as unknown as typeof fetch;
    await noteChecked("39333", { fetcher, env: {} });
    expect(await checkedRecently("39333", { fetcher, env: {} })).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const lost = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect(await checkedRecently("39333", { fetcher: lost, env: ENV })).toBe(false);
    error.mockRestore();
  });
});

describe("replies Meta refused or couldn't deliver", () => {
  test("are counted per hour and reason, and the hourly check sees the last hour's, once", async () => {
    const { fetcher, db } = fakeD1();
    await noteFailedReply("code_131042", { fetcher, env: ENV, now: at("2026-12-29T10:20:00Z") });
    await noteFailedReply("code_131042", { fetcher, env: ENV, now: at("2026-12-29T10:40:00Z") });
    await noteFailedReply("http_401_code_190", { fetcher, env: ENV, now: at("2026-12-29T10:50:00Z") });
    expect(await recentFailedReplies({ fetcher, env: ENV, now: at("2026-12-29T11:00:00Z") })).toBe("code_131042 x2, http_401_code_190 x1");
    // The next hour's check doesn't report them again.
    expect(await recentFailedReplies({ fetcher, env: ENV, now: at("2026-12-29T12:00:00Z") })).toBeUndefined();
    // Nothing about the person or the message is stored.
    expect(db.prepare("SELECT * FROM whatsapp_failures").all()).toEqual([
      { hour: "2026-12-29T10", reason: "code_131042", n: 2 },
      { hour: "2026-12-29T10", reason: "http_401_code_190", n: 1 },
    ]);
  });

  test("are deleted with the counters, once the day after ends", async () => {
    const { fetcher, db } = fakeD1();
    await noteFailedReply("code_131026", { fetcher, env: ENV, now: at("2026-12-28T10:00:00Z") });
    await forgetOldDays({ fetcher, env: ENV, now: at("2026-12-29T11:00:00Z") });
    expect(db.prepare("SELECT COUNT(*) AS n FROM whatsapp_failures").get()).toEqual({ n: 1 });
    await forgetOldDays({ fetcher, env: ENV, now: at("2026-12-30T11:00:00Z") });
    expect(db.prepare("SELECT COUNT(*) AS n FROM whatsapp_failures").get()).toEqual({ n: 0 });
  });

  test("a missing table is reported; an unreachable database is left to the usage probe", async () => {
    const missing = (async () => Response.json({ success: false, errors: [{ message: "no such table" }] }, { status: 400 })) as unknown as typeof fetch;
    expect(await recentFailedReplies({ fetcher: missing, env: ENV })).toBe("query_failed");
    const lost = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect(await recentFailedReplies({ fetcher: lost, env: ENV })).toBeUndefined();
    expect(await recentFailedReplies({ fetcher: lost, env: {} })).toBeUndefined();
  });
});

describe("replies Meta accepted", () => {
  test("are counted per Italian day, with nothing else, and a lost count costs nobody their reply", async () => {
    const { fetcher, db } = fakeD1();
    await countSentReply({ fetcher, env: ENV, now: at("2026-12-29T10:00:00Z") });
    await countSentReply({ fetcher, env: ENV, now: at("2026-12-29T22:30:00Z") });
    await countSentReply({ fetcher, env: ENV, now: at("2026-12-29T23:30:00Z") });
    expect(db.prepare("SELECT * FROM whatsapp_replies ORDER BY day").all()).toEqual([
      { day: "2026-12-29", n: 2 },
      { day: "2026-12-30", n: 1 },
    ]);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const lost = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    await expect(countSentReply({ fetcher: lost, env: ENV })).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});

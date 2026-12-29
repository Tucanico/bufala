import { createHmac } from "node:crypto";
import { describe, expect, test, vi } from "vitest";
import { answerSubscription, failedReplies, hasValidSignature, incomingMessages, receiveNotification, type Incoming } from "../src/lib/whatsapp/webhook";

// Made-up notifications in the shape of Meta's webhook reference (read 2026-12-29).
const SECRET = "app-secret";
const OURS = "111";
const ENV = { WHATSAPP_APP_SECRET: SECRET, WHATSAPP_PHONE_NUMBER_ID: OURS };

function notification(value: object, field = "messages") {
  return { object: "whatsapp_business_account", entry: [{ id: "waba", changes: [{ field, value }] }] };
}
const text = (body: string, extra: object = {}) =>
  notification({
    messaging_product: "whatsapp",
    metadata: { display_phone_number: "15550000000", phone_number_id: OURS },
    contacts: [{ profile: { name: "Pina Bianchi" }, wa_id: "393331234567" }],
    messages: [{ from: "393331234567", id: "wamid.1", timestamp: "1767000000", type: "text", text: { body }, ...extra }],
  });

const sign = (body: string) => `sha256=${createHmac("sha256", SECRET).update(body).digest("hex")}`;
const post = (body: string, signature: string | null = sign(body)) =>
  new Request("https://bufala.app/api/whatsapp", {
    method: "POST",
    headers: signature === null ? {} : { "x-hub-signature-256": signature },
    body,
  });

describe("Meta's check when the webhook is saved", () => {
  const url = (query: string) => new URL(`https://bufala.app/api/whatsapp?${query}`);

  test("echoes the challenge only with the right token", async () => {
    const ok = answerSubscription(url("hub.mode=subscribe&hub.verify_token=tok&hub.challenge=1158201444"), "tok");
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe("1158201444");
    for (const query of [
      "hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1",
      "hub.mode=subscribe&hub.verify_token=tokx&hub.challenge=1",
      "hub.mode=unsubscribe&hub.verify_token=tok&hub.challenge=1",
      "hub.mode=subscribe&hub.verify_token=tok",
    ]) {
      expect(answerSubscription(url(query), "tok").status).toBe(403);
    }
  });

  test("does nothing until the token is set", () => {
    expect(answerSubscription(url("hub.mode=subscribe&hub.verify_token=&hub.challenge=1"), "").status).toBe(503);
  });
});

describe("the signature", () => {
  test("is the body's HMAC-SHA-256 with the app secret", () => {
    const body = new TextEncoder().encode('{"a":1}');
    expect(hasValidSignature(body, sign('{"a":1}'), SECRET)).toBe(true);
    expect(hasValidSignature(body, sign('{"a":2}'), SECRET)).toBe(false);
    expect(hasValidSignature(body, sign('{"a":1}').replace("sha256=", ""), SECRET)).toBe(false);
    expect(hasValidSignature(body, null, SECRET)).toBe(false);
  });
});

describe("reading a notification", () => {
  test("takes a text with its sender's number and profile name", () => {
    expect(incomingMessages(text("Il tuo pacco è fermo"), OURS)).toEqual([
      { id: "wamid.1", phone: "393331234567", userId: undefined, name: "Pina Bianchi", type: "text", text: "Il tuo pacco è fermo", imageId: undefined, caption: undefined },
    ]);
  });

  test("takes an image's ID and caption", () => {
    const image = notification({
      metadata: { phone_number_id: OURS },
      messages: [{ from: "39333", id: "wamid.2", type: "image", image: { id: "media-9", mime_type: "image/jpeg", caption: "è vero?" } }],
    });
    expect(incomingMessages(image, OURS)).toMatchObject([{ type: "image", imageId: "media-9", caption: "è vero?" }]);
  });

  test("takes someone with a username and no number by their user ID", () => {
    const username = notification({
      metadata: { phone_number_id: OURS },
      contacts: [{ profile: { name: "Pina", username: "pina" }, user_id: "IT.123" }],
      messages: [{ from_user_id: "IT.123", id: "wamid.3", type: "text", text: { body: "ciao" } }],
    });
    expect(incomingMessages(username, OURS)).toMatchObject([{ phone: undefined, userId: "IT.123", name: "Pina" }]);
  });

  test("leaves out delivery receipts, other numbers, other fields and broken entries", () => {
    const receipts = notification({ metadata: { phone_number_id: OURS }, statuses: [{ id: "wamid.1", status: "read" }] });
    expect(incomingMessages(receipts, OURS)).toEqual([]);
    expect(incomingMessages(text("ciao"), "222")).toEqual([]);
    expect(incomingMessages(notification(text("ciao").entry[0].changes[0].value, "account_update"), OURS)).toEqual([]);
    const broken = notification({ metadata: { phone_number_id: OURS }, messages: [{ type: "text" }, null, "x"] });
    expect(incomingMessages(broken, OURS)).toEqual([]);
    for (const nonsense of [null, "x", [], { entry: "x" }, { entry: [{ changes: [null] }] }]) {
      expect(incomingMessages(nonsense, OURS)).toEqual([]);
    }
  });

  test("takes our failed replies by Meta's error code, and nothing else", () => {
    const statuses = [
      { id: "wamid.9", status: "failed", recipient_id: "393331234567", errors: [{ code: 131026, title: "Message undeliverable" }] },
      { id: "wamid.8", status: "failed" },
      { id: "wamid.7", status: "delivered" },
    ];
    expect(failedReplies(notification({ metadata: { phone_number_id: OURS }, statuses }), OURS)).toEqual(["code_131026", "code_unknown"]);
    expect(failedReplies(notification({ metadata: { phone_number_id: "222" }, statuses }), OURS)).toEqual([]);
    expect(failedReplies(text("ciao"), OURS)).toEqual([]);
    for (const nonsense of [null, "x", { entry: [{ changes: [{ field: "messages", value: { statuses: "x" } }] }] }]) {
      expect(failedReplies(nonsense, OURS)).toEqual([]);
    }
  });
});

describe("the webhook's POST", () => {
  const receive = async (request: Request, env: Record<string, string | undefined> = ENV) => {
    const tasks: (() => Promise<void>)[] = [];
    const handled: Incoming[] = [];
    const failed: string[] = [];
    const response = await receiveNotification(
      request,
      (task) => tasks.push(task),
      { message: async (m) => void handled.push(m), failedReply: async (reason) => void failed.push(reason) },
      env,
    );
    for (const task of tasks) await task();
    return { response, handled, failed };
  };

  test("answers Meta at once and checks each message afterwards", async () => {
    const body = JSON.stringify(text("Il tuo pacco è fermo"));
    const { response, handled } = await receive(post(body));
    expect(response.status).toBe(200);
    expect(handled.map((m) => m.id)).toEqual(["wamid.1"]);
  });

  test("refuses anything not signed by Meta, and checks nothing", async () => {
    const body = JSON.stringify(text("Il tuo pacco è fermo"));
    for (const signature of [null, "", "sha256=00", sign(`${body} `)]) {
      const { response, handled } = await receive(post(body, signature));
      expect(response.status).toBe(401);
      expect(handled).toEqual([]);
    }
  });

  test("does nothing until the app secret and the number are set", async () => {
    const body = JSON.stringify(text("ciao"));
    expect((await receive(post(body), { ...ENV, WHATSAPP_APP_SECRET: "" })).response.status).toBe(503);
    expect((await receive(post(body), { ...ENV, WHATSAPP_PHONE_NUMBER_ID: undefined })).response.status).toBe(503);
  });

  test("a receipt is acknowledged with nothing to check", async () => {
    const body = JSON.stringify(notification({ metadata: { phone_number_id: OURS }, statuses: [{ status: "sent" }] }));
    const { response, handled, failed } = await receive(post(body));
    expect(response.status).toBe(200);
    expect(handled).toEqual([]);
    expect(failed).toEqual([]);
  });

  test("a reply Meta couldn't deliver is noted with Meta's error code", async () => {
    const failure = { status: "failed", errors: [{ code: 131042, title: "Business eligibility payment issue" }] };
    const body = JSON.stringify(notification({ metadata: { phone_number_id: OURS }, statuses: [failure, { status: "delivered" }] }));
    const { response, handled, failed } = await receive(post(body));
    expect(response.status).toBe(200);
    expect(handled).toEqual([]);
    expect(failed).toEqual(["code_131042"]);
  });

  test("one failing message doesn't stop the next, and nothing about it is logged but the error's name", async () => {
    const body = JSON.stringify(
      notification({
        metadata: { phone_number_id: OURS },
        messages: [
          { from: "39333", id: "wamid.1", type: "text", text: { body: "primo" } },
          { from: "39333", id: "wamid.2", type: "text", text: { body: "secondo" } },
        ],
      }),
    );
    const tasks: (() => Promise<void>)[] = [];
    const seen: string[] = [];
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const message = async (m: Incoming) => {
      seen.push(m.id);
      if (m.id === "wamid.1") throw new TypeError("Il tuo pacco");
    };
    await receiveNotification(post(body), (task) => tasks.push(task), { message, failedReply: async () => {} }, ENV);
    for (const task of tasks) await task();
    expect(seen).toEqual(["wamid.1", "wamid.2"]);
    expect(error).toHaveBeenCalledWith("WhatsApp check failed:", "TypeError");
    error.mockRestore();
  });
});

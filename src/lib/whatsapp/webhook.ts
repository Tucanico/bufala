import { createHmac, timingSafeEqual } from "node:crypto";

// What Meta sends to /api/whatsapp: the one-off check that the address is
// ours, then each message, signed with the app secret (Meta's webhook pages,
// read 2026-12-29). Only messages to our own number are taken.

// Meta's message notifications are a few kilobytes; images come separately.
const MAX_BODY_BYTES = 1024 * 1024;

export type Incoming = {
  id: string;
  // Who to answer and count: Meta's user ID for them, their number, or both.
  phone?: string;
  userId?: string;
  // The name on their WhatsApp profile, hidden from the check like their number.
  name?: string;
  type: string;
  text?: string;
  imageId?: string;
  caption?: string;
};

// The answer to Meta's check when the webhook is saved in its dashboard.
export function answerSubscription(url: URL, verifyToken: string | undefined): Response {
  if (!verifyToken) return Response.json({ error: "not_configured" }, { status: 503 });
  const given = Buffer.from(url.searchParams.get("hub.verify_token") ?? "");
  const expected = Buffer.from(verifyToken);
  const challenge = url.searchParams.get("hub.challenge");
  const matches = given.length === expected.length && timingSafeEqual(given, expected);
  if (url.searchParams.get("hub.mode") !== "subscribe" || !matches || !challenge) {
    return new Response(null, { status: 403 });
  }
  return new Response(challenge, { headers: { "content-type": "text/plain; charset=utf-8" } });
}

export function hasValidSignature(raw: Uint8Array, header: string | null, secret: string): boolean {
  const given = Buffer.from(header ?? "");
  const expected = Buffer.from(`sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

type Raw = Record<string, unknown>;
const object = (value: unknown): Raw => (value && typeof value === "object" ? (value as Raw) : {});
const list = (value: unknown): Raw[] => (Array.isArray(value) ? value.map(object) : []);
const text = (value: unknown): string | undefined => (typeof value === "string" && value ? value : undefined);

// The parts of a notification about `phoneNumberId`: anything for another number is left out.
function ourValues(payload: unknown, phoneNumberId: string): Raw[] {
  return list(object(payload).entry)
    .flatMap((entry) => list(entry.changes))
    .filter((change) => change.field === "messages")
    .map((change) => object(change.value))
    .filter((value) => object(value.metadata).phone_number_id === phoneNumberId);
}

// The messages people sent to `phoneNumberId`; delivery receipts are left out.
export function incomingMessages(payload: unknown, phoneNumberId: string): Incoming[] {
  return ourValues(payload, phoneNumberId).flatMap((value) => {
    const contacts = list(value.contacts);
    return list(value.messages).flatMap((message): Incoming[] => {
      const id = text(message.id);
      const phone = text(message.from);
      const userId = text(message.from_user_id);
      const type = text(message.type);
      if (!id || !type || (!phone && !userId)) return [];
      const contact = contacts.find((c) => (phone && c.wa_id === phone) || (userId && c.user_id === userId));
      const image = object(message.image);
      return [
        {
          id,
          phone,
          userId,
          name: text(object(contact?.profile).name),
          type,
          text: text(object(message.text).body),
          imageId: text(image.id),
          caption: text(image.caption),
        },
      ];
    });
  });
}

// Our replies that Meta accepted but then couldn't deliver: a "failed" status,
// with Meta's error code, such as code_131042 when the month's free replies are
// used up and there's no payment method (Meta's status webhook and error-codes
// pages, read 2026-12-29).
export function failedReplies(payload: unknown, phoneNumberId: string): string[] {
  return ourValues(payload, phoneNumberId).flatMap((value) =>
    list(value.statuses)
      .filter((status) => status.status === "failed")
      .map((status) => {
        const code = list(status.errors)[0]?.code;
        return typeof code === "number" ? `code_${code}` : "code_unknown";
      }),
  );
}

export type Handlers = {
  message: (message: Incoming) => Promise<void>;
  failedReply: (reason: string) => Promise<void>;
};

// The webhook's POST: check the signature, then answer Meta at once and leave
// the checks, and noting replies that failed, to `schedule` (Next's after()),
// since a check takes seconds and Meta sends again what isn't acknowledged.
export async function receiveNotification(
  request: Request,
  schedule: (task: () => Promise<void>) => void,
  handlers: Handlers,
  env: Record<string, string | undefined> = process.env,
): Promise<Response> {
  const secret = env.WHATSAPP_APP_SECRET;
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID;
  if (!secret || !phoneNumberId) return Response.json({ error: "not_configured" }, { status: 503 });
  const raw = new Uint8Array(await request.arrayBuffer());
  if (raw.byteLength > MAX_BODY_BYTES) return new Response(null, { status: 413 });
  if (!hasValidSignature(raw, request.headers.get("x-hub-signature-256"), secret)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return new Response(null, { status: 400 });
  }
  const messages = incomingMessages(payload, phoneNumberId);
  const failures = failedReplies(payload, phoneNumberId);
  if (messages.length > 0 || failures.length > 0) {
    schedule(async () => {
      for (const reason of failures) await handlers.failedReply(reason).catch(() => {});
      for (const message of messages) {
        try {
          await handlers.message(message);
        } catch (error) {
          console.error("WhatsApp check failed:", (error as Error)?.name ?? "unknown");
        }
      }
    });
  }
  return new Response(null, { status: 200 });
}

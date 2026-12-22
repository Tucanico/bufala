import { timingSafeEqual } from "node:crypto";
import { answerEmail, LIMIT_STATES, type LimitState } from "../../../lib/email/email-check";

// Called only by the Cloudflare Worker in email-worker/, with the forwarded
// email as its body and the secret both sides share (EMAIL_CHECK_SECRET).
// Answers with the reply for the Worker to send, or with why there is none.

// Three model calls, plus a model that is slow at times.
export const maxDuration = 60;

// Vercel takes request bodies up to 4.5 MB; the Worker sends nothing bigger.
const MAX_EMAIL_BYTES = 4 * 1024 * 1024;

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.EMAIL_CHECK_SECRET;
  if (!secret) return Response.json({ error: "not_configured" }, { status: 503 });
  if (!sameSecret(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const asked = request.headers.get("x-bufala-limit") ?? "ok";
  if (!LIMIT_STATES.includes(asked as LimitState)) return Response.json({ error: "bad_limit" }, { status: 400 });
  const raw = new Uint8Array(await request.arrayBuffer());
  const limit = raw.byteLength > MAX_EMAIL_BYTES ? "too_big" : (asked as LimitState);

  // Only the outcome is logged: the email's text must never reach the logs.
  const answer = await answerEmail(raw, limit);
  if ("skip" in answer) console.info(`Email check: no reply (${answer.skip})`);
  return Response.json(answer);
}

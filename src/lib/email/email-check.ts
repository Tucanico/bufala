import PostalMime, { type Address, type Email } from "postal-mime";
import { analyseMessage, type CheckOutcome } from "../check/analyse";
import { MAX_EMAIL_TEXT_LENGTH } from "../check/limits";
import { emailReply, noticeReply, type EmailReply } from "./email-reply";
import { findOriginal, forwardLanguage, originalBody, originalHead } from "./forwarded";
import { personalReplacements, shownText, visibleLength } from "./read-email";

// A forwarded email, from the Worker in email-worker/, turned into the reply
// the Worker sends back. The Worker counts the daily limits (it keeps the
// counters) and says where the sender stands; everything else is decided here.

export const LIMIT_STATES = ["ok", "sender", "total", "too_big"] as const;
export type LimitState = (typeof LIMIT_STATES)[number];

export type EmailCheckAnswer =
  | { reply: EmailReply }
  // No reply at all: Cloudflare couldn't vouch for the sender, so the reply
  // could reach someone whose address was faked; or the email was sent by a
  // machine (an auto-reply, a bounce), and answering could start a loop.
  | { skip: "unreadable" | "not_authenticated" | "automatic" };

// Fewer visible characters than this is no message: an empty forward, a signature.
const TOO_LITTLE = 20;

type Dependencies = { analyse: (text: string) => Promise<CheckOutcome> };

const defaults: Dependencies = {
  analyse: (text) => analyseMessage(text, undefined, undefined, undefined, MAX_EMAIL_TEXT_LENGTH),
};

function header(email: Email, key: string): string {
  return email.headers.find((h) => h.key === key)?.value.trim() ?? "";
}

function senderAddress(email: Email): string {
  const from: Address | undefined = email.from;
  return from && !from.group ? from.address.toLowerCase() : "";
}

// Cloudflare checks SPF, DKIM and DMARC before the Worker runs and puts its
// result first; a sender could add its own further down, so only the first
// counts (Cloudflare's Email Workers docs, read 2026-12-22).
function passedDmarc(email: Email): boolean {
  const results = header(email, "authentication-results");
  return /^mx\.cloudflare\.net\s*;/i.test(results) && /\bdmarc=pass\b/i.test(results);
}

function isAutomatic(email: Email): boolean {
  const autoSubmitted = header(email, "auto-submitted").toLowerCase();
  if (autoSubmitted && autoSubmitted !== "no") return true;
  if (/^(?:bulk|junk|list|auto_reply)$/i.test(header(email, "precedence"))) return true;
  if (header(email, "list-id") || header(email, "x-autoreply") || header(email, "x-autorespond")) return true;
  const address = senderAddress(email);
  return /^(?:mailer-daemon|postmaster|no-?reply|do-?not-?reply|bounces?)\b/.test(address) || address.endsWith("@bufala.app");
}

export async function answerEmail(raw: Uint8Array, limit: LimitState, deps: Dependencies = defaults): Promise<EmailCheckAnswer> {
  // Too big to send here: the Worker sent no email, only the state, so the
  // language can't be known and the notice is in Italian.
  if (limit === "too_big") return { reply: noticeReply("tooBig", "it") };

  let forward: Email;
  try {
    forward = await PostalMime.parse(raw, { forceRfc822Attachments: true });
  } catch {
    return { skip: "unreadable" };
  }
  if (!passedDmarc(forward)) return { skip: "not_authenticated" };
  if (isAutomatic(forward)) return { skip: "automatic" };
  // Every reply below is in the language of the person's mail program.
  const language = forwardLanguage(forward);
  if (limit === "sender") return { reply: noticeReply("senderLimit", language) };
  if (limit === "total") return { reply: noticeReply("totalLimit", language) };

  const original = await findOriginal(forward);
  const body = originalBody(original);
  if (visibleLength(body.text) < TOO_LITTLE) return { reply: noticeReply("nothingFound", language) };

  // The person who forwarded it is usually the one the original was sent to:
  // their address and name are replaced before anything else sees the text.
  const me = senderAddress(forward) ? [senderAddress(forward)] : [];
  const replacements = [
    ...personalReplacements(forward, { me }),
    ...(original.kind === "attached" ? personalReplacements(original.email, { me }) : []),
  ];
  const { text } = shownText(originalHead(original), body, replacements);
  const outcome = await deps.analyse(text.slice(0, MAX_EMAIL_TEXT_LENGTH));
  if (outcome.ok) return { reply: emailReply(outcome.result, language) };
  return { reply: noticeReply(outcome.error === "empty" ? "nothingFound" : "unavailable", language) };
}

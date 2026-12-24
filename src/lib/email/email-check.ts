import PostalMime, { type Address, type Email } from "postal-mime";
import { analyseMessage, type CheckOutcome } from "../check/analyse";
import { MAX_EMAIL_TEXT_LENGTH } from "../check/limits";
import type { Verdict } from "../check/schema";
import { readScreenshot } from "../check/screenshot";
import { emailReply, noticeReply, type EmailReply } from "./email-reply";
import { findOriginal, forwardLanguage, originalBody, originalHead } from "./forwarded";
import { anonymise, personalReplacements, shownText, visibleLength } from "./read-email";

// A forwarded email, from the Worker in email-worker/, turned into the reply
// the Worker sends back. The Worker counts the daily limits (it keeps the
// counters) and says where the sender stands; everything else is decided here.

export const LIMIT_STATES = ["ok", "sender", "total", "too_big"] as const;
export type LimitState = (typeof LIMIT_STATES)[number];

export type EmailCheckAnswer =
  // `verdict`: when the message was checked, for the daily count (usage.ts).
  | { reply: EmailReply; verdict?: Verdict }
  // No reply at all: Cloudflare couldn't vouch for the sender, so the reply
  // could reach someone whose address was faked; or the email was sent by a
  // machine (an auto-reply, a bounce), and answering could start a loop.
  | { skip: "unreadable" | "not_authenticated" | "automatic" };

// Fewer visible characters than this is no message: an empty forward, a signature.
const TOO_LITTLE = 20;

// Reading an image takes a second or two on the server; a few screenshots of
// one conversation fit, a whole album wouldn't.
const MAX_IMAGES = 3;

type Dependencies = {
  analyse: (text: string) => Promise<CheckOutcome>;
  read: typeof readScreenshot;
};

const defaults: Dependencies = {
  analyse: (text) => analyseMessage(text, undefined, undefined, undefined, MAX_EMAIL_TEXT_LENGTH),
  read: readScreenshot,
};

// The images attached to an email, the largest first (screenshots are bigger
// than logos and signature icons), then back in the order they were attached.
function images(email: Email): Blob[] {
  return email.attachments
    .flatMap((attachment, order) =>
      attachment.mimeType.startsWith("image/") && typeof attachment.content !== "string"
        ? [{ blob: new Blob([new Uint8Array(attachment.content)], { type: attachment.mimeType }), order }]
        : [],
    )
    .sort((a, b) => b.blob.size - a.blob.size)
    .slice(0, MAX_IMAGES)
    .sort((a, b) => a.order - b.order)
    .map(({ blob }) => blob);
}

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

// `replace`: stand-ins for the model and the image reader, in tests.
export async function answerEmail(raw: Uint8Array, limit: LimitState, replace: Partial<Dependencies> = {}): Promise<EmailCheckAnswer> {
  const deps = { ...defaults, ...replace };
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
  // Screenshots sent instead of a forward (an SMS, a WhatsApp chat) are read
  // as on the site, by our own server, and never stored. A forwarded email's
  // images belong to it (logos, banners) and aren't read.
  const attached = original.kind === "whole" ? images(forward) : [];
  const fromImages: string[] = [];
  for (const image of attached) {
    const read = await deps.read(image);
    if (read.ok) fromImages.push(read.text);
  }
  const hasText = visibleLength(body.text) >= TOO_LITTLE;
  if (!hasText && fromImages.length === 0) {
    return { reply: noticeReply(attached.length > 0 ? "unreadableImage" : "nothingFound", language) };
  }

  // The person who forwarded it is usually the one the original was sent to:
  // their address and name are replaced before anything else sees the text.
  const me = senderAddress(forward) ? [senderAddress(forward)] : [];
  const replacements = [
    ...personalReplacements(forward, { me }),
    ...(original.kind === "attached" ? personalReplacements(original.email, { me }) : []),
  ];
  const { text } = shownText(originalHead(original), body, replacements);
  // The person's own words around the screenshots, such as "è vero?", are
  // checked with them, as text typed next to a screenshot on the site is.
  const checked = [body.text ? text : "", ...fromImages.map((image) => anonymise(image, replacements))]
    .filter(Boolean)
    .join("\n\n");
  const outcome = await deps.analyse(checked.slice(0, MAX_EMAIL_TEXT_LENGTH));
  if (outcome.ok) return { reply: emailReply(outcome.result, language), verdict: outcome.result.verdict };
  return { reply: noticeReply(outcome.error === "empty" ? "nothingFound" : "unavailable", language) };
}

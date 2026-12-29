import { analyseMessage, type CheckOutcome } from "../check/analyse";
import type { Verdict } from "../check/schema";
import { readScreenshot } from "../check/screenshot";
import { anonymise, nameReplacements, privateReplacements } from "../email/read-email";
import { countCheck } from "../usage";
import { decideLimit, type WhatsAppLimit } from "./limits";
import { whatsappLanguage } from "./language";
import { downloadImage, sendText } from "./meta";
import type { Incoming } from "./webhook";
import { whatsappNotice, whatsappReply } from "./whatsapp-reply";

// One WhatsApp message turned into its answer: a text or a screenshot is
// checked as on the site; anything else gets a short notice or nothing.

export type WhatsAppAnswer =
  // `verdict`: when the message was checked, for the daily count (usage.ts).
  | { reply: string; verdict?: Verdict }
  // No reply: already answered, past the day's notice, or not a message
  // (a reaction, a system notice), where answering could start a loop.
  | { skip: "repeat" | "silent" | "ignored" };

// Things people send that we can't check, so they're told what we can.
const OTHER_CONTENT = new Set(["audio", "video", "document", "sticker", "location", "contacts"]);

// Fewer characters than this is a greeting or a question, not a message to check.
const TOO_LITTLE = 20;

type Dependencies = {
  limit: (message: Incoming) => Promise<WhatsAppLimit>;
  download: typeof downloadImage;
  read: typeof readScreenshot;
  analyse: (text: string) => Promise<CheckOutcome>;
};

const defaults: Dependencies = {
  limit: (message) => decideLimit({ messageId: message.id, sender: message.userId ?? message.phone ?? "" }),
  download: (id) => downloadImage(id),
  read: readScreenshot,
  analyse: (text) => analyseMessage(text),
};

// `replace`: stand-ins for the counters, Meta, the image reader and the model, in tests.
export async function answerWhatsApp(message: Incoming, replace: Partial<Dependencies> = {}): Promise<WhatsAppAnswer> {
  const deps = { ...defaults, ...replace };
  // From what the person sent, before a screenshot is read (language.ts).
  let language = whatsappLanguage(message.caption, message.text);
  const notice = (kind: Parameters<typeof whatsappNotice>[0]) => ({ reply: whatsappNotice(kind, language) });
  const checkable = message.type === "text" || message.type === "image";
  if (!checkable && !OTHER_CONTENT.has(message.type)) return { skip: "ignored" };

  // First, before reading an image or calling Mistral: both cost.
  const limit = await deps.limit(message);
  if (limit === "repeat" || limit === "silent") return { skip: limit };
  if (limit === "failed") return notice("unavailable");
  if (limit === "sender") return notice("senderLimit");
  if (limit === "total") return notice("totalLimit");
  if (!checkable) return notice("unsupported");

  let text = message.text ?? "";
  if (message.type === "image") {
    // Read on our server, as on the site, and never stored.
    if (!message.imageId) return notice("unreadableImage");
    const image = await deps.download(message.imageId);
    if (image === "failed") return notice("unavailable");
    if (image === "too_big") return notice("unreadableImage");
    const read = await deps.read(image);
    if (!read.ok) return notice("unreadableImage");
    // The person's own words next to the screenshot, such as "è vero?", are checked with it.
    text = [message.caption ?? "", read.text].filter(Boolean).join("\n\n");
    language = whatsappLanguage(message.caption, read.text);
  } else if (text.trim().length < TOO_LITTLE) {
    return notice("howTo");
  }

  // Their profile name and number are replaced before anything else sees the text.
  const replacements = [
    ...(message.name ? nameReplacements(message.name) : []),
    ...privateReplacements(message.phone ? [message.phone] : []),
  ];
  const outcome = await deps.analyse(anonymise(text, replacements));
  if (outcome.ok) return { reply: whatsappReply(outcome.result, language), verdict: outcome.result.verdict };
  if (outcome.error === "too_long") return notice("tooLong");
  if (outcome.error === "empty") return notice("howTo");
  return notice("unavailable");
}

// Answer one message and count it. Only outcomes are logged, never the text or who sent it.
export async function handleWhatsApp(message: Incoming): Promise<void> {
  const answer = await answerWhatsApp(message);
  if ("skip" in answer) {
    console.info(`WhatsApp check: no reply (${answer.skip})`);
    return;
  }
  await sendText({ phone: message.phone, userId: message.userId }, answer.reply);
  if (answer.verdict) await countCheck("whatsapp", answer.verdict);
}

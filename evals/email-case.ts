import PostalMime from "postal-mime";
import {
  bodyText,
  personalReplacements,
  sender,
  shownText,
  visibleLength,
  anonymise,
  type EmailOptions,
  type Replacement,
} from "../src/lib/email/read-email.ts";
import { MAX_MESSAGE_LENGTH } from "../src/lib/check/limits.ts";
import type { EvalCase } from "./cases.ts";

// Turns a real email (.eml) into a test case with the app's own email reader
// (src/lib/email/read-email.ts). The recipient's own details are replaced, in
// the text and in the case's name, so the saved file holds none.

export type { EmailOptions };

// A phishing email should come out 🟠 or 🔴; change a case in cases.json when not.
const WARNING: EvalCase["verdict"] = ["suspicious", "scam"];

// Below this, the body is probably an image a screenshot would show better.
const LITTLE_TEXT = 80;

export type EmailCase = { case: EvalCase; notes: string[] };

// The case's name comes from the file name, which is usually the subject and
// can hold your address or name ("{you@example.it}, congratulazioni!"): they
// are replaced first, as in the text.
function caseId(fileName: string, replacements: Replacement[]): string {
  const base = anonymise(fileName, replacements)
    .replace(/\.eml$/i, "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);
  return `real-${base || "email"}`;
}

export async function emailToCase(raw: string | Uint8Array, fileName: string, options: EmailOptions = {}): Promise<EmailCase> {
  const email = await PostalMime.parse(raw);
  const body = bodyText(email);
  const replacements = personalReplacements(email, options);
  const id = caseId(fileName, replacements);
  const notes: string[] = [];

  const { text, visible } = shownText([`Da: ${sender(email)}`, `Oggetto: ${email.subject ?? ""}`], body, replacements);
  if (visible > MAX_MESSAGE_LENGTH) notes.push(`cut from ${visible} to ${MAX_MESSAGE_LENGTH} visible characters, as in the app`);
  if (body.hidden > 0) notes.push(`${body.hidden} hidden block(s) left out`);
  if (visibleLength(body.text) < LITTLE_TEXT) notes.push("little text: the email may be mostly an image");
  if (email.attachments.length > 0) notes.push(`${email.attachments.length} attachment(s), not checked`);

  return { case: { id, verdict: WARNING, text }, notes };
}

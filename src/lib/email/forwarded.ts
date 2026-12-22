import PostalMime, { type Email } from "postal-mime";
import { bodyText, sender, type Body } from "./read-email";

// Where a forwarded email's original starts. Each mail program marks it its own
// way; the person's own note above it (often "è vero?") and their signature are
// left out. Checked against made-up forwards in the formats below; the real
// ones saved in evals/real/forwarded/ show how each program writes it.
const MARKERS = [
  // Gmail ("---------- Messaggio inoltrato ---------"), Thunderbird, and
  // Outlook on Windows ("-----Messaggio originale-----").
  /^ *-{2,} *(?:messaggio inoltrato|forwarded message|messaggio originale|original message) *-{2,} *$/im,
  // Apple Mail.
  /^ *(?:inizio messaggio inoltrato|begin forwarded message) *: *$/im,
  // A reply quoting the message instead of forwarding it.
  /^ *(?:il giorno|on) [^\n]{3,200}(?:ha scritto|wrote) *: *$/im,
];

// Outlook on the web and on phones writes no marker line, only a block of
// header lines: "Da: …", then "Inviato: …" or "Data: …", "A: …", "Oggetto: …".
// Hotmail's HTML puts a line break after each <br>, so blank lines can sit
// between them: only lines with text count towards the four.
const HEADER_BLOCK = /^ *(?:da|from) *:[^\n]*\n(?:(?:[ \t]*\n)*[ \t]*\S[^\n]*\n){0,4}?(?:[ \t]*\n)* *(?:oggetto|subject) *:/im;

// "I:", "Fwd:", "Inoltro:" and the like, in front of the original subject.
const FORWARD_PREFIX = /^(?:\s*(?:fwd?|i|inoltro|inoltra|r|re|rif|tr|wg)\s*:\s*)+/i;

export type Original =
  // Forwarded as an attachment: the original itself, with its own sender,
  // subject and links.
  | { kind: "attached"; email: Email }
  // Forwarded inline: the part of the forward from the original's first line,
  // header block included.
  | { kind: "inline"; body: Body }
  // No forward found (the person may have retyped or pasted it): the whole
  // email, under its subject without the forward prefix.
  | { kind: "whole"; body: Body; subject: string };

// The earliest mark wins: a forward of a forward keeps everything below it.
// A marker line itself is left out; a header block is kept, since its "Da:"
// and "Oggetto:" lines are the original's sender and subject.
function startOfOriginal(text: string): number | null {
  const starts = [
    ...MARKERS.map((marker) => marker.exec(text)).map((match) => (match ? match.index + match[0].length : null)),
    HEADER_BLOCK.exec(text)?.index ?? null,
  ].filter((at): at is number => at !== null);
  return starts.length > 0 ? Math.min(...starts) : null;
}

// A quoted reply puts "> " in front of each line of a plain-text email.
function unquote(text: string): string {
  return text.replace(/^ *>+ ?/gm, "");
}

// `forward` must be parsed with { forceRfc822Attachments: true }, or postal-mime
// folds an attached original into the forward's own text.
export async function findOriginal(forward: Email): Promise<Original> {
  const attached = forward.attachments.find((attachment) => attachment.mimeType === "message/rfc822");
  if (attached && typeof attached.content !== "string") {
    try {
      return { kind: "attached", email: await PostalMime.parse(attached.content) };
    } catch {
      // An attachment we can't read: fall back to the forward's own text.
    }
  }

  const body = bodyText(forward);
  const start = startOfOriginal(body.text);
  if (start !== null) return { kind: "inline", body: { ...body, text: unquote(body.text.slice(start)).trim() } };
  return { kind: "whole", body, subject: (forward.subject ?? "").replace(FORWARD_PREFIX, "").trim() };
}

// The lines a person would see above the body: an attached original's own
// sender and subject. An inline original carries them in its header block.
export function originalHead(original: Original): string[] {
  if (original.kind === "attached") {
    return [`Da: ${sender(original.email)}`, `Oggetto: ${original.email.subject ?? ""}`];
  }
  return original.kind === "whole" && original.subject ? [`Oggetto: ${original.subject}`] : [];
}

export function originalBody(original: Original): Body {
  return original.kind === "attached" ? bodyText(original.email) : original.body;
}

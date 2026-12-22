import PostalMime, { type Email } from "postal-mime";
import { bodyText, elementEnd, sender, type Body } from "./read-email";

// Where a forwarded email's original starts, and for Gmail and Apple Mail where
// it ends. Each mail program marks it its own way; the person's own note above
// it (often "è vero?") and their signature, above or below, are left out.
// Checked against made-up forwards in the formats below; the real ones saved in
// evals/real/forwarded/ show how each program writes it.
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

// Gmail keeps a forward inside a "gmail_quote" block and Apple Mail inside
// <blockquote type="cite">. What comes after the last of them is the person's,
// such as the signature Gmail puts below a forward by default.
const WRAPPER = /<(div|blockquote)\b[^>]*?\b(?:class *= *(["'])(?:[^"']*\s)?gmail_quote(?:\s[^"']*)?\2|type *= *(["'])cite\3)[^>]*>/gi;

// "I:", "Fwd:", "Inoltro:" and the like, in front of the original subject.
const FORWARD_PREFIX = /^(?:\s*(?:fwd?|i|inoltro|inoltra|r|re|rif|tr|wg)\s*:\s*)+/i;

export type Language = "it" | "en";

// The language of the person's mail program, from the first label it wrote on
// the forward: "Da:" or "From:", "Inizio messaggio inoltrato:" or "Begin
// forwarded message:", "Il giorno … ha scritto:" or "On … wrote:", "Messaggio
// originale" or "Original Message". Labels further down belong to the original.
// Gmail's "Forwarded message" line is in English whatever the language, so it
// doesn't count (Gmail in Italian writes "Da:" below it). Italian when there is
// none, as with an original forwarded as an attachment.
const LABEL = /^ *(?:((?:da|inizio messaggio inoltrato|il giorno [^\n]{3,200}ha scritto) *:|-{2,} *messaggio originale *-{2,})|((?:from|begin forwarded message|on [^\n]{3,200}wrote) *:|-{2,} *original message *-{2,}))/im;

export function forwardLanguage(forward: Email): Language {
  // The second group holds the English labels.
  return LABEL.exec(bodyText(forward).text)?.[2] ? "en" : "it";
}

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

  const whole = bodyText(forward);
  for (const body of [withoutTrailer(forward), whole]) {
    const start = body && startOfOriginal(body.text);
    if (body && start !== null) return { kind: "inline", body: { ...body, text: unquote(body.text.slice(start)).trim() } };
  }
  return { kind: "whole", body: whole, subject: (forward.subject ?? "").replace(FORWARD_PREFIX, "").trim() };
}

// The forward without what follows its last wrapper, or null when there's none
// to cut. A forward's header before the first wrapper means that wrapper is a
// quote inside the original (an Outlook forward of a reply), and cutting there
// would lose the original's own text.
function withoutTrailer(forward: Email): Body | null {
  const html = forward.html;
  if (!html) return null;
  const wrapper = new RegExp(WRAPPER.source, "gi");
  const first = wrapper.exec(html);
  if (!first || startOfOriginal(bodyText({ ...forward, html: html.slice(0, first.index) }).text) !== null) return null;
  let end = 0;
  for (let next: RegExpExecArray | null = first; next; next = wrapper.exec(html)) {
    end = elementEnd(html, next[1].toLowerCase(), next.index + next[0].length);
    wrapper.lastIndex = end;
  }
  return bodyText({ ...forward, html: html.slice(0, end) });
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

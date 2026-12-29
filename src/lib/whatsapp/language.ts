import type { Language } from "../email/forwarded";

// The language of a WhatsApp reply. A WhatsApp message carries no language
// setting and, unlike a forwarded email, no label written by the person's own
// app, so the words decide: the caption first, since the person wrote it
// themselves, then the message. English when a text has more English words
// than Italian ones, Italian otherwise. So an Italian scam forwarded without a
// caption is answered in Italian, even if the person speaks English.

// Common words that belong to one language only: "in", "no", "come", "a" and
// "link" are both English and Italian, so they count for neither.
const ENGLISH = new Set([
  "the", "and", "you", "your", "is", "are", "to", "of", "for", "this", "that", "with", "have", "has",
  "we", "our", "please", "hi", "hello", "hey", "dear", "it", "my", "me", "not", "will", "be", "from",
  "on", "at", "can", "if", "was", "what", "an", "or", "thanks", "thank", "yes", "mum", "mom", "dad",
  "scam", "real", "account", "now", "today", "here", "click", "pay", "been",
]);
const ITALIAN = new Set([
  "il", "lo", "la", "le", "gli", "di", "del", "della", "dei", "che", "è", "e", "per", "un", "una",
  "uno", "non", "sono", "hai", "ho", "ha", "mi", "ti", "ci", "si", "tuo", "tua", "suo", "sua",
  "questo", "questa", "con", "da", "al", "alla", "nel", "nella", "ciao", "grazie", "buongiorno",
  "salve", "pacco", "conto", "entro", "ore", "oggi", "codice", "vero", "truffa", "mamma", "papà",
  "perché", "cosa", "anche", "ma", "o",
]);

// Web and email addresses: "poste-consegne.info/pacco" says nothing about the language.
const ADDRESSES = /(?:https?:\/\/|www\.)\S+|\S+\.[a-z]{2,}(?:\/\S*)?/gi;

function lean(text: string): Language | undefined {
  const words = text.replace(ADDRESSES, " ").toLowerCase().match(/\p{L}+(?:-\p{L}+)*/gu) ?? [];
  let english = 0;
  let italian = 0;
  for (const word of words) {
    if (ENGLISH.has(word)) english++;
    else if (ITALIAN.has(word)) italian++;
  }
  if (english === italian) return undefined;
  return english > italian ? "en" : "it";
}

// The first text that leans one way decides; Italian when none does.
export function whatsappLanguage(...texts: (string | undefined)[]): Language {
  for (const text of texts) {
    const language = text ? lean(text) : undefined;
    if (language) return language;
  }
  return "it";
}

import { createTranslator } from "next-intl";
import enMessages from "../../../messages/en.json";
import itMessages from "../../../messages/it.json";
import type { CheckResult } from "../check/analyse";
import { CONTACT_EMAIL } from "../contact";
import { checkSections, disclaimerLine, MARK, type Section } from "../email/email-reply";
import type { Language } from "../email/forwarded";

// The answer to a WhatsApp message: the email reply's sections (the page's
// sentences), written as one WhatsApp text, where *stars* make a title bold.
// Every reply says how to reach a person, as Meta asks of automated chats.

// Meta refuses longer texts (its text-messages page, read 2026-12-29).
export const MAX_TEXT_LENGTH = 4096;

export type WhatsAppNotice =
  | "howTo"
  | "unsupported"
  | "unreadableImage"
  | "tooLong"
  | "unavailable"
  | "senderLimit"
  | "totalLimit";

function translator(language: Language) {
  // Both files have the same keys (the typecheck holds the English to the Italian).
  const messages = (language === "en" ? enMessages : itMessages) as typeof itMessages;
  return createTranslator({ locale: language, messages, namespace: "whatsapp" });
}
const TEXTS = { it: translator("it"), en: translator("en") };

function person(language: Language): string {
  return TEXTS[language]("person", { address: CONTACT_EMAIL });
}

export function whatsappReply(answer: CheckResult, language: Language): string {
  const t = TEXTS[language];
  return render([
    { lines: [t("intro")] },
    ...checkSections(answer, language),
    { lines: [disclaimerLine(language), t("again"), person(language)] },
  ]);
}

// A short answer that isn't a check: how to use it, a limit reached, a failure.
export function whatsappNotice(notice: WhatsAppNotice, language: Language): string {
  return render([{ lines: [TEXTS[language](notice), person(language)] }]);
}

function render(sections: Section[]): string {
  return sections.map(asText).join("\n\n");
}

function asText(section: Section): string {
  const title = section.title ? [`${section.verdict ? `${MARK[section.verdict]} ` : ""}*${section.title}*`] : [];
  const items = (section.items ?? []).map((item, i) => (section.numbered ? `${i + 1}. ${item}` : `- ${item}`));
  return [...title, ...items, ...(section.lines ?? [])].join("\n");
}

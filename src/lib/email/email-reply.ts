import { createTranslator } from "next-intl";
import enMessages from "../../../messages/en.json";
import itMessages from "../../../messages/it.json";
import { routing } from "../../i18n/routing";
import type { CheckResult } from "../check/analyse";
import { genuinePaymentText, reasonText, safeStepText, verifyAddressText } from "../check/answer-text";
import type { Verdict } from "../check/schema";
import { WEB_RISK_ADVISORY, WEB_RISK_LEARN_MORE } from "../check/web-risk";
import { CHECK_EMAIL } from "../contact";
import type { Language } from "./forwarded";

// The answer to a forwarded email, with the same sentences as the page
// (answer-text.ts), in the language of the person's mail program
// (forwardLanguage). Sent as plain text and as simple HTML with large type,
// from one list of sections.

const SITE = "https://bufala.app";

function translators(language: Language) {
  // Both files have the same keys (the typecheck holds the English to the Italian).
  const messages = (language === "en" ? enMessages : itMessages) as typeof itMessages;
  return {
    result: createTranslator({ locale: language, messages, namespace: "result" }),
    email: createTranslator({ locale: language, messages, namespace: "email" }),
    // The disclaimer page's address: Italian at the bare domain, English under /en.
    disclaimer: `${SITE}${language === routing.defaultLocale ? "" : `/${language}`}${routing.pathnames["/avvertenze"][language]}`,
  };
}
const TEXTS = { it: translators("it"), en: translators("en") };

export type EmailReply = { text: string; html: string };
export type Notice = "nothingFound" | "unreadableImage" | "unavailable" | "tooBig" | "senderLimit" | "totalLimit";

export type Section = {
  title?: string;
  // Shown before the title, in the verdict's colour.
  verdict?: Verdict;
  lines?: string[];
  items?: string[];
  numbered?: boolean;
};

// The colour is never the only signal (as on the page): each verdict has its own mark and title.
export const MARK: Record<Verdict, string> = { scam: "🔴", suspicious: "🟠", no_signs: "⚪" };
const COLOUR: Record<Verdict, string> = { scam: "#b3261e", suspicious: "#9a4a00", no_signs: "#4a4540" };

// The page's disclaimer line, with the disclaimer page's address written out.
export function disclaimerLine(language: Language): string {
  const { result, disclaimer } = TEXTS[language];
  return result.markup("disclaimerLine", { link: (chunks) => `${chunks}: ${disclaimer}` });
}

function closing(language: Language): Section {
  const { email } = TEXTS[language];
  return { lines: [disclaimerLine(language), email("footer", { address: CHECK_EMAIL })] };
}

export function emailReply(answer: CheckResult, language: Language): EmailReply {
  const { email } = TEXTS[language];
  return render([{ lines: [email("intro")] }, ...checkSections(answer, language), closing(language)], language);
}

// The answer itself, from the verdict to the reminder, as the page words it.
// Shared with the WhatsApp reply (whatsapp-reply.ts), which has its own intro
// and closing.
export function checkSections(answer: CheckResult, language: Language): Section[] {
  const { result } = TEXTS[language];
  const warning = answer.verdict !== "no_signs";
  const reasons = answer.reasons.map((reason) => reasonText(reason, answer, result));
  if (warning && reasons.length === 0) reasons.push(result("genericReason"));
  const webRisk = answer.webRiskThreats && answer.reasons.includes("dangerous_link")
    ? [
        `${result("webRisk.advisory")}: ${WEB_RISK_ADVISORY}`,
        ...answer.webRiskThreats.map((threat) => `${result(`webRisk.learn.${threat}`)}: ${WEB_RISK_LEARN_MORE[threat]}`),
      ]
    : [];
  const genuinePayment = genuinePaymentText(answer, result);
  const verifyAddress = verifyAddressText(answer, result);

  const sections: Section[] = [
    { verdict: answer.verdict, title: result(`verdict.${answer.verdict}.title`), lines: [result(`verdict.${answer.verdict}.body`)] },
  ];
  if (reasons.length > 0 || genuinePayment) {
    sections.push({
      // On the page too, a genuine payment line alone stands without the "Perché" title.
      title: reasons.length > 0 ? result("whyTitle") : undefined,
      items: reasons,
      lines: [...webRisk, ...(genuinePayment ? [genuinePayment] : [])],
    });
  }
  // As on the page, the steps are written for a scam, so they only follow a warning.
  if (warning) {
    sections.push({
      title: result("safeStepTitle"),
      items: [safeStepText(answer, result), ...(verifyAddress ? [verifyAddress] : [])],
    });
    sections.push({
      title: result("alreadyActed.title"),
      items: (["bank", "passwords", "report"] as const).map((step) => result(`alreadyActed.${step}`)),
      numbered: true,
    });
  }
  sections.push({ lines: [result("reminder")] });
  return sections;
}

// A short answer that isn't a check: a limit reached, nothing to check, a failure.
export function noticeReply(notice: Notice, language: Language): EmailReply {
  const { email } = TEXTS[language];
  // After a limit, inviting another forward would contradict the notice.
  const limit = notice === "senderLimit" || notice === "totalLimit";
  return render(
    [{ lines: [email(notice)] }, ...(limit ? [] : [{ lines: [email("footer", { address: CHECK_EMAIL })] }])],
    language,
  );
}

function render(sections: Section[], language: Language): EmailReply {
  return { text: sections.map(asText).join("\n\n"), html: asHtml(sections, language) };
}

function asText(section: Section): string {
  const title = section.title ? [`${section.verdict ? `${MARK[section.verdict]} ` : ""}${section.title}`] : [];
  const items = (section.items ?? []).map((item, i) => (section.numbered ? `${i + 1}. ${item}` : `- ${item}`));
  return [...title, ...items, ...(section.lines ?? [])].join("\n");
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Escaped, with each web address made a link.
function inline(text: string): string {
  return escapeHtml(text).replace(/https:\/\/[^\s<]+[^\s<.,;:)]/g, (url) => `<a href="${url}">${url}</a>`);
}

function asHtml(sections: Section[], language: Language): string {
  const parts = sections.map((section) => {
    const title = section.verdict
      ? `<h1 style="font-size:24px;line-height:1.3;margin:24px 0 6px;color:${COLOUR[section.verdict]}">${MARK[section.verdict]} ${inline(section.title ?? "")}</h1>`
      : section.title
        ? `<h2 style="font-size:20px;line-height:1.3;margin:24px 0 6px">${inline(section.title)}</h2>`
        : "";
    const tag = section.numbered ? "ol" : "ul";
    const items = section.items?.length
      ? `<${tag} style="margin:0 0 12px;padding-left:24px">${section.items.map((item) => `<li style="margin:0 0 8px">${inline(item)}</li>`).join("")}</${tag}>`
      : "";
    const lines = (section.lines ?? []).map((line) => `<p style="margin:0 0 12px">${inline(line)}</p>`).join("");
    return title + items + lines;
  });
  return `<!DOCTYPE html><html lang="${language}"><body style="margin:0;padding:16px"><div style="max-width:600px;font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:1.5">${parts.join("")}</div></body></html>`;
}

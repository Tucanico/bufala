import type { useTranslations } from "next-intl";
import type { CheckResult } from "./analyse";
import type { Sign } from "./schema";

// The sentences of an answer that depend on the result, shared by the page
// (check-result.tsx) and the email reply (email-reply.ts), so both always say
// the same thing.
export type ResultTranslator = ReturnType<typeof useTranslations<"result">>;

export function reasonText(reason: Sign, result: CheckResult, t: ResultTranslator): string {
  return reason === "lookalike_link" && result.imitatedName
    ? t("lookalikeOf", { name: result.imitatedName })
    : t(`signs.${reason}`);
}

export function safeStepText(result: CheckResult, t: ResultTranslator): string {
  if (!result.organisationName || !result.officialPhones) return t(`safeStep.${result.sender}`);
  return t("safeStepOfficial", {
    name: result.organisationName,
    count: result.officialPhones.length,
    phones: result.officialPhones
      .map(({ number, label }) => (label === "plain" ? number : `${number} (${t(`phoneLabel.${label}`)})`))
      .join(` ${t("phoneOr")} `),
  });
}

export function verifyAddressText(result: CheckResult, t: ResultTranslator): string | null {
  if (!result.organisationName || !result.verifyAddress) return null;
  return t("verifyAddress", {
    id: result.verifyAddress.organisationId,
    name: result.organisationName,
    address: result.verifyAddress.address,
  });
}

export function genuinePaymentText(result: CheckResult, t: ResultTranslator): string | null {
  return result.genuinePaymentFrom ? t("genuinePayment", { name: result.genuinePaymentFrom }) : null;
}

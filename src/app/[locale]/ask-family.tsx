"use client";

import { useTranslations } from "next-intl";
import { defangLinks } from "@/lib/check/redact";
import type { Verdict } from "@/lib/check/schema";
import { Icon } from "./icons";

// Sends the message and Bufala's answer to someone the person trusts, from
// their own phone: the share menu (WhatsApp, SMS, email…) where the browser
// has one, otherwise WhatsApp. Nothing goes through Bufala. Links are defanged
// so the family member can't tap the scam's link by mistake.
export function AskFamily({ verdict, message, screenshot }: { verdict: Verdict; message: string; screenshot: Blob | null }) {
  const t = useTranslations("result");

  async function ask() {
    const files = screenshot ? [new File([screenshot], "messaggio.jpg", { type: screenshot.type || "image/jpeg" })] : [];
    const withFiles = files.length > 0 && navigator.canShare?.({ files }) === true;
    const quoted = message.trim() && t("askFamily.quoted", { message: defangLinks(message.trim()) });
    const text = [
      t("askFamily.text", { verdict: t(`verdict.${verdict}.title`) }),
      quoted,
      // A screenshot that can't travel with the text: the person sends it themselves.
      screenshot && !withFiles ? t("askFamily.photoApart") : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    if (navigator.share) {
      try {
        await navigator.share(withFiles ? { text, files } : { text });
        return;
      } catch (error) {
        // Closing the menu is a choice, not a failure.
        if ((error as Error).name === "AbortError") return;
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  return (
    <button type="button" onClick={ask} className="btn btn-soft justify-start px-4 text-left">
      <Icon name="users" className="size-[1.1rem] text-brand" />
      {t("askFamily.button")}
    </button>
  );
}

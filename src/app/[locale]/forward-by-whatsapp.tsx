import { useTranslations } from "next-intl";
import { CHECK_WHATSAPP, whatsappChatLink } from "@/lib/contact";
import { Icon } from "./icons";

// WhatsApp comes first on the home page and on Come funziona (decided by the
// founder on 2026-12-29): older people in Italy use it more than email. WhatsApp
// only lets you forward to a saved contact or a chat you already have, so the
// button opens a chat with Bufala with a greeting already written: once it's
// sent, Bufala is among the chats to forward to, and its answer explains how.
export function ForwardByWhatsApp() {
  const t = useTranslations("home.whatsapp");

  return (
    <section className="card p-5">
      <h2 className="card-title flex gap-2.5">
        <Icon name="chat" className="size-[1.4rem] text-brand" />
        {t("title")}
      </h2>
      {/* One tap selects the whole number, to copy it or save it as a
          contact. It never breaks over two lines, so it shrinks a little
          on the narrowest phones (320 px) to stay inside the card. */}
      <p className="mt-2 select-all whitespace-nowrap font-display text-[clamp(1.1rem,5.8vw,1.3rem)] font-bold">
        {CHECK_WHATSAPP}
      </p>
      <a
        href={whatsappChatLink(t("greeting"))}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-primary mt-3"
      >
        {t("open")}
      </a>
      <ol className="steps mt-4 grid gap-3.5 text-[0.95rem] leading-[1.4]">
        {(["chat", "forward", "reply"] as const).map((step) => (
          <li key={step} className="flex gap-3">
            {t(`steps.${step}`)}
          </li>
        ))}
      </ol>
      <p className="mt-4 text-[0.9rem] text-muted">{t("sms")}</p>
    </section>
  );
}

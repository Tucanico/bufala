import { useTranslations } from "next-intl";
import { CHECK_WHATSAPP, whatsappChatLink } from "@/lib/contact";
import { Icon } from "./icons";

// WhatsApp comes first on the home page and on Come funziona (decided by the
// founder on 2026-12-29): older people in Italy use it more than email. WhatsApp
// only lets you forward to a saved contact or a chat you already have, so the
// button opens a chat with Bufala with a greeting already written: once it's
// sent, Bufala is among the chats to forward to, and its answer explains how.
export function ForwardByWhatsApp({ className = "mt-6" }: { className?: string }) {
  const t = useTranslations("home.whatsapp");

  return (
    <section className={`card p-5 lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:gap-8 lg:p-6 ${className}`}>
      <div>
        <h2 className="flex items-center gap-2 font-display text-[1.25rem] font-extrabold leading-tight">
          <Icon name="chat" className="size-[1.3rem] shrink-0 text-brand" />
          {t("title")}
        </h2>
        {/* One tap selects the whole number, to copy it or save it as a
            contact. It never breaks over two lines, so it shrinks a little
            on the narrowest phones (320 px) to stay inside the card. */}
        <p className="mt-2 select-all whitespace-nowrap font-display text-[clamp(1.1rem,5.8vw,1.3rem)] font-extrabold text-brand">
          {CHECK_WHATSAPP}
        </p>
        <a
          href={whatsappChatLink(t("greeting"))}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-outline mt-3"
        >
          {t("open")}
        </a>
      </div>
      <div>
        <ol className="steps mt-4 grid gap-3 text-[0.95rem] leading-[1.4] lg:mt-0">
          {(["chat", "forward", "reply"] as const).map((step) => (
            <li key={step} className="flex gap-3">
              {t(`steps.${step}`)}
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[0.9rem] text-muted">{t("sms")}</p>
      </div>
    </section>
  );
}

import { useTranslations } from "next-intl";
import { CHECK_EMAIL } from "@/lib/contact";
import { Icon } from "./icons";

// Forwarding comes before the paste box on the home page (decided by the
// founder on 2026-12-24): a forwarded email carries the real address behind
// each link and the sender's address, which pasting the text loses. It follows
// the WhatsApp card (forward-by-whatsapp.tsx), and SMS go in the form below.
// Come funziona shows the same cards first, so the two pages say the same.
export function ForwardByEmail({ className = "mt-6" }: { className?: string }) {
  const t = useTranslations("home.email");
  const [local, domain] = CHECK_EMAIL.split("@");

  return (
    <section className={`card p-5 lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:gap-8 lg:p-6 ${className}`}>
      <div>
        <h2 className="flex items-center gap-2 font-display text-[1.25rem] font-extrabold leading-tight">
          <Icon name="mail" className="size-[1.3rem] shrink-0 text-brand" />
          {t("title")}
        </h2>
        {/* One tap selects the whole address, to copy it. On a narrow phone it
            breaks after the "@", not inside "bufala.app". */}
        <p className="mt-2 select-all font-display text-[1.3rem] font-extrabold text-brand [overflow-wrap:anywhere]">
          {local}@<wbr />
          {domain}
        </p>
      </div>
      <div>
        <ol className="steps mt-4 grid gap-3 text-[0.95rem] leading-[1.4] lg:mt-0">
          {(["open", "address", "reply"] as const).map((step) => (
            <li key={step} className="flex gap-3">
              {t(`steps.${step}`)}
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[0.9rem] text-muted">{t("screenshots")}</p>
      </div>
    </section>
  );
}

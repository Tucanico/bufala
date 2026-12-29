import { useTranslations } from "next-intl";
import { CheckForm } from "./check-form";
import { ForwardByEmail } from "./forward-by-email";
import { ForwardByWhatsApp } from "./forward-by-whatsapp";

export default function HomePage() {
  const t = useTranslations("home");

  return (
    <main className="mx-auto max-w-page px-5 pb-12 pt-2">
      <div className="mx-auto max-w-xl lg:max-w-none">
        <h1 className="mt-5 font-display text-[1.9rem] font-extrabold leading-[1.08] tracking-[-0.03em]">
          {t("title")}
        </h1>
        <p className="mt-2 text-muted">{t("subtitle")}</p>
        <ForwardByWhatsApp />
        <ForwardByEmail className="mt-4" />
      </div>
      <CheckForm
        intro={
          <h2 className="mt-8 font-display text-[1.25rem] font-extrabold leading-tight">{t("pasteTitle")}</h2>
        }
      />
    </main>
  );
}

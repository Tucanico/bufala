import { useTranslations } from "next-intl";
import { CheckForm } from "./check-form";
import { ForwardByEmail } from "./forward-by-email";
import { ForwardByWhatsApp } from "./forward-by-whatsapp";
import { Icon } from "./icons";

export default function HomePage() {
  const t = useTranslations("home");

  return (
    <main className="mx-auto max-w-page px-5 pb-12 pt-2">
      <div className="mx-auto max-w-xl lg:max-w-none">
        <h1 className="page-title lg:text-[2.2rem]">{t("title")}</h1>
        <p className="mt-1 text-muted">{t("subtitle")}</p>
        <div className="mt-5 grid gap-4 lg:grid-cols-2 lg:items-start">
          <ForwardByWhatsApp />
          <ForwardByEmail />
        </div>
      </div>
      <CheckForm
        intro={
          <h2 className="card-title flex gap-2.5">
            <Icon name="clipboard" className="size-[1.4rem] text-brand" />
            {t("pasteTitle")}
          </h2>
        }
      />
    </main>
  );
}

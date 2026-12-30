import type { Metadata } from "next";
import { Atkinson_Hyperlegible, Lexend } from "next/font/google";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { Logo } from "./icons";
import { CATCH_INSTALL_OFFER } from "./install-offer";
import { LanguageSwitch } from "./language-switch";
import { HeaderTabs, TabBar } from "./main-nav";
import { APPLY_THEME } from "./theme";
import { ThemeSwitch } from "./theme-switch";
import "../globals.css";

// next/font downloads these at build time and serves them from our domain, so
// visitors' browsers never contact Google.
const heading = Lexend({ subsets: ["latin"], variable: "--font-heading", display: "swap" });
const body = Atkinson_Hyperlegible({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-body",
  display: "swap",
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "metadata" });
  // The link preview: the picture comes from opengraph-image.tsx.
  return {
    title: t("title"),
    description: t("description"),
    openGraph: {
      title: t("title"),
      description: t("description"),
      siteName: "Bufala",
      locale: locale === "it" ? "it_IT" : "en_GB",
      type: "website",
    },
    twitter: { card: "summary_large_image" },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "footer" });

  return (
    // suppressHydrationWarning: APPLY_THEME may add data-theme before React starts.
    <html lang={locale} suppressHydrationWarning className={`${heading.variable} ${body.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPLY_THEME }} />
        <script dangerouslySetInnerHTML={{ __html: CATCH_INSTALL_OFFER }} />
      </head>
      <body>
        <NextIntlClientProvider>
          <header className="bar sticky top-0 z-10">
            <div className="mx-auto flex h-[3.6rem] max-w-page items-center gap-1.5 px-5 lg:gap-6">
              <Link
                href="/"
                className="mr-auto flex items-center gap-2 rounded-lg font-display text-[1.2rem] font-semibold tracking-[-0.01em] lg:mr-0"
              >
                <Logo className="size-[2.2rem]" />
                Bufala
              </Link>
              <HeaderTabs />
              <div className="flex items-center gap-1.5 sm:gap-2">
                <ThemeSwitch />
                <LanguageSwitch />
              </div>
            </div>
          </header>
          {children}
          {/* Room at the end for the phone's tabs, which cover the page's last lines. */}
          <footer className="mx-auto max-w-page px-5 pb-28 pt-2 lg:pb-10">
            <nav aria-label={t("label")} className="flex flex-wrap gap-x-6 gap-y-2 text-[0.9rem] text-muted">
              <Link href="/privacy" className="underline underline-offset-4">
                {t("privacy")}
              </Link>
              <Link href="/avvertenze" className="underline underline-offset-4">
                {t("disclaimer")}
              </Link>
            </nav>
          </footer>
          <TabBar />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

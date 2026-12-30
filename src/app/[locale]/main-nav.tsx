"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { Icon, type IconName } from "./icons";

const PAGES = [
  { href: "/", label: "home", short: "homeShort", icon: "check" },
  { href: "/come-funziona", label: "howItWorks", short: "howItWorks", icon: "info" },
  { href: "/chi-siamo", label: "about", short: "about", icon: "user" },
] as const satisfies readonly { href: string; label: string; short: string; icon: IconName }[];

// The same three pages twice, one of the two always hidden: beside the logo on
// a computer, as tabs at the bottom on a phone, where a thumb reaches them.
export function HeaderTabs() {
  const t = useTranslations("nav");
  const pathname = usePathname();

  return (
    <nav aria-label={t("label")} className="hidden flex-1 gap-1 text-[0.9rem] lg:flex">
      {PAGES.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? "page" : undefined}
          className="border-b-2 border-transparent px-3 py-2 text-muted aria-[current=page]:border-brand aria-[current=page]:text-ink"
        >
          {t(label)}
        </Link>
      ))}
    </nav>
  );
}

export function TabBar() {
  const t = useTranslations("nav");
  const pathname = usePathname();

  return (
    <nav aria-label={t("label")} className="tabbar fixed inset-x-0 bottom-0 z-10 flex px-1 pb-2 pt-1.5 lg:hidden">
      {PAGES.map(({ href, short, icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? "page" : undefined}
          className="flex min-w-0 flex-1 flex-col items-center gap-0.5 text-center text-[0.72rem] leading-tight text-muted aria-[current=page]:font-bold aria-[current=page]:text-brand"
        >
          <Icon name={icon} className="size-[1.4rem]" />
          {t(short)}
        </Link>
      ))}
    </nav>
  );
}

"use client";

import { useTranslations } from "next-intl";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { Icon } from "./icons";
import { THEME_KEY } from "./theme";

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const isDark = () => document.documentElement.dataset.theme === "dark";

function show(dark: boolean) {
  if (dark) document.documentElement.dataset.theme = "dark";
  else delete document.documentElement.dataset.theme;
  listeners.forEach((listener) => listener());
}

// Storage can be blocked by the browser's settings: the switch then works
// until the page is closed.
function savedDark(): boolean | null {
  try {
    return localStorage.getItem(THEME_KEY) === "dark";
  } catch {
    return null;
  }
}
function save(dark: boolean) {
  try {
    if (dark) localStorage.setItem(THEME_KEY, "dark");
    else localStorage.removeItem(THEME_KEY);
  } catch {}
}

export function ThemeSwitch() {
  const t = useTranslations("theme");
  const dark = useSyncExternalStore(subscribe, isDark, () => false);

  // Changing language draws the whole page again, <html> included, without
  // the head script: put the choice back before it's seen.
  useLayoutEffect(() => {
    const saved = savedDark();
    if (saved !== null && saved !== isDark()) show(saved);
  }, []);

  const label = t(dark ? "toLight" : "toDark");
  return (
    <button
      type="button"
      onClick={() => {
        save(!dark);
        show(!dark);
      }}
      aria-label={label}
      title={label}
      className="grid size-[2.2rem] shrink-0 cursor-pointer place-items-center rounded-full bg-pill focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      <Icon name={dark ? "sun" : "moon"} className="size-[1.2rem]" />
    </button>
  );
}

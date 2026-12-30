import type { Page } from "@playwright/test";

export const THEMES = ["light", "dark"] as const;

// What the switch in the header does, without clicking it. Stored too: the
// switch puts the stored choice back when it starts, which can be after this.
export async function setTheme(page: Page, theme: (typeof THEMES)[number]) {
  await page.evaluate((name) => {
    if (name === "dark") {
      localStorage.setItem("bufala-theme", "dark");
      document.documentElement.dataset.theme = "dark";
    } else {
      localStorage.removeItem("bufala-theme");
      delete document.documentElement.dataset.theme;
    }
  }, theme);
}

import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { ANSWERS, fakeAnswer } from "./fake-answer";

const it = JSON.parse(readFileSync("messages/it.json", "utf8")).result;
const MESSAGE = "Banca Esempio: conto sospeso, accedi su https://banca-esempio.xyz/login";

type Shared = { text: string; files: string[] };
type Sent = { shared: Shared[]; opened: string[] };

// Stand-ins for the phone's share menu (or none, as on most computers) and
// for window.open: they record what the button would send.
async function fakeShare(page: Page, share: "menu" | "closed" | "none", canShareFiles = true) {
  await page.addInitScript(
    ({ share, canShareFiles }) => {
      const record = { shared: [] as { text: string; files: string[] }[], opened: [] as string[] };
      Object.assign(window, { record });
      window.open = (url) => {
        record.opened.push(String(url));
        return null;
      };
      if (share === "none") {
        Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
        return;
      }
      Object.defineProperty(navigator, "canShare", { configurable: true, value: () => canShareFiles });
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async (data: { text: string; files?: File[] }) => {
          if (share === "closed") throw new DOMException("closed", "AbortError");
          record.shared.push({ text: data.text, files: (data.files ?? []).map((file) => file.type) });
        },
      });
    },
    { share, canShareFiles },
  );
}

const sent = (page: Page) => page.evaluate(() => (window as unknown as { record: Sent }).record);

async function check(page: Page, message = MESSAGE) {
  await fakeAnswer(page, ANSWERS.scam);
  await page.goto("/");
  if (message) await page.getByLabel("Incolla qui il messaggio che hai ricevuto").fill(message);
  else await page.locator("#screenshot").setInputFiles("tests/fixtures/made-up-bank-sms-dark.png");
  await page.getByRole("button", { name: "Controlla il messaggio" }).click();
  await expect(page.getByRole("heading", { name: it.verdict.scam.title })).toBeVisible();
}

test("the share menu gets Bufala's answer and the message, with its link not tappable", async ({ page }) => {
  await fakeShare(page, "menu");
  await check(page);
  await page.getByRole("button", { name: it.askFamily.button }).click();
  await expect.poll(async () => (await sent(page)).shared.length).toBe(1);
  const [{ text, files }] = (await sent(page)).shared;
  expect(text).toContain(`«${it.verdict.scam.title}»`);
  expect(text).toContain("banca-esempio[.]xyz/login");
  expect(text).not.toContain("https://");
  expect(files).toEqual([]);
  expect((await sent(page)).opened).toEqual([]);
});

test("a screenshot goes along as a photo", async ({ page }) => {
  await fakeShare(page, "menu");
  await check(page, "");
  await page.getByRole("button", { name: it.askFamily.button }).click();
  await expect.poll(async () => (await sent(page)).shared.length).toBe(1);
  const [{ text, files }] = (await sent(page)).shared;
  expect(files).toHaveLength(1);
  expect(text).not.toContain(it.askFamily.photoApart);
});

test("without a share menu, WhatsApp opens with the same text, and says the photo comes apart", async ({ page }) => {
  await fakeShare(page, "none");
  await check(page, "");
  await page.getByRole("button", { name: it.askFamily.button }).click();
  await expect.poll(async () => (await sent(page)).opened.length).toBe(1);
  const url = new URL((await sent(page)).opened[0]);
  expect(url.origin).toBe("https://wa.me");
  expect(url.searchParams.get("text")).toContain(it.verdict.scam.title);
  expect(url.searchParams.get("text")).toContain(it.askFamily.photoApart);
});

test("closing the share menu does nothing else", async ({ page }) => {
  await fakeShare(page, "closed");
  await check(page);
  await page.getByRole("button", { name: it.askFamily.button }).click();
  await page.waitForTimeout(300);
  expect(await sent(page)).toEqual({ shared: [], opened: [] });
});

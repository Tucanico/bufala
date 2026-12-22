import { readFile } from "node:fs/promises";
import { afterAll, expect, test } from "vitest";
import { stopOcr } from "../src/lib/check/ocr";
import { readScreenshot } from "../src/lib/check/screenshot";
import { answerEmail } from "../src/lib/email/email-check";

// Real OCR, no fakes: proves the engine starts and the bundled Italian and
// English files load from node_modules. The fixture is a made-up SMS.
afterAll(async () => {
  await stopOcr();
});

test(
  "reads a dark-mode SMS screenshot, keeping a wrapped link whole",
  async () => {
    const png = await readFile(new URL("./fixtures/made-up-bank-sms-dark.png", import.meta.url));
    const result = await readScreenshot(new Blob([png]));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.text).toContain("accesso anomalo");
    expect(result.text).toContain("https://intesa-verifica-sicura.com/login?id=88231");
  },
  30_000,
);

test(
  "a screenshot attached to an email reaches the same reader intact",
  async () => {
    const png = await readFile(new URL("./fixtures/made-up-bank-sms-dark.png", import.meta.url));
    const raw = [
      "Authentication-Results: mx.cloudflare.net; dkim=pass header.d=example.org; dmarc=pass header.from=example.org",
      'From: "Giulia Bianchi" <giulia.bianchi@example.org>',
      "To: controlla@bufala.app",
      "Subject: IMG_2041.PNG",
      "Message-ID: <screenshot@example.org>",
      "MIME-Version: 1.0",
      'Content-Type: multipart/mixed; boundary="b1"',
      "",
      "--b1",
      "Content-Type: text/plain; charset=utf-8",
      "",
      "",
      "--b1",
      "Content-Type: image/png",
      "Content-Transfer-Encoding: base64",
      'Content-Disposition: attachment; filename="IMG_2041.PNG"',
      "",
      png.toString("base64").replace(/.{76}/g, "$&\r\n"),
      "--b1--",
      "",
    ].join("\r\n");
    let seen = "";
    await answerEmail(new TextEncoder().encode(raw), "ok", {
      analyse: async (text) => {
        seen = text;
        return { ok: true, result: { verdict: "scam", reasons: [], sender: "bank" } };
      },
    });
    expect(seen).toContain("https://intesa-verifica-sicura.com/login?id=88231");
  },
  30_000,
);

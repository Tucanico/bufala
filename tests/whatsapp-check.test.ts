import { describe, expect, test, vi } from "vitest";
import type { CheckOutcome, CheckResult } from "../src/lib/check/analyse";
import { SIGN_ORDER } from "../src/lib/check/schema";
import { WEB_RISK_THREATS } from "../src/lib/check/web-risk";
import type { WhatsAppLimit } from "../src/lib/whatsapp/limits";
import type { Incoming } from "../src/lib/whatsapp/webhook";
import { answerWhatsApp } from "../src/lib/whatsapp/whatsapp-check";
import { MAX_TEXT_LENGTH, whatsappReply } from "../src/lib/whatsapp/whatsapp-reply";

// Every outside part is a stand-in: no counters, no Meta, no OCR, no model.
const SMS = "Poste Italiane: il tuo pacco è in giacenza, paga 1,99 euro su https://poste-consegne.info";
const message = (extra: Partial<Incoming> = {}): Incoming => ({ id: "wamid.1", phone: "393331234567", name: "Pina Bianchi", type: "text", text: SMS, ...extra });
const scam: CheckResult = { verdict: "scam", reasons: ["lookalike_link"], sender: "poste", imitatedName: "Poste Italiane" };

function stand(limit: WhatsAppLimit = "ok", outcome: CheckOutcome = { ok: true, result: scam }) {
  return {
    limit: vi.fn(async () => limit),
    noteChecked: vi.fn(async () => {}),
    checkedRecently: vi.fn(async () => false),
    download: vi.fn(async () => new Blob([new Uint8Array([1])], { type: "image/png" }) as Blob | "too_big" | "failed"),
    read: vi.fn(async () => ({ ok: true as const, text: "Il tuo conto è bloccato, accedi su https://banca-sicura.top" })),
    analyse: vi.fn<(text: string) => Promise<CheckOutcome>>(async () => outcome),
  };
}

describe("a WhatsApp message", () => {
  test("a text is checked, and answered with the verdict, the steps and a way to reach a person", async () => {
    const deps = stand();
    const answer = await answerWhatsApp(message(), deps);
    expect(answer).toMatchObject({ verdict: "scam" });
    const reply = (answer as { reply: string }).reply;
    expect(reply).toContain("🔴 *");
    expect(reply).toContain("Poste Italiane");
    expect(reply).toContain("info@bufala.app");
    expect(reply).toContain("inoltralo qui");
    expect(reply).not.toMatch(/controlla@bufala\.app/);
    // A missing translation would show its key.
    expect(reply).not.toMatch(/\b(?:result|whatsapp|email)\.\w/);
    expect(deps.analyse).toHaveBeenCalledWith(SMS);
  });

  test("their profile name and number are replaced before the check", async () => {
    const deps = stand();
    await answerWhatsApp(message({ text: "Gentile Pina Bianchi, richiama il 333 123 4567 o Bianchi verrà addebitato" }), deps);
    const checked = deps.analyse.mock.calls[0][0];
    expect(checked).not.toMatch(/Pina|Bianchi|333 123 4567/);
    expect(checked).toContain("Mario Rossi");
    expect(checked).toContain("[privato]");
  });

  test("a screenshot is downloaded, read on our server and checked with its caption", async () => {
    const deps = stand();
    await answerWhatsApp(message({ type: "image", text: undefined, imageId: "media-9", caption: "è vero?" }), deps);
    expect(deps.download).toHaveBeenCalledWith("media-9");
    expect(deps.analyse.mock.calls[0][0]).toBe("è vero?\n\nIl tuo conto è bloccato, accedi su https://banca-sicura.top");
  });

  test("an image that can't be read, or is too big, gets the notice; a failed download is 'try again'", async () => {
    const unreadable = stand();
    unreadable.read.mockResolvedValueOnce({ ok: false, error: "unreadable_image" } as never);
    const image = message({ type: "image", text: undefined, imageId: "media-9" });
    expect(await answerWhatsApp(image, unreadable)).toEqual({ reply: expect.stringContaining("screenshot più nitido") });
    const big = stand();
    big.download.mockResolvedValueOnce("too_big");
    expect(await answerWhatsApp(image, big)).toEqual({ reply: expect.stringContaining("screenshot più nitido") });
    const lost = stand();
    lost.download.mockResolvedValueOnce("failed");
    expect(await answerWhatsApp(image, lost)).toEqual({ reply: expect.stringContaining("Riprova tra qualche minuto") });
    for (const deps of [unreadable, big, lost]) expect(deps.analyse).not.toHaveBeenCalled();
  });

  test("an English message, or an English caption, gets the answer in English; Italian otherwise", async () => {
    const english = await answerWhatsApp(message({ text: "Hi Mum, it's me, this is my new number. Can you pay a bill for me today?" }), stand());
    expect((english as { reply: string }).reply).toContain("Here is what Bufala found");
    expect((english as { reply: string }).reply).not.toMatch(/\b(?:result|whatsapp|email)\.\w/);
    // The screenshot is Italian, but the person asked in English.
    const caption = await answerWhatsApp(message({ type: "image", text: undefined, imageId: "media-9", caption: "Is this real?" }), stand());
    expect((caption as { reply: string }).reply).toContain("Here is what Bufala found");
    expect(await answerWhatsApp(message({ text: "Hi" }), stand())).toEqual({ reply: expect.stringContaining("forward it here as it is") });
    const italian = await answerWhatsApp(message(), stand());
    expect((italian as { reply: string }).reply).toContain("Ecco cosa ha trovato Bufala");
  });

  test("a short question right after a check gets no reply, since the answer covers it; otherwise how to use it", async () => {
    const deps = stand();
    deps.checkedRecently.mockResolvedValueOnce(true);
    expect(await answerWhatsApp(message({ text: "è vero?" }), deps)).toEqual({ skip: "follow_up" });
    expect(await answerWhatsApp(message({ text: "è vero?" }), deps)).toEqual({ reply: expect.stringContaining("inoltralo qui così com'è") });
    expect(deps.analyse).not.toHaveBeenCalled();
  });

  test("a text or a screenshot is noted as checked before the check, so a question typed meanwhile is a follow-up", async () => {
    const deps = stand();
    const order: string[] = [];
    deps.noteChecked.mockImplementation(async () => void order.push("noted"));
    deps.analyse.mockImplementation(async () => {
      order.push("checked");
      return { ok: true, result: scam };
    });
    await answerWhatsApp(message(), deps);
    await answerWhatsApp(message({ type: "image", text: undefined, imageId: "media-9" }), deps);
    expect(order).toEqual(["noted", "checked", "noted", "checked"]);
    // A greeting or a voice note isn't a check.
    deps.noteChecked.mockClear();
    await answerWhatsApp(message({ text: "Ciao" }), deps);
    await answerWhatsApp(message({ type: "audio", text: undefined }), deps);
    expect(deps.noteChecked).not.toHaveBeenCalled();
  });

  test("a greeting gets how to use it, without a model call", async () => {
    const deps = stand();
    expect(await answerWhatsApp(message({ text: "Ciao, è vero?" }), deps)).toEqual({ reply: expect.stringContaining("inoltralo qui così com'è") });
    expect(deps.analyse).not.toHaveBeenCalled();
  });

  test("a voice note, a video or a sticker gets what we can check, and still counts towards the limit", async () => {
    for (const type of ["audio", "video", "document", "sticker", "location", "contacts"]) {
      const deps = stand();
      expect(await answerWhatsApp(message({ type, text: undefined }), deps)).toEqual({ reply: expect.stringContaining("solo messaggi scritti e screenshot") });
      expect(deps.limit).toHaveBeenCalled();
      expect(deps.analyse).not.toHaveBeenCalled();
    }
  });

  test("a reaction or a system notice gets no reply and doesn't count", async () => {
    for (const type of ["reaction", "system", "unsupported", "button", "something_new"]) {
      const deps = stand();
      expect(await answerWhatsApp(message({ type }), deps)).toEqual({ skip: "ignored" });
      expect(deps.limit).not.toHaveBeenCalled();
    }
  });

  test("the limits come first: a notice, or silence, and no check", async () => {
    const cases: [WhatsAppLimit, object][] = [
      ["repeat", { skip: "repeat" }],
      ["silent", { skip: "silent" }],
      ["sender", { reply: expect.stringContaining("numero massimo di controlli su WhatsApp") }],
      ["total", { reply: expect.stringContaining("troppi messaggi da controllare su WhatsApp") }],
      ["failed", { reply: expect.stringContaining("Riprova tra qualche minuto") }],
    ];
    for (const [limit, expected] of cases) {
      const deps = stand(limit);
      expect(await answerWhatsApp(message(), deps)).toEqual(expected);
      expect(deps.analyse).not.toHaveBeenCalled();
      expect(deps.download).not.toHaveBeenCalled();
    }
  });

  test("a failed, too long or empty check gets its notice and isn't counted", async () => {
    const cases: [CheckOutcome, string][] = [
      [{ ok: false, error: "unavailable" }, "Riprova tra qualche minuto"],
      [{ ok: false, error: "too_long" }, "troppo lungo"],
      [{ ok: false, error: "empty" }, "inoltralo qui così com'è"],
    ];
    for (const [outcome, words] of cases) {
      expect(await answerWhatsApp(message(), stand("ok", outcome))).toEqual({ reply: expect.stringContaining(words) });
    }
  });

  test("every notice says how to reach a person", async () => {
    for (const limit of ["sender", "total", "failed"] as const) {
      expect(((await answerWhatsApp(message(), stand(limit))) as { reply: string }).reply).toContain("info@bufala.app");
    }
  });
});

describe("the WhatsApp answer", () => {
  test("the longest answer still fits in one WhatsApp text", () => {
    const longest: CheckResult = {
      verdict: "scam",
      reasons: [...SIGN_ORDER],
      sender: "bank",
      organisationName: "Intesa Sanpaolo",
      officialPhones: [{ number: "800 303 303", label: "free" }, { number: "+39 011 8019 200", label: "card_block" }],
      imitatedName: "Intesa Sanpaolo",
      verifyAddress: { organisationId: "intesa-sanpaolo", address: "intesasanpaolo.com" },
      genuinePaymentFrom: "Intesa Sanpaolo",
      webRiskThreats: [...WEB_RISK_THREATS],
    };
    for (const language of ["it", "en"] as const) {
      const reply = whatsappReply(longest, language);
      expect(reply.length).toBeLessThanOrEqual(MAX_TEXT_LENGTH);
      // Bold titles only: a stray star would turn the rest of a line bold.
      for (const line of reply.split("\n")) expect((line.match(/\*/g) ?? []).length % 2).toBe(0);
    }
  });

  test("a message with no signs gets no steps written for a scam", () => {
    const reply = whatsappReply({ verdict: "no_signs", reasons: [], sender: "other" }, "it");
    expect(reply).toContain("⚪ *");
    expect(reply).not.toContain("1. ");
  });
});

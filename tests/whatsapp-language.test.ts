import { expect, test } from "vitest";
import { whatsappLanguage } from "../src/lib/whatsapp/language";

test("an English text is answered in English, an Italian one in Italian", () => {
  expect(whatsappLanguage("Hi Mum, it's me, I dropped my phone. Can you help me pay a bill today?")).toBe("en");
  expect(whatsappLanguage("Your package is on hold. Pay 1.99 € at dhl-pay-now.com/parcel")).toBe("en");
  expect(
    whatsappLanguage("Poste Italiane: il tuo pacco è in giacenza. Paga 1,99 € per la riconsegna entro 24 ore: poste-consegne.info/pacco"),
  ).toBe("it");
});

test("a greeting is enough to choose", () => {
  expect(whatsappLanguage("Hi")).toBe("en");
  expect(whatsappLanguage("Hello!")).toBe("en");
  expect(whatsappLanguage("Ciao")).toBe("it");
});

test("the caption, written by the person, comes before the message", () => {
  const italianScam = "Il tuo conto è bloccato, accedi su https://banca-sicura.top";
  expect(whatsappLanguage("Is this real?", italianScam)).toBe("en");
  expect(whatsappLanguage("è vero?", "Your account is locked, log in at secure-bank.top")).toBe("it");
  // A caption with no telling words leaves it to the message.
  expect(whatsappLanguage("???", "Your account is locked")).toBe("en");
});

test("addresses, numbers and empty texts don't decide: Italian by default", () => {
  expect(whatsappLanguage("poste-consegne.info/pacco")).toBe("it");
  expect(whatsappLanguage("https://the-account-is-yours.com/your/account")).toBe("it");
  expect(whatsappLanguage(undefined, "")).toBe("it");
  expect(whatsappLanguage("333 123 4567")).toBe("it");
});

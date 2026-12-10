import { expect, test } from "vitest";
import { applyFacts, findFacts } from "../src/lib/check/facts";
import { AMAZON, ORGANISATIONS, POSTE, PREMIUM, TIM } from "./fixtures/organisations";
// PARCELS (ParcelCo) says on its site that it asks for customs duties by message.

const facts = (text: string) => findFacts(text, ORGANISATIONS, PREMIUM);

test("a look-alike site adds a high-risk sign and names what it imitates", () => {
  const found = facts("Il tuo pacco è in giacenza: poste-consegne.info/pacco");
  expect(found.addSigns).toEqual(["lookalike_link"]);
  expect(found.imitated).toBe(POSTE);
  expect(found.organisation).toBe(POSTE);
});

test("a look-alike email address counts too", () => {
  expect(facts("Scrivi a assistenza@amazon-rimborsi.com").addSigns).toEqual(["lookalike_link"]);
});

test("shortened links and premium-rate numbers add their signs", () => {
  expect(facts("Clicca bit.ly/abc oppure chiama il 899 123 456").addSigns).toEqual([
    "shortened_link",
    "premium_number",
  ]);
});

test("a reviewed organisation's own links and numbers remove the matching model signs", () => {
  const found = facts("Poste Italiane: segui la spedizione su https://www.poste.it/cerca o chiama lo 06 0000 1111");
  expect(found.removeSigns).toEqual(["link_to_act", "call_this_number"]);
  expect(applyFacts(["link_to_act", "call_this_number", "urgency"], found)).toEqual(["urgency"]);
});

test("an unreviewed organisation's links and numbers never remove a sign", () => {
  const found = facts("TIM: offerta su https://www.tim.it/offerte, info al 187 000 0000");
  expect(TIM.reviewed).toBeNull();
  expect(found.removeSigns).toEqual([]);
  expect(found.organisation).toBe(TIM);
});

test("one unknown link among official ones keeps the link sign", () => {
  expect(facts("Vai su www.poste.it e poi su poste-verifica.top").removeSigns).toEqual([]);
});

test("the organisation named first in the message is the claimed sender", () => {
  expect(facts("Amazon: il tuo ordine, pagato con PostePay, è in arrivo").organisation).toBe(AMAZON);
  expect(facts("Ciao, ci vediamo domani").organisation).toBeNull();
});

test("names match whole words only", () => {
  expect(facts("Ho visto Timothy ieri").organisation).toBeNull();
});

test("a payment may be genuine only from a reviewed organisation that says it asks, linking only to its own site", () => {
  expect(facts("ParcelCo: paga i dazi su https://www.parcelco.test/dazi").paymentMayBeGenuine).toBe(true);
  expect(facts("ParcelCo: paga i dazi su parcelco-dazi.top/pay").paymentMayBeGenuine).toBe(false);
  expect(facts("ParcelCo: paga i dazi entro oggi").paymentMayBeGenuine).toBe(false);
  expect(facts("ParcelCo: paga su https://www.parcelco.test e su altro-sito.top/x").paymentMayBeGenuine).toBe(false);
  // Poste is reviewed but doesn't say it asks for payment by message.
  expect(facts("Poste Italiane: paga su https://www.poste.it/paga").paymentMayBeGenuine).toBe(false);
});

test("signs added by the facts take their place in the display order", () => {
  const found = facts("Paga qui: poste-consegne.info/pacco");
  expect(applyFacts(["urgency", "asks_for_payment"], found)).toEqual([
    "lookalike_link",
    "asks_for_payment",
    "urgency",
  ]);
});

test("only sites we know nothing about are left for the age check", () => {
  const found = facts("Vai su poste.it, bit.ly/abc, poste-consegne.info e offerta-nuova.xyz");
  expect(found.unknownHosts).toEqual(["offerta-nuova.xyz"]);
});

test("a link hiding its address behind a name and an @, or a bare number address, adds a high-risk sign", () => {
  // From real scam emails (2026-12-10): the number after the @ is the site, in hex, decimal or octal.
  for (const text of [
    "Vai al mio account (http://hotmail.it@0x3624faa2/9oTaZRZ)",
    "Il suo profilo: http://hotmail.it@861087794/i4EzxuH",
    "http://hotmail.it@06324636601/NpSCiyY/Mario/",
    "Accedi su https://poste.it@poste-accesso.com/login",
    "Conferma qui: http://51.83.40.50/conferma",
    "Conferma qui: http://[2001:db8::1]/conferma",
  ]) {
    expect(facts(text).addSigns, text).toContain("disguised_link");
  }
});

test("ordinary links, an @ in a link's path, email addresses and a home router's address aren't disguised", () => {
  for (const text of [
    "Vai su https://www.poste.it/accesso",
    "Leggi https://medium.com/@mario/come-riconoscere-una-truffa",
    "Scrivi a assistenza@esempio.it",
    "Per configurare il modem apri http://192.168.1.1 dal browser",
  ]) {
    expect(facts(text).addSigns, text).not.toContain("disguised_link");
  }
});

test("a word mixing Latin letters with Cyrillic or Greek look-alikes adds a high-risk sign", () => {
  // From a real BNL phishing email: Cyrillic В and а inside Latin words.
  expect(facts("ВNL: conferma l'accesso all'аreа Clienti").addSigns).toContain("mixed_alphabets");
  expect(facts("Il tuo cοdice è pronto").addSigns).toContain("mixed_alphabets");
});

test("accented letters, a word wholly in another alphabet and emoji don't count as mixed", () => {
  for (const text of ["Città, perché è già così", "Привет, ci vediamo a Москва?", "Ciao 🐉💰 a presto"]) {
    expect(facts(text).addSigns).not.toContain("mixed_alphabets");
  }
});

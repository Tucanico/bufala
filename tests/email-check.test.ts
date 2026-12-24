import PostalMime from "postal-mime";
import { describe, expect, test } from "vitest";
import type { CheckOutcome } from "../src/lib/check/analyse";
import { answerEmail } from "../src/lib/email/email-check";
import { emailReply } from "../src/lib/email/email-reply";
import { findOriginal, originalHead } from "../src/lib/email/forwarded";
import en from "../messages/en.json";
import it from "../messages/it.json";

// Made-up forwards in the shapes Gmail, Outlook and Apple Mail write, from a
// made-up person (Giulia Bianchi) who forwards a made-up scam.
const PERSON = "giulia.bianchi@example.org";
const PASSED = "mx.cloudflare.net; dkim=pass header.d=example.org; dmarc=pass header.from=example.org; spf=pass";

function eml({
  html,
  text,
  subject = "I: Il suo conto è sospeso",
  auth = PASSED,
  extraHeaders = [],
  attachment,
  images = [],
}: {
  html?: string;
  text?: string;
  subject?: string;
  auth?: string | null;
  extraHeaders?: string[];
  attachment?: string;
  // Attached files: their type and size (the bytes are filler).
  images?: { type: string; size: number }[];
}): Uint8Array {
  const head = [
    ...(auth ? [`Authentication-Results: ${auth}`] : []),
    `From: "Giulia Bianchi" <${PERSON}>`,
    "To: controlla@bufala.app",
    `Subject: =?utf-8?B?${Buffer.from(subject).toString("base64")}?=`,
    "Message-ID: <abc@example.org>",
    ...extraHeaders,
    "MIME-Version: 1.0",
  ];
  const part = html
    ? ["Content-Type: text/html; charset=utf-8", "Content-Transfer-Encoding: base64", "", Buffer.from(html).toString("base64")]
    : ["Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "", Buffer.from(text ?? "").toString("base64")];
  if (!attachment && images.length === 0) return new TextEncoder().encode([...head, ...part, ""].join("\r\n"));
  const files = images.flatMap(({ type, size }, i) => [
    "--b1",
    `Content-Type: ${type}`,
    "Content-Transfer-Encoding: base64",
    `Content-Disposition: attachment; filename="foto${i + 1}"`,
    "",
    Buffer.alloc(size, i + 1).toString("base64"),
  ]);
  return new TextEncoder().encode(
    [
      ...head,
      'Content-Type: multipart/mixed; boundary="b1"',
      "",
      "--b1",
      ...part,
      ...(attachment
        ? ["--b1", "Content-Type: message/rfc822", 'Content-Disposition: attachment; filename="originale.eml"', "", attachment]
        : []),
      ...files,
      "--b1--",
      "",
    ].join("\r\n"),
  );
}

const SCAM_HTML = `<p>Gentile cliente, il suo conto è sospeso. <a href="https://poste-verifica.top/login?u=giulia.bianchi%40example.org">Accedi qui</a> entro 24 ore.</p>`;

// Gmail on the web, as it writes a forward: the marker line in English even in
// Italian, the whole forward inside "gmail_quote", and the signature (Gmail's
// default) below the original, outside it.
const GMAIL = `<div dir="ltr"><div>È vero? Grazie</div><div><br></div><div class="gmail_quote"><div dir="ltr" class="gmail_attr">---------- Forwarded message ---------<br>Da: <strong class="gmail_sendername" dir="auto">Poste Italiane</strong> <span dir="auto">&lt;<a href="mailto:no-reply@poste-verifica.top">no-reply@poste-verifica.top</a>&gt;</span><br>Date: lun 22 dic 2026 alle ore 10:00<br>Subject: Il suo conto è sospeso<br>To: &lt;<a href="mailto:${PERSON}">${PERSON}</a>&gt;<br></div><br><br>${SCAM_HTML}</div><br clear="all"><div><br></div><span class="gmail_signature_prefix">-- </span><br><div dir="ltr" class="gmail_signature" data-smartmail="gmail_signature"><div dir="ltr">Giulia Bianchi<br>via Roma 1, Torino<br>333 123 4567</div></div></div>`;

// The Gmail app on a phone: the marker and the labels in Italian.
const GMAIL_APP = `<div dir="auto">È vero?</div><br><div class="gmail_quote"><div dir="ltr" class="gmail_attr">---------- Messaggio inoltrato ---------<br>Da: <strong class="gmail_sendername" dir="auto">Poste Italiane</strong> <span dir="auto">&lt;<a href="mailto:no-reply@poste-verifica.top">no-reply@poste-verifica.top</a>&gt;</span><br>Data: lun 22 dic 2026, 10:00<br>Oggetto: Il suo conto è sospeso<br>A: &lt;<a href="mailto:${PERSON}">${PERSON}</a>&gt;<br></div><br><br>${SCAM_HTML}</div><div dir="auto">Giulia Bianchi, via Roma 1</div>`;

const OUTLOOK = `<div>guarda questa</div><hr style="display:inline-block;width:98%">
<div><b>Da:</b> Poste Italiane &lt;no-reply@poste-verifica.top&gt;<br><b>Inviato:</b> lunedì 22 dicembre 2026 10:00<br><b>A:</b> Giulia Bianchi &lt;${PERSON}&gt;<br><b>Oggetto:</b> Il suo conto è sospeso</div>${SCAM_HTML}`;

// Hotmail (Outlook on the web) as it really writes it: a line break after
// each <br>, which leaves blank lines between the header lines.
const HOTMAIL = `<div style="font-family: Calibri, Helvetica, sans-serif">È vero?<br>Giulia Bianchi, via Roma 1</div>
<div id="appendonsend"></div>
<hr style="display:inline-block;width:98%" tabindex="-1">
<div id="divRplyFwdMsg" dir="ltr"><font face="Calibri, sans-serif" style="font-size:11pt" color="#000000"><b>Da:</b> Poste Italiane &lt;no-reply@poste-verifica.top&gt;<br>
<b>Inviato:</b> lunedì 22 dicembre 2026 10:00<br>
<b>A:</b> ${PERSON} &lt;${PERSON}&gt;<br>
<b>Oggetto:</b> Il suo conto è sospeso</font>
<div>&nbsp;</div>
</div>${SCAM_HTML}`;

// Apple Mail's plain text, and its HTML on an iPhone and on a Mac: the
// header lines in another order, each label in bold, the original in a
// blockquote, and the phone's signature above the marker.
const APPLE = `Questa è una truffa?\n\nInizio messaggio inoltrato:\n\nDa: Poste Italiane <no-reply@poste-verifica.top>\nOggetto: Il suo conto è sospeso\n\nGentile cliente, il suo conto è sospeso. Accedi su https://poste-verifica.top/login entro 24 ore.`;

const APPLE_IPHONE = `<html><head><meta http-equiv="content-type" content="text/html; charset=utf-8"></head><body dir="auto">Questa è una truffa?<br id="lineBreakAtBeginningOfSignature"><div dir="ltr">Inviato da iPhone</div><div dir="ltr"><br>Inizio messaggio inoltrato:<br><br></div><blockquote type="cite"><div dir="ltr"><b>Da:</b> Poste Italiane &lt;no-reply@poste-verifica.top&gt;<br><b>Data:</b> 22 dicembre 2026 alle ore 10:00:00 CET<br><b>A:</b> ${PERSON}<br><b>Oggetto:</b> <b>Il suo conto è sospeso</b><br></div></blockquote><blockquote type="cite"><div dir="ltr">${SCAM_HTML}</div></blockquote></body></html>`;

const APPLE_MAC = `<html><head><meta http-equiv="content-type" content="text/html; charset=utf-8"></head><body style="overflow-wrap: break-word; -webkit-nbsp-mode: space; line-break: after-white-space;">Questa è una truffa?<br id="lineBreakAtBeginningOfMessage"><div><br><blockquote type="cite"><div>Inizio messaggio inoltrato:</div><br class="Apple-interchange-newline"><div style="margin-top: 0px; margin-right: 0px; margin-bottom: 0px; margin-left: 0px;"><span style="font-family: -webkit-system-font, Helvetica Neue, Helvetica, sans-serif; color:rgba(0, 0, 0, 1.0);"><b>Da: </b></span><span style="font-family: -webkit-system-font, Helvetica Neue, Helvetica, sans-serif;">Poste Italiane &lt;<a href="mailto:no-reply@poste-verifica.top">no-reply@poste-verifica.top</a>&gt;<br></span></div><div style="margin-top: 0px; margin-right: 0px; margin-bottom: 0px; margin-left: 0px;"><span style="font-family: -webkit-system-font, Helvetica Neue, Helvetica, sans-serif; color:rgba(0, 0, 0, 1.0);"><b>Oggetto: </b></span><span style="font-family: -webkit-system-font, Helvetica Neue, Helvetica, sans-serif;"><b>Il suo conto è sospeso</b><br></span></div><div style="margin-top: 0px; margin-right: 0px; margin-bottom: 0px; margin-left: 0px;"><span style="font-family: -webkit-system-font, Helvetica Neue, Helvetica, sans-serif; color:rgba(0, 0, 0, 1.0);"><b>Data: </b></span><span style="font-family: -webkit-system-font, Helvetica Neue, Helvetica, sans-serif;">22 dicembre 2026, 10:00:00 CET<br></span></div><div style="margin-top: 0px; margin-right: 0px; margin-bottom: 0px; margin-left: 0px;"><span style="font-family: -webkit-system-font, Helvetica Neue, Helvetica, sans-serif; color:rgba(0, 0, 0, 1.0);"><b>A: </b></span><span style="font-family: -webkit-system-font, Helvetica Neue, Helvetica, sans-serif;">Giulia Bianchi &lt;<a href="mailto:${PERSON}">${PERSON}</a>&gt;<br></span></div><br><div>${SCAM_HTML}</div></blockquote></div><br><div>Giulia Bianchi<br>via Roma 1, Torino</div></body></html>`;

const QUOTED = `Cos'è?\n\nIl giorno lun 22 dic 2026 alle 10:00 Poste Italiane <no-reply@poste-verifica.top> ha scritto:\n> Gentile cliente, il suo conto è sospeso.\n> Accedi su https://poste-verifica.top/login entro 24 ore.`;

const ATTACHED = [
  "From: Poste Italiane <no-reply@poste-verifica.top>",
  `To: Giulia Bianchi <${PERSON}>`,
  "Subject: Il suo conto è sospeso",
  "MIME-Version: 1.0",
  "Content-Type: text/html; charset=utf-8",
  "",
  SCAM_HTML,
].join("\r\n");

async function parse(raw: Uint8Array) {
  return PostalMime.parse(raw, { forceRfc822Attachments: true });
}

// The text the check receives, with a fake model that sees nothing.
async function checkedText(raw: Uint8Array): Promise<string> {
  let seen = "";
  await answerEmail(raw, "ok", {
    analyse: async (text) => {
      seen = text;
      return { ok: true, result: { verdict: "no_signs", reasons: [], sender: "other" } };
    },
  });
  return seen;
}

describe("finding the original inside a forward", () => {
  test.each([
    ["Gmail", { html: GMAIL }],
    ["the Gmail app", { html: GMAIL_APP }],
    ["Outlook", { html: OUTLOOK }],
    ["Hotmail", { html: HOTMAIL }],
    ["Apple Mail in plain text", { text: APPLE }],
    ["Apple Mail on an iPhone", { html: APPLE_IPHONE }],
    ["Apple Mail on a Mac", { html: APPLE_MAC }],
    ["a quoted reply", { text: QUOTED }],
  ])("%s: the original's sender and text, without the person's note or signature", async (_, body) => {
    const text = await checkedText(eml(body));
    expect(text).toContain("Gentile cliente, il suo conto è sospeso.");
    expect(text).toContain("poste-verifica.top");
    for (const note of ["È vero?", "guarda questa", "Questa è una truffa?", "Cos'è?", "via Roma", "333 123 4567", "Inviato da iPhone"]) {
      expect(text).not.toContain(note);
    }
  });

  test("Gmail, Outlook, Hotmail and Apple Mail keep the original's sender line and each link's real address", async () => {
    for (const html of [GMAIL, GMAIL_APP, OUTLOOK, HOTMAIL, APPLE_IPHONE, APPLE_MAC]) {
      const text = await checkedText(eml({ html }));
      expect(text).toMatch(/^Da: Poste Italiane <no-reply@poste-verifica\.top>/);
      expect(text).toContain("Accedi qui (https://poste-verifica.top/login?u=");
    }
  });

  test("a quote inside the original isn't taken for the end of a forward", async () => {
    const reply = `<div>guarda questa</div><div><b>Da:</b> Poste Italiane &lt;no-reply@poste-verifica.top&gt;<br><b>Oggetto:</b> R: Il suo conto</div><p>Come le scrivevamo:</p><blockquote type="cite">Il suo conto è in verifica.</blockquote><p>Paghi qui la penale: <a href="https://poste-verifica.top/paga">paga</a></p>`;
    const text = await checkedText(eml({ html: reply }));
    expect(text).toContain("paga (https://poste-verifica.top/paga)");
    expect(text).not.toContain("guarda questa");
  });

  test("a quoted reply loses its > marks", async () => {
    expect(await checkedText(eml({ text: QUOTED }))).not.toMatch(/^>/m);
  });

  test("an email forwarded as an attachment is read as itself, sender and subject first", async () => {
    const forward = await parse(eml({ text: "Ti giro questa", attachment: ATTACHED }));
    const original = await findOriginal(forward);
    expect(original.kind).toBe("attached");
    expect(originalHead(original)).toEqual(["Da: Poste Italiane <no-reply@poste-verifica.top>", "Oggetto: Il suo conto è sospeso"]);
    const text = await checkedText(eml({ text: "Ti giro questa", attachment: ATTACHED }));
    expect(text).toContain("Accedi qui (https://poste-verifica.top/login?u=");
    expect(text).not.toContain("Ti giro questa");
  });

  test("without a forward, the whole email is checked under its subject without the prefix", async () => {
    const text = await checkedText(eml({ text: "Il suo conto è sospeso, accedi su https://poste-verifica.top/login", subject: "Fwd: I: Avviso" }));
    expect(text.startsWith("Oggetto: Avviso\n\n")).toBe(true);
  });

  test("the person's own name and address are replaced before the check", async () => {
    for (const body of [
      { html: GMAIL },
      { html: GMAIL_APP },
      { html: OUTLOOK },
      { html: HOTMAIL },
      { html: APPLE_IPHONE },
      { html: APPLE_MAC },
      { text: "x", attachment: ATTACHED },
    ]) {
      const text = (await checkedText(eml(body))).toLowerCase();
      expect(text).not.toContain("giulia");
      expect(text).not.toContain("bianchi");
      expect(text).not.toContain("example.org");
    }
  });
});

describe("what gets a reply", () => {
  const neverCalled = { analyse: async (): Promise<CheckOutcome> => { throw new Error("the model must not be asked"); } };

  test("no reply when Cloudflare couldn't vouch for the sender, or the first result isn't Cloudflare's", async () => {
    for (const auth of [null, "mx.cloudflare.net; dmarc=fail header.from=example.org", "evil.example; dmarc=pass"]) {
      expect(await answerEmail(eml({ html: GMAIL, auth }), "ok", neverCalled)).toEqual({ skip: "not_authenticated" });
    }
  });

  test("no reply to auto-replies, bounces and mailing lists", async () => {
    for (const extraHeaders of [["Auto-Submitted: auto-replied"], ["Precedence: bulk"], ["List-Id: <news.example.org>"]]) {
      expect(await answerEmail(eml({ html: GMAIL, extraHeaders }), "ok", neverCalled)).toEqual({ skip: "automatic" });
    }
  });

  test("a reached limit or a too-big email gets a short notice, without asking the model", async () => {
    for (const [limit, words] of [
      ["sender", "numero massimo di controlli"],
      ["total", "troppi messaggi"],
      ["too_big", "troppo grande"],
    ] as const) {
      const answer = await answerEmail(limit === "too_big" ? new Uint8Array() : eml({ html: GMAIL }), limit, neverCalled);
      expect("reply" in answer && answer.reply.text).toContain(words);
      // After a limit, no invitation to forward another one.
      if (limit !== "too_big") expect("reply" in answer && answer.reply.text).not.toContain("inoltralo a");
    }
  });

  test("an empty forward says there was nothing to check", async () => {
    const answer = await answerEmail(eml({ text: "Ciao" }), "ok", neverCalled);
    expect("reply" in answer && answer.reply.text).toContain("Non abbiamo trovato un messaggio da controllare");
  });

  test("a failed check says to try again", async () => {
    const answer = await answerEmail(eml({ html: GMAIL }), "ok", { analyse: async () => ({ ok: false, error: "unavailable" }) });
    expect("reply" in answer && answer.reply.text).toContain("Riprova tra qualche minuto");
  });
});

describe("the reply", () => {
  test("a scam: verdict, reasons with Google's credit, what to do, and the steps for who already acted", () => {
    const { text, html } = emailReply(
      {
        verdict: "scam",
        reasons: ["dangerous_link", "lookalike_link"],
        sender: "poste",
        imitatedName: "Poste Italiane",
        webRiskThreats: ["SOCIAL_ENGINEERING"],
      },
      "it",
    );
    expect(text).toContain("🔴 Molto probabilmente è una truffa");
    expect(text).toContain("- Il link porta a un sito che imita Poste Italiane");
    expect(text).toContain("Advisory provided by Google: https://docs.cloud.google.com/web-risk/docs/advisory");
    expect(text).toContain("Cosa fare\n- Apri tu l'app di Poste Italiane");
    expect(text).toContain("Hai già cliccato, pagato o dato un codice?\n1. ");
    expect(text).toContain("Leggi le avvertenze: https://bufala.app/avvertenze");
    expect(text).toContain("inoltralo a controlla@bufala.app");
    expect(html).toContain('<a href="https://bufala.app/avvertenze"');
    expect(html).toContain("<ol");
  });

  test("no warning signs: no steps written for a scam", () => {
    const { text } = emailReply({ verdict: "no_signs", reasons: [], sender: "other" }, "it");
    expect(text).toContain("⚪ Nessun segnale di truffa trovato");
    expect(text).not.toContain("Cosa fare");
    expect(text).not.toContain("Hai già cliccato");
  });

  test("text from the message can't become HTML", () => {
    const { html } = emailReply(
      { verdict: "suspicious", reasons: [], sender: "other", organisationName: "<b>X</b>", verifyAddress: { organisationId: "x", address: "a@b.it" } },
      "it",
    );
    expect(html).not.toContain("<b>X</b>");
    expect(html).toContain("&lt;b&gt;X&lt;/b&gt;");
  });

  test("in English: the site's English sentences and the English disclaimer page", () => {
    const { text, html } = emailReply({ verdict: "scam", reasons: [], sender: "bank" }, "en");
    expect(text).toContain(en.email.intro);
    expect(text).toContain(`🔴 ${en.result.verdict.scam.title}`);
    expect(text).toContain(en.result.safeStepTitle);
    expect(text).toContain("https://bufala.app/en/disclaimer");
    expect(text).not.toContain(it.result.safeStepTitle);
    expect(html).toContain('<html lang="en">');
  });
});

// The same forwards as above, from a mail program set to English.
const GMAIL_EN = GMAIL.replace("Da: <strong", "From: <strong");
const OUTLOOK_EN = OUTLOOK.replace("<b>Da:</b>", "<b>From:</b>")
  .replace("<b>Inviato:</b>", "<b>Sent:</b>")
  .replace("<b>A:</b>", "<b>To:</b>")
  .replace("<b>Oggetto:</b>", "<b>Subject:</b>");
const APPLE_EN = APPLE.replace("Inizio messaggio inoltrato:", "Begin forwarded message:").replace("Da:", "From:").replace("Oggetto:", "Subject:");
const QUOTED_EN = `What's this?\n\nOn Mon, 22 Dec 2026 at 10:00, Poste Italiane <no-reply@poste-verifica.top> wrote:\n> Gentile cliente, il suo conto è sospeso.\n> Accedi su https://poste-verifica.top/login entro 24 ore.`;

describe("the reply's language", () => {
  const found = { analyse: async (): Promise<CheckOutcome> => ({ ok: true, result: { verdict: "scam", reasons: [], sender: "other" } }) };
  const neverCalled = { analyse: async (): Promise<CheckOutcome> => { throw new Error("the model must not be asked"); } };

  test.each([
    ["Gmail in Italian, whose marker line is in English", { html: GMAIL }, "it"],
    ["the Gmail app in Italian", { html: GMAIL_APP }, "it"],
    ["Outlook in Italian", { html: OUTLOOK }, "it"],
    ["Hotmail in Italian", { html: HOTMAIL }, "it"],
    ["Apple Mail in Italian", { html: APPLE_IPHONE }, "it"],
    ["Gmail in English", { html: GMAIL_EN }, "en"],
    ["Outlook in English", { html: OUTLOOK_EN }, "en"],
    ["Apple Mail in English", { text: APPLE_EN }, "en"],
    ["a quoted reply in English", { text: QUOTED_EN }, "en"],
    ["an original forwarded as an attachment", { text: "Have a look at this", attachment: ATTACHED }, "it"],
    ["no forward line at all", { text: "Your account is suspended, log in at https://poste-verifica.top/login" }, "it"],
  ] as const)("%s: the mail program's own labels decide", async (_, body, language) => {
    const answer = await answerEmail(eml(body), "ok", found);
    expect("reply" in answer && answer.reply.text).toContain((language === "en" ? en : it).email.intro);
  });

  test("an English forward gets its notices in English too, except one too big to read", async () => {
    for (const [limit, notice] of [["sender", en.email.senderLimit], ["total", en.email.totalLimit], ["too_big", it.email.tooBig]] as const) {
      const answer = await answerEmail(eml({ html: GMAIL_EN }), limit, neverCalled);
      expect("reply" in answer && answer.reply.text).toContain(notice);
    }
  });
});

describe("screenshots sent by email", () => {
  const SMS = "Banca Esempio: il suo conto è bloccato. Giulia, accedi su https://banca-esempio.xyz/sblocca";
  const PNG = "image/png";

  // A stand-in for the image reader: it notes each image's size and "reads"
  // the SMS from it, or nothing when `unreadable`.
  function reader(unreadable = false) {
    const sizes: number[] = [];
    const read = async (image: Blob) => {
      sizes.push(image.size);
      return unreadable ? ({ ok: false, error: "unreadable_image" } as const) : ({ ok: true, text: SMS } as const);
    };
    return { sizes, read };
  }

  async function checked(body: Parameters<typeof eml>[0], read = reader().read) {
    let seen = "";
    const answer = await answerEmail(eml(body), "ok", {
      read,
      analyse: async (text) => {
        seen = text;
        return { ok: true, result: { verdict: "scam", reasons: [], sender: "bank" } };
      },
    });
    return { seen, reply: "reply" in answer ? answer.reply.text : "" };
  }

  test("a checked email gives its colour for the daily count, a notice gives none", async () => {
    const checkedAnswer = await answerEmail(eml({ html: GMAIL }), "ok", {
      analyse: async () => ({ ok: true, result: { verdict: "suspicious", reasons: [], sender: "other" } }),
    });
    expect("reply" in checkedAnswer && checkedAnswer.verdict).toBe("suspicious");
    const notice = await answerEmail(eml({ html: GMAIL }), "sender");
    expect("reply" in notice && notice.verdict).toBeUndefined();
  });

  test("a screenshot alone is read and checked like one uploaded on the site", async () => {
    const { seen, reply } = await checked({ text: "", subject: "IMG_2041.PNG", images: [{ type: PNG, size: 900 }] });
    expect(seen).toContain("banca-esempio.xyz");
    expect(reply).toContain(it.result.verdict.scam.title);
  });

  test("the person's own words go with it, and their name is replaced in what the image says", async () => {
    const { seen } = await checked({ text: "È vero? Me l'hanno mandato stamattina", images: [{ type: PNG, size: 900 }] });
    expect(seen).toContain("È vero?");
    expect(seen).toContain("banca-esempio.xyz");
    expect(seen).not.toContain("Giulia");
  });

  test("at most the three largest images are read, in the order they were attached", async () => {
    const { sizes, read } = reader();
    await checked({ text: "", images: [300, 5000, 4000, 100, 6000].map((size) => ({ type: PNG, size })) }, read);
    expect(sizes).toEqual([5000, 4000, 6000]);
  });

  test("a forwarded email's own images (logos, banners) aren't read", async () => {
    const { sizes, read } = reader();
    const { seen } = await checked({ html: GMAIL, images: [{ type: PNG, size: 900 }] }, read);
    expect(sizes).toEqual([]);
    expect(seen).toContain("Gentile cliente, il suo conto è sospeso.");
  });

  test("an image with no readable text, and nothing else, gets its own notice", async () => {
    const { reply } = await checked({ text: "", images: [{ type: PNG, size: 900 }] }, reader(true).read);
    expect(reply).toContain(it.email.unreadableImage);
  });

  test("files that aren't images are left alone", async () => {
    const { sizes, read } = reader();
    const { reply } = await checked({ text: "", images: [{ type: "application/pdf", size: 900 }] }, read);
    expect(sizes).toEqual([]);
    expect(reply).toContain(it.email.nothingFound);
  });
});

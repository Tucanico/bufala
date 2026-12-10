import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import type { EvalCase } from "./cases.ts";
import { emailToCase, type EmailOptions } from "./email-case.ts";

// `npm run eval:import`: every .eml file in evals/real/ (gitignored) becomes a
// test case in evals/real/cases.json, for `npm run eval:real`. Your details are
// replaced, in the texts and the case names: evals/real/private.json can list
// your own addresses and anything else to hide, as
// { "me": ["you@example.it"], "replace": ["+39 333 1234567"] }.
// Without "me", every recipient of an email is taken for you.
// Running it again keeps the verdict, signs and sender already edited in
// cases.json.

const DIR = new URL("./real/", import.meta.url);
const OUT = new URL("cases.json", DIR);
const PRIVATE = new URL("private.json", DIR);

function readJson<T>(file: URL, fallback: T): T {
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : fallback;
}

mkdirSync(DIR, { recursive: true });
const files = readdirSync(DIR).filter((name) => name.toLowerCase().endsWith(".eml")).sort();
if (files.length === 0) {
  console.log("No .eml files in evals/real/. Save the emails there (Gmail: ⋮ > Download message; Outlook: … > Save as) and run this again.");
  process.exit(0);
}

const options = readJson<EmailOptions>(PRIVATE, {});
const edited = new Map(readJson<EvalCase[]>(OUT, []).map((c) => [c.id, c]));
const cases: EvalCase[] = [];
const taken = new Set<string>();

for (const file of files) {
  // Encoded: subjects hold "%" ("-60% sul tuo...") and "#", which a URL reads as escapes and anchors.
  const { case: fresh, notes } = await emailToCase(readFileSync(new URL(encodeURIComponent(file), DIR)), file, options);
  let id = fresh.id;
  for (let n = 2; taken.has(id); n++) id = `${fresh.id}-${n}`;
  taken.add(id);

  const before = edited.get(id);
  cases.push(before ? { ...fresh, id, verdict: before.verdict, signs: before.signs, sender: before.sender } : { ...fresh, id });

  const [from, subject] = fresh.text.split("\n");
  console.log(`${id}\n  ${from}\n  ${subject}\n  ${fresh.text.length} characters${notes.map((note) => `\n  ${note}`).join("")}`);
}

writeFileSync(OUT, `${JSON.stringify(cases, null, 2)}\n`);
console.log(`\n${cases.length} case(s) in evals/real/cases.json. Read them before \`npm run eval:real\`, which is paid.`);

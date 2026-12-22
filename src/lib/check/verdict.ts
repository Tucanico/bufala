import {
  SIGN_ORDER,
  VERDICTS,
  type ModelOutput,
  type RequestedAction,
  type Sign,
  type Verdict,
  type WarningSign,
} from "./schema";

// Any one of these is enough for "very likely a scam": legitimate senders do
// not ask for them by message, a code that names no company or service is no
// one's genuine code, and a site posing as a known brand, a link
// hiding its address, a short link its shortener switched off or a
// premium-rate number is a fact our code checked.
const HIGH_RISK_SIGNS = new Set<Sign>([
  "dangerous_link",
  "lookalike_link",
  "disguised_link",
  "disabled_link",
  "mixed_alphabets",
  "asks_for_code",
  "code_from_unknown_service",
  "asks_for_payment",
  "asks_for_personal_data",
  "install_app",
  "new_number_family",
  "premium_number",
]);

// The model reports what the message asks for separately from the warning
// signs. Folding the risky requests back in means a sign the model forgot to
// list still counts.
const SIGN_FOR_ACTION: Partial<Record<RequestedAction, WarningSign>> = {
  pay: "asks_for_payment",
  give_code: "asks_for_code",
  give_personal_data: "asks_for_personal_data",
  install_app: "install_app",
};

export function inSignOrder(signs: Iterable<Sign>): Sign[] {
  const set = new Set(signs);
  return SIGN_ORDER.filter((sign) => set.has(sign));
}

export function collectSigns(output: ModelOutput): Sign[] {
  const signs = new Set<Sign>(output.warning_signs);
  for (const action of output.requested_actions) {
    const sign = SIGN_FOR_ACTION[action];
    if (sign) signs.add(sign);
  }
  if (output.pressure === "high") signs.add("urgency");
  return inSignOrder(signs);
}

// The model's own verdict can raise the answer, but only up to this. In testing
// it called a genuine bank code SMS a scam (2026-11-07), and a red that people
// learn to distrust protects nobody, so only our rules give "scam".
const MODEL_VERDICT_CAP: Verdict = "suspicious";

// The code decides from the signs. A message that talks the model into
// "no_signs" still gets the verdict its signs call for.
//
// `paymentMayBeGenuine` (see facts.ts): some organisations really do ask for
// payment by message, such as DHL for customs duties. When the message is about
// one of them and only links to its own site, a payment request alone can't
// make it a scam: at most 🟠, and the answer says to check on the site. Any
// other high-risk sign still gives 🔴.
export function decideVerdict(
  signs: Sign[],
  modelVerdict: Verdict,
  paymentMayBeGenuine = false,
  asksNothing = false,
): Verdict {
  // A genuine code message often says how long the code stays valid, which
  // the model can read as urgency (an Iliad code, "Valido 10 minuti", came
  // back 🔴 on 2026-12-22). Telling the model so shifted its answers on real
  // emails, so the exception lives here: a code plus urgency, in a message
  // that asks for nothing, stays 🟠.
  const codeWithDeadline =
    asksNothing && signs.length === 2 && signs.includes("shows_code") && signs.includes("urgency");
  const highRisk = signs.filter(
    (sign) => HIGH_RISK_SIGNS.has(sign) && !(paymentMayBeGenuine && sign === "asks_for_payment"),
  );
  let byRules: Verdict = "no_signs";
  if (highRisk.length > 0) {
    byRules = "scam";
  } else if (paymentMayBeGenuine && signs.length > 0) {
    byRules = "suspicious";
  } else if (signs.length >= 2 && !codeWithDeadline) {
    byRules = "scam";
  } else if (signs.length > 0) {
    byRules = "suspicious";
  }
  const fromModel = Math.min(
    VERDICTS.indexOf(modelVerdict),
    VERDICTS.indexOf(MODEL_VERDICT_CAP),
  );
  return VERDICTS[Math.max(VERDICTS.indexOf(byRules), fromModel)];
}

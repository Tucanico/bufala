import { describe, expect, test } from "vitest";
import type { ModelOutput } from "../src/lib/check/schema";
import { collectSigns, decideVerdict } from "../src/lib/check/verdict";

const base: ModelOutput = {
  claimed_sender: "bank",
  requested_actions: [],
  pressure: "low",
  warning_signs: [],
  verdict: "no_signs",
};

describe("collectSigns", () => {
  test("adds the sign for a risky request the model did not list", () => {
    expect(collectSigns({ ...base, requested_actions: ["give_code", "reply"] })).toEqual([
      "asks_for_code",
    ]);
  });

  test("high pressure counts as urgency", () => {
    expect(collectSigns({ ...base, pressure: "high" })).toEqual(["urgency"]);
  });

  test("returns signs in fixed priority order, without duplicates", () => {
    expect(
      collectSigns({
        ...base,
        requested_actions: ["pay"],
        warning_signs: ["link_to_act", "asks_for_payment", "threat"],
      }),
    ).toEqual(["asks_for_payment", "threat", "link_to_act"]);
  });

  test("a prize explains the scam better than being rushed", () => {
    expect(
      collectSigns({ ...base, warning_signs: ["urgency", "link_to_act", "prize_or_refund"] }),
    ).toEqual(["prize_or_refund", "urgency", "link_to_act"]);
  });
});

describe("decideVerdict", () => {
  test("no signs means no warning signs found", () => {
    expect(decideVerdict([], "no_signs")).toBe("no_signs");
  });

  test("one ordinary sign is suspicious", () => {
    expect(decideVerdict(["link_to_act"], "no_signs")).toBe("suspicious");
  });

  test("two ordinary signs are a scam", () => {
    expect(decideVerdict(["urgency", "link_to_act"], "no_signs")).toBe("scam");
  });

  test("a payment that may be genuine is at most suspicious", () => {
    expect(decideVerdict(["asks_for_payment", "urgency", "link_to_act"], "scam", true)).toBe("suspicious");
    expect(decideVerdict(["asks_for_payment"], "no_signs", true)).toBe("suspicious");
  });

  test("any other high-risk sign still makes it a scam", () => {
    expect(decideVerdict(["asks_for_payment", "asks_for_code"], "no_signs", true)).toBe("scam");
  });

  test("a code shown on its own is suspicious, not a scam", () => {
    expect(decideVerdict(["shows_code"], "no_signs")).toBe("suspicious");
  });

  test("a code with a deadline stays suspicious when the message asks for nothing", () => {
    expect(decideVerdict(["urgency", "shows_code"], "suspicious", false, true)).toBe("suspicious");
    // Asking for something, or a third sign, still makes it a scam.
    expect(decideVerdict(["urgency", "shows_code"], "suspicious", false, false)).toBe("scam");
    expect(decideVerdict(["threat", "urgency", "shows_code"], "suspicious", false, true)).toBe("scam");
    // Only a code and urgency: two other signs still make a scam.
    expect(decideVerdict(["urgency", "link_to_act"], "suspicious", false, true)).toBe("scam");
  });

  test("a code that names no company or service is a scam on its own", () => {
    expect(decideVerdict(["code_from_unknown_service"], "no_signs")).toBe("scam");
  });

  test("one high-risk sign is enough for a scam", () => {
    expect(decideVerdict(["asks_for_code"], "no_signs")).toBe("scam");
  });

  test("the model can make the verdict stricter, but only up to suspicious", () => {
    expect(decideVerdict([], "suspicious")).toBe("suspicious");
    expect(decideVerdict([], "scam")).toBe("suspicious");
  });

  test("only the rules can make it a scam", () => {
    expect(decideVerdict(["link_to_act"], "scam")).toBe("suspicious");
    expect(decideVerdict(["link_to_act", "urgency"], "no_signs")).toBe("scam");
  });

  test("the model cannot make the verdict milder", () => {
    expect(decideVerdict(["asks_for_payment"], "no_signs")).toBe("scam");
  });
});

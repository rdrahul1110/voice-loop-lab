import { describe, expect, it } from "vitest";

import { isRepeat, isUnclear, similarity } from "@/lib/repair";

describe("isUnclear", () => {
  it("flags the mishears that started the clarification loop", () => {
    expect(isUnclear("with.")).toBe(true);
    expect(isUnclear("I'm")).toBe(true);
    expect(isUnclear("")).toBe(true);
    expect(isUnclear("  ")).toBe(true);
  });

  it("accepts a short but real answer", () => {
    expect(isUnclear("a detailed list")).toBe(false);
    expect(isUnclear("number one")).toBe(false);
    expect(isUnclear("yes please")).toBe(false);
  });
});

describe("similarity", () => {
  it("scores a rephrased question high", () => {
    const a =
      "Could you clarify: do you want the total payout amount or the breakdown of each item?";
    const b = "Please specify: you need the total amount or a detailed line-by-line breakdown?";
    expect(similarity(a, b)).toBeGreaterThan(0.35);
  });

  it("scores an unrelated question low", () => {
    const a = "May I have your claim number to look up the status?";
    const b = "Here is the detailed claim list for policy one.";
    expect(similarity(a, b)).toBeLessThan(0.35);
  });

  it("is zero when either side has no words", () => {
    expect(similarity("", "anything")).toBe(0);
  });
});

describe("isRepeat", () => {
  it("is false on the first reply of a call", () => {
    expect(isRepeat(undefined, "May I have your claim number?")).toBe(false);
  });

  it("catches the agent asking the same thing again", () => {
    const first =
      "Which figure would you like? The total payout amount or a breakdown of the individual line items?";
    const again =
      "Could you clarify: do you want the total payout amount or the breakdown of each item?";
    expect(isRepeat(first, again)).toBe(true);
  });

  it("lets a genuinely new question through", () => {
    const first = "May I have your claim number to look up the status?";
    const next = "Is the vehicle still drivable?";
    expect(isRepeat(first, next)).toBe(false);
  });
});

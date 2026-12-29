import { describe, it, expect } from "vitest";

import { suggestAccountName } from "./suggest-name";

describe("suggestAccountName", () => {
  it.each([
    ["CHECKING", "Nubank Conta"],
    ["SAVINGS", "Nubank Poupança"],
    ["CREDIT_CARD", "Nubank Cartão"],
    ["INVESTMENT", "Nubank Investimentos"],
  ] as const)("names a %s account after the bank", (kind, expected) => {
    expect(suggestAccountName(kind, "Nubank")).toBe(expected);
  });

  it("suggests Carteira for cash, with or without a bank", () => {
    expect(suggestAccountName("CASH", undefined)).toBe("Carteira");
    expect(suggestAccountName("CASH", "Nubank")).toBe("Carteira");
  });

  it("suggests nothing without a type, or without a bank for non-cash types", () => {
    expect(suggestAccountName(undefined, "Nubank")).toBe("");
    expect(suggestAccountName("CHECKING", undefined)).toBe("");
  });

  it("keeps the name within the 50-character limit", () => {
    expect(suggestAccountName("INVESTMENT", "B".repeat(60)).length).toBeLessThanOrEqual(50);
  });
});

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

describe("suggestAccountName with names already in use", () => {
  it("adds a number when the name is taken, ignoring case and spaces", () => {
    expect(suggestAccountName("CHECKING", "Nubank", [" nubank conta "])).toBe(
      "Nubank Conta 2",
    );
    expect(
      suggestAccountName("CHECKING", "Nubank", ["Nubank Conta", "Nubank Conta 2"]),
    ).toBe("Nubank Conta 3");
  });

  it("numbers a second wallet too", () => {
    expect(suggestAccountName("CASH", undefined, ["Carteira"])).toBe("Carteira 2");
  });

  it("keeps a numbered name within 50 characters", () => {
    const base = "B".repeat(60);
    const first = suggestAccountName("INVESTMENT", base);
    const second = suggestAccountName("INVESTMENT", base, [first]);
    expect(second.length).toBeLessThanOrEqual(50);
    expect(second.endsWith(" 2")).toBe(true);
  });
});

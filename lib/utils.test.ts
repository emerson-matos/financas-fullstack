import { describe, expect, it } from "vitest";

import { formatBRL, formatCurrency, formatPercent } from "./utils";

// Intl separates the symbol from the amount with a no-break space (U+00A0).
const nbsp = " ";

describe("formatBRL", () => {
  it("formats reais with pt-BR separators and the R$ symbol", () => {
    expect(formatBRL(1359.88)).toBe(`R$${nbsp}1.359,88`);
    expect(formatBRL(1200)).toBe(`R$${nbsp}1.200,00`);
  });

  it("formats negative amounts", () => {
    expect(formatBRL(-45.5)).toBe(`-R$${nbsp}45,50`);
  });

  it("never renders a negative zero", () => {
    expect(formatBRL(-0)).toBe(`R$${nbsp}0,00`);
    expect(formatBRL(-(0))).toBe(`R$${nbsp}0,00`);
    expect(formatBRL(-0.001)).toBe(`R$${nbsp}0,00`);
    expect(formatBRL(-0.005)).toBe(`-R$${nbsp}0,01`);
  });

  it("never renders a bare dollar sign", () => {
    expect(formatBRL(10)).not.toMatch(/^\$/);
  });
});

describe("formatCurrency", () => {
  it("defaults to BRL", () => {
    expect(formatCurrency(1234.56)).toBe(formatBRL(1234.56));
  });

  it("falls back to BRL when the currency is empty", () => {
    expect(formatCurrency(1, "")).toBe(`R$${nbsp}1,00`);
  });

  it("keeps the pt-BR number format for other currencies", () => {
    expect(formatCurrency(1234.56, "USD")).toBe(`US$${nbsp}1.234,56`);
  });

  it("never renders a negative zero in other currencies", () => {
    expect(formatCurrency(-0, "USD")).toBe(`US$${nbsp}0,00`);
  });
});

describe("formatPercent", () => {
  it("uses a pt-BR decimal comma with one fraction digit", () => {
    expect(formatPercent(0)).toBe("0,0%");
    expect(formatPercent(42.15)).toBe("42,2%");
    expect(formatPercent(100)).toBe("100,0%");
  });

  it("groups thousands the pt-BR way", () => {
    expect(formatPercent(1234.5)).toBe("1.234,5%");
  });

  it("never renders a negative zero", () => {
    expect(formatPercent(-0)).toBe("0,0%");
    expect(formatPercent(-0.01)).toBe("0,0%");
    expect(formatPercent(-12.5)).toBe("-12,5%");
  });
});

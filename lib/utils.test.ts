import { describe, expect, it } from "vitest";

import { formatBRL, formatCurrency } from "./utils";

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
});

import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: Array<ClassValue>) {
  return twMerge(clsx(inputs));
}

const currencyFormatters = new Map<string, Intl.NumberFormat>();

/**
 * Shared money formatter for the whole UI (pt-BR, e.g. "R$ 1.359,88").
 * Use this instead of ad-hoc `toFixed(2)`, `"$" + ...` or per-component
 * `Intl.NumberFormat` instances so every screen renders amounts the same way.
 */
export const formatCurrency = (value: number, currency: string = "BRL") => {
  const code = currency || "BRL";
  let formatter = currencyFormatters.get(code);
  if (!formatter) {
    formatter = new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: code,
      minimumFractionDigits: 2,
    });
    currencyFormatters.set(code, formatter);
  }
  return formatter.format(withoutNegativeZero(value, formatter));
};

/** Formats an amount in Brazilian reais: `formatBRL(1200)` → "R$ 1.200,00". */
export const formatBRL = (value: number) => formatCurrency(value, "BRL");

const percentFormatter = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/**
 * Formats a percentage given on a 0–100 scale in pt-BR:
 * `formatPercent(42.15)` → "42,2%" (never "42.2%" from `toFixed`).
 */
export const formatPercent = (value: number) =>
  percentFormatter.format(withoutNegativeZero(value / 100, percentFormatter));

/**
 * Rounds to the digits the formatter shows and turns -0 into 0, so amounts
 * like `-(0)` or -0.001 render as "R$ 0,00" instead of "-R$ 0,00".
 * (`signDisplay: "negative"` does this natively but throws in older Safari.)
 */
function withoutNegativeZero(value: number, formatter: Intl.NumberFormat) {
  if (!Number.isFinite(value)) return value;
  const { maximumFractionDigits = 2, style } = formatter.resolvedOptions();
  const digits = maximumFractionDigits + (style === "percent" ? 2 : 0);
  // Intl rounds half away from zero, so round the magnitude the same way.
  return Math.round(Math.abs(value) * 10 ** digits) === 0 ? 0 : value;
}

// This check can be removed, it is just for tutorial purposes
export const hasEnvVars =
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

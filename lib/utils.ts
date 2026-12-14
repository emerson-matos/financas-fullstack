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
  return formatter.format(value);
};

/** Formats an amount in Brazilian reais: `formatBRL(1200)` → "R$ 1.200,00". */
export const formatBRL = (value: number) => formatCurrency(value, "BRL");

// This check can be removed, it is just for tutorial purposes
export const hasEnvVars =
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

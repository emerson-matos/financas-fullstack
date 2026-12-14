import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildExportUrl, DataExport } from "./data-export";
// Mock the toast hook
vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({
    toast: vi.fn(),
  }),
}));
describe("DataExport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  it("renders without crashing", () => {
    expect(() => render(<DataExport />)).not.toThrow();
  });
  it("renders the form with required elements", () => {
    const { container } = render(<DataExport />);
    // Check for the card title using direct selector
    expect(
      container.querySelector('[data-slot="card-title"]'),
    ).toHaveTextContent("Exportar Dados");
    expect(screen.getByText("O que Exportar")).toBeTruthy();
    expect(screen.getByText("Formato de Exportação")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Exportar Dados/i }),
    ).toBeTruthy();
  });
  it("shows date range fields when transactions is selected", () => {
    render(<DataExport />);
    // Date range should be visible by default (transactions selected)
    expect(screen.getByText("Data Inicial (Opcional)")).toBeTruthy();
    expect(screen.getByText("Data Final (Opcional)")).toBeTruthy();
  });
  it("shows default selected values", () => {
    render(<DataExport />);
    // Check that default values are selected
    expect(screen.getByDisplayValue("Transações")).toBeTruthy();
    expect(screen.getByDisplayValue("CSV (Excel)")).toBeTruthy();
  });
});

describe("buildExportUrl", () => {
  it("sends the picked local calendar days, not UTC instants", () => {
    // The calendar picker yields local midnight; toISOString() would send
    // "2026-12-01T03:00:00.000Z" in São Paulo and "2026-11-30T15:00:00.000Z"
    // in Tokyo.
    expect(
      buildExportUrl({
        exportType: "transactions",
        format: "csv",
        startDate: new Date(2026, 11, 1),
        endDate: new Date(2026, 11, 31),
      }),
    ).toBe(
      "/exports?type=transactions&format=csv&startDate=2026-12-01&endDate=2026-12-31",
    );
  });

  it("keeps the day for a late-evening date", () => {
    expect(
      buildExportUrl({
        exportType: "transactions",
        format: "json",
        endDate: new Date(2026, 10, 30, 22, 30),
      }),
    ).toBe("/exports?type=transactions&format=json&endDate=2026-11-30");
  });

  it("omits dates that were not picked", () => {
    expect(buildExportUrl({ exportType: "accounts", format: "csv" })).toBe(
      "/exports?type=accounts&format=csv",
    );
  });
});

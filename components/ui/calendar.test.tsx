import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Calendar } from "./calendar";

describe("Calendar", () => {
  it("renders in Brazilian Portuguese by default", () => {
    render(<Calendar mode="single" defaultMonth={new Date(2026, 11, 1)} />);

    expect(screen.getByText("dezembro 2026")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Ir para o próximo mês" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Ir para o mês anterior" }),
    ).toBeInTheDocument();
  });
});

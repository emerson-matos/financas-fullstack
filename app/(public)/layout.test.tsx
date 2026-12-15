import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import PublicLayout from "./layout";

describe("PublicLayout", () => {
  it("renders the page and a footer with the privacy policy link", () => {
    render(
      <PublicLayout>
        <p>Conteúdo</p>
      </PublicLayout>,
    );

    expect(screen.getByText("Conteúdo")).toBeInTheDocument();
    const footer = screen.getByRole("contentinfo");
    expect(
      within(footer).getByRole("link", { name: "Política de Privacidade" }),
    ).toHaveAttribute("href", "/privacy");
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TimelineItem } from "./timeline-item";
import type { TimelineEntry } from "@/lib/types";

const transaction: TimelineEntry = {
  id: "tx-1",
  user_id: "user-1",
  account_id: "acc-1",
  entry_type: "TRANSACTION",
  highlight_type: "DEBIT",
  data: { name: "Mercado" },
  amount: -12.34,
  currency: "BRL",
  description: "Compras da semana",
  event_time: "2026-01-10T12:00:00Z",
};

describe("TimelineItem", () => {
  it("is a link named after the transaction when it has an href", () => {
    render(
      <TimelineItem item={transaction} href="/dashboard/transactions/tx-1" />,
    );

    expect(screen.getByRole("link", { name: "Mercado" })).toHaveAttribute(
      "href",
      "/dashboard/transactions/tx-1",
    );
  });

  it("is reachable with Tab", async () => {
    const user = userEvent.setup();
    render(
      <TimelineItem item={transaction} href="/dashboard/transactions/tx-1" />,
    );

    await user.tab();

    expect(screen.getByRole("link", { name: "Mercado" })).toHaveFocus();
  });

  it("has no interactive element inside the link", () => {
    render(
      <TimelineItem item={transaction} href="/dashboard/transactions/tx-1" />,
    );

    const link = screen.getByRole("link");
    expect(link.querySelector("a, button, input, select, textarea")).toBeNull();
  });

  it("is not a link without an href", () => {
    render(<TimelineItem item={transaction} />);

    expect(screen.getByText("Mercado")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});

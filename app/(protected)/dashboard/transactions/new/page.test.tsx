import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import TransactionNewPage from "./page";

const transactionNew = vi.hoisted(() => vi.fn());
vi.mock("@/components/pages/dashboard/transactions/transaction-new", () => ({
  TransactionNew: (props: unknown) => {
    transactionNew(props);
    return null;
  },
}));

async function renderPage(params: Record<string, string | string[]>) {
  render(await TransactionNewPage({ searchParams: Promise.resolve(params) }));
  return transactionNew.mock.lastCall?.[0];
}

describe("TransactionNewPage", () => {
  beforeEach(() => transactionNew.mockClear());

  it("passes the account and return path from the URL to the form", async () => {
    expect(
      await renderPage({
        accountId: "acc-1",
        returnTo: "/dashboard/accounts/acc-1",
      }),
    ).toEqual({ accountId: "acc-1", returnTo: "/dashboard/accounts/acc-1" });
  });

  it("drops a returnTo that would leave the dashboard", async () => {
    expect(
      await renderPage({ returnTo: "https://evil.example/dashboard" }),
    ).toEqual({ accountId: undefined, returnTo: undefined });
  });

  it("ignores repeated parameters", async () => {
    expect(
      await renderPage({ accountId: ["a", "b"], returnTo: ["/dashboard"] }),
    ).toEqual({ accountId: undefined, returnTo: undefined });
  });
});

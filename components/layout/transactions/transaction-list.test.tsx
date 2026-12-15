import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TransactionList } from "@/components/layout/transactions/transaction-list";
import type { TimelineEntry } from "@/lib/types";

// Mock the TimelineList component
vi.mock("@/components/layout/timeline/timeline-list", () => ({
  TimelineList: vi.fn((props) => {
    lastProps = props;
    return <div data-testid="mock-timeline-list" />;
  }),
}));

interface MockTimelineProps {
  accountId?: string;
  limit?: number;
  getItemHref?: (entry: TimelineEntry) => string | undefined;
}

let lastProps: MockTimelineProps | undefined;
describe("TransactionList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    lastProps = undefined;
  });
  it("renders with default props", () => {
    render(<TransactionList />);
    expect(screen.getByTestId("mock-timeline-list")).toBeTruthy();
    expect(lastProps).toBeDefined();
    expect(lastProps?.limit).toBeUndefined();
    expect(lastProps?.accountId).toBeUndefined();
  });
  it("renders with account filter", () => {
    render(<TransactionList accountId="123" />);
    expect(screen.getByTestId("mock-timeline-list")).toBeTruthy();
    expect(lastProps).toBeDefined();
    expect(lastProps?.accountId).toBe("123");
  });
  it("links transactions to their page and leaves activities unlinked", () => {
    const tx = { id: "tx-1", entry_type: "TRANSACTION" } as TimelineEntry;
    const activity = { id: "a-1", entry_type: "ACTIVITY" } as TimelineEntry;

    render(<TransactionList />);
    expect(lastProps?.getItemHref?.(tx)).toBe("/dashboard/transactions/tx-1");
    expect(lastProps?.getItemHref?.(activity)).toBeUndefined();

    render(<TransactionList accountId="123" />);
    expect(lastProps?.getItemHref?.(tx)).toBe(
      "/dashboard/accounts/123/transactions/tx-1",
    );
  });
});

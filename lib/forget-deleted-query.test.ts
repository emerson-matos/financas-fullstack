import { describe, expect, it, vi } from "vitest";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { exceptQueryKey, forgetDeletedQuery } from "@/lib/forget-deleted-query";

describe("forgetDeletedQuery", () => {
  it("removes an unobserved query right away", () => {
    const client = new QueryClient();
    client.setQueryData(["things", "1"], { id: "1" });

    forgetDeletedQuery(client, ["things", "1"]);

    expect(client.getQueryData(["things", "1"])).toBeUndefined();
  });

  it("keeps an observed query (no refetch) until its last observer leaves", async () => {
    const client = new QueryClient();
    const queryFn = vi.fn().mockResolvedValue({ id: "1" });
    const observer = new QueryObserver(client, {
      queryKey: ["things", "1"],
      queryFn,
    });
    const unsubscribe = observer.subscribe(() => {});
    await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(1));
    await vi.waitFor(() =>
      expect(client.getQueryData(["things", "1"])).toEqual({ id: "1" }),
    );

    forgetDeletedQuery(client, ["things", "1"]);
    expect(client.getQueryData(["things", "1"])).toEqual({ id: "1" });

    unsubscribe();
    expect(client.getQueryData(["things", "1"])).toBeUndefined();
    expect(queryFn).toHaveBeenCalledTimes(1);
  });

  it("does nothing for a key that is not cached", () => {
    const client = new QueryClient();
    expect(() => forgetDeletedQuery(client, ["things", "x"])).not.toThrow();
  });
});

describe("exceptQueryKey", () => {
  it("matches every key but the excluded one", () => {
    const predicate = exceptQueryKey(["things", "1"]);
    expect(predicate({ queryKey: ["things", "1"] })).toBe(false);
    expect(predicate({ queryKey: ["things", "all", { page: 0 }] })).toBe(true);
    expect(predicate({ queryKey: ["things", "2"] })).toBe(true);
  });
});

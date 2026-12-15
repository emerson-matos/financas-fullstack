import { describe, expect, it } from "vitest";

import { getSafeReturnTo } from "./safe-return-to";

describe("getSafeReturnTo", () => {
  it.each([
    "/dashboard",
    "/dashboard/accounts/acc-1",
    "/dashboard/transactions?page=2#top",
  ])("accepts the dashboard path %s", (value) => {
    expect(getSafeReturnTo(value)).toBe(value);
  });

  it.each([
    undefined,
    null,
    42,
    ["/dashboard"],
    "",
    "dashboard/accounts",
    "https://evil.example/dashboard",
    "//evil.example/dashboard",
    "/\\evil.example/dashboard",
    "/dashboard\\..\\..\\evil",
    "javascript:alert(1)",
    "/login",
    "/dashboardx",
    "/dashboard/../login",
    "/dashboard/%2e%2e/login",
    "/dashboard/\n//evil.example",
  ])("rejects %j", (value) => {
    expect(getSafeReturnTo(value)).toBeUndefined();
  });
});

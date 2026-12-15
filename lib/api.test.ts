import { afterEach, describe, expect, it, vi } from "vitest";

import { api, parseJsonBody } from "./api";

describe("parseJsonBody", () => {
  it("returns undefined for 204 No Content instead of throwing", async () => {
    await expect(
      parseJsonBody(new Response(null, { status: 204 })),
    ).resolves.toBeUndefined();
  });

  it("returns undefined for an empty 200 body", async () => {
    await expect(
      parseJsonBody(new Response("", { status: 200 })),
    ).resolves.toBeUndefined();
  });

  it("parses JSON bodies", async () => {
    await expect(
      parseJsonBody(new Response(JSON.stringify({ data: { id: "1" } }))),
    ).resolves.toEqual({ data: { id: "1" } });
  });
});

describe("api.delete", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("resolves when the route answers 204", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 204 })),
    );

    await expect(api.delete("/transactions/1")).resolves.toBeUndefined();
  });
});

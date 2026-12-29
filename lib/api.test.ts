import { afterEach, describe, expect, it, vi } from "vitest";

import { api, getUserErrorMessage, HttpError, parseJsonBody } from "./api";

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

describe("failed requests", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("throws an HttpError carrying the route's message and errorKey", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: "Nome em uso",
            errorKey: "duplicate_account",
            statusCode: 409,
          }),
          { status: 409 },
        ),
      ),
    );

    const error = await api.post("/accounts", {}).catch((e) => e);

    expect(error).toBeInstanceOf(HttpError);
    expect(error.message).toBe("HTTP Error: 409");
    expect(error.status).toBe(409);
    expect(error.serverMessage).toBe("Nome em uso");
    expect(error.errorKey).toBe("duplicate_account");
  });

  it("still throws an HttpError when the body is not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("<html>Gateway Timeout</html>", { status: 504 }),
      ),
    );

    const error = await api.get("/accounts").catch((e) => e);

    expect(error).toBeInstanceOf(HttpError);
    expect(error.status).toBe(504);
    expect(error.serverMessage).toBeUndefined();
  });
});

describe("getUserErrorMessage", () => {
  const fallback = "Não foi possível salvar.";

  it.each([400, 409])("shows the route's message on a %i", (status) => {
    expect(
      getUserErrorMessage(new HttpError(status, "Nome em uso"), fallback),
    ).toBe("Nome em uso");
  });

  it.each([
    [401, "Authentication required"],
    [404, "Account not found"],
    [500, "Internal server error"],
  ])("shows the fallback on a %i", (status, message) => {
    expect(getUserErrorMessage(new HttpError(status, message), fallback)).toBe(
      fallback,
    );
  });

  it("shows the fallback when there is no server message", () => {
    expect(getUserErrorMessage(new HttpError(409), fallback)).toBe(fallback);
    expect(getUserErrorMessage(new Error("Failed to fetch"), fallback)).toBe(
      fallback,
    );
  });
});

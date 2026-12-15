import { describe, expect, it } from "vitest";
import { z } from "zod";

import "./zod-locale";

describe("zod pt-BR locale", () => {
  it("replaces zod's English default messages", () => {
    const result = z.email().safeParse("not-an-email");

    expect(result.success).toBe(false);
    const message = result.error?.issues[0]?.message ?? "";
    expect(message).not.toMatch(/invalid email/i);
    expect(message).toMatch(/inválido/i);
  });
});

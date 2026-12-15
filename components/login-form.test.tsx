import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { getAuthErrorMessage } from "@/lib/auth-errors";

import { LoginForm } from "./login-form";

const signInWithOAuth = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { signInWithOAuth } }),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

describe("LoginForm", () => {
  it("announces an OAuth error to screen readers", async () => {
    const authError = { status: 429 };
    signInWithOAuth.mockResolvedValue({ error: authError });
    const user = userEvent.setup();

    render(<LoginForm />);
    await user.click(
      screen.getByRole("button", { name: /Continuar com Google/ }),
    );

    const message = await screen.findByText(getAuthErrorMessage(authError));
    expect(message).toHaveAttribute("role", "alert");
  });
});

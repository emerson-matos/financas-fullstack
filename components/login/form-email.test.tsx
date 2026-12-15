import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { getAuthErrorMessage } from "@/lib/auth-errors";

import { LoginFormEmail } from "./form-email";

const signInWithPassword = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { signInWithPassword } }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/components/back-button", () => ({ BackButton: () => null }));

describe("LoginFormEmail", () => {
  it("announces a wrong-password error to screen readers", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const authError = { code: "invalid_credentials", status: 400 };
    signInWithPassword.mockResolvedValue({ data: {}, error: authError });
    const user = userEvent.setup();

    render(<LoginFormEmail />);
    await user.type(screen.getByLabelText("E-mail"), "eu@exemplo.com");
    await user.type(screen.getByLabelText("Senha"), "errada");
    await user.click(screen.getByRole("button", { name: /Entrar/ }));

    const message = await screen.findByText(getAuthErrorMessage(authError));
    expect(message).toHaveAttribute("role", "alert");
  });
});

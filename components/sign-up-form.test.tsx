import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { getAuthErrorMessage } from "@/lib/auth-errors";

import { SignUpForm } from "./sign-up-form";

const signUp = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { signUp, signInWithOAuth: vi.fn() } }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

describe("SignUpForm", () => {
  it("announces a sign-up error to screen readers", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const authError = { code: "user_already_exists", status: 422 };
    signUp.mockResolvedValue({ data: {}, error: authError });
    const user = userEvent.setup();

    render(<SignUpForm />);
    await user.type(screen.getByLabelText("Nome"), "Ana");
    await user.type(screen.getByLabelText("E-mail"), "ana@exemplo.com");
    await user.type(screen.getByLabelText("Senha"), "segredo123");
    await user.type(screen.getByLabelText(/Confirm/), "segredo123");
    await user.click(screen.getByRole("button", { name: "Criar conta" }));

    const message = await screen.findByText(getAuthErrorMessage(authError));
    expect(message).toHaveAttribute("role", "alert");
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { getAuthErrorMessage } from "@/lib/auth-errors";

import { ForgotPasswordForm } from "./forgot-password-form";

const resetPasswordForEmail = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { resetPasswordForEmail } }),
}));

describe("ForgotPasswordForm", () => {
  it("announces an error to screen readers", async () => {
    const authError = { status: 429 };
    resetPasswordForEmail.mockResolvedValue({ error: authError });
    const user = userEvent.setup();

    render(<ForgotPasswordForm />);
    await user.type(screen.getByLabelText("E-mail"), "eu@exemplo.com");
    await user.click(
      screen.getByRole("button", { name: "Enviar e-mail de redefinição" }),
    );

    const message = await screen.findByText(getAuthErrorMessage(authError));
    expect(message).toHaveAttribute("role", "alert");
  });
});

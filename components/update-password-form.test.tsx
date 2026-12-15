import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { getAuthErrorMessage } from "@/lib/auth-errors";

import { UpdatePasswordForm } from "./update-password-form";

const updateUser = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { updateUser } }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

describe("UpdatePasswordForm", () => {
  it("announces an error to screen readers", async () => {
    const authError = { code: "weak_password", status: 422 };
    updateUser.mockResolvedValue({ error: authError });
    const user = userEvent.setup();

    render(<UpdatePasswordForm />);
    await user.type(screen.getByLabelText("Nova senha"), "123");
    await user.click(screen.getByRole("button", { name: "Salvar nova senha" }));

    const message = await screen.findByText(getAuthErrorMessage(authError));
    expect(message).toHaveAttribute("role", "alert");
  });
});

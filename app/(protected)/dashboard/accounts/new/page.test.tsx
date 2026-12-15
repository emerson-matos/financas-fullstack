import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import CreateAccountPage from "./page";

const router = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  refresh: vi.fn(),
  forward: vi.fn(),
  prefetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));

const mockToast = vi.fn();
vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: mockToast }),
}));

const mockMutateAsync = vi.fn();
const createMutation = { mutateAsync: mockMutateAsync, isPending: false };
vi.mock("@/hooks/use-accounts", () => ({
  useCreateAccount: () => createMutation,
}));

async function fillAndSubmit() {
  fireEvent.change(screen.getByLabelText(/identificação da conta/i), {
    target: { value: "Nubank" },
  });
  fireEvent.click(screen.getByRole("button", { name: /criar conta/i }));
}

describe("CreateAccountPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows a success toast and opens the new account", async () => {
    mockMutateAsync.mockResolvedValue({ id: "acc-9" });
    render(<CreateAccountPage />);

    await fillAndSubmit();

    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith("/dashboard/accounts/acc-9"),
    );
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Conta criada com sucesso" }),
    );
  });

  it("shows an error toast and keeps the typed values when creating fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockMutateAsync.mockRejectedValue(new Error("HTTP Error: 500"));
    render(<CreateAccountPage />);

    await fillAndSubmit();

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Erro ao criar a conta",
          variant: "destructive",
        }),
      ),
    );
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/identificação da conta/i)).toHaveValue(
      "Nubank",
    );
  });
});

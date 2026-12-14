import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LogoutButton } from "./logout-button";

const signOut = vi.fn();
const push = vi.fn();
const refresh = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { signOut } }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}));

describe("LogoutButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("signs out globally and redirects to login", async () => {
    signOut.mockResolvedValueOnce({ error: null });
    render(<LogoutButton>Sair</LogoutButton>);

    await userEvent.click(screen.getByRole("button", { name: "Sair" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/auth/login"));
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(signOut).toHaveBeenCalledWith();
    expect(refresh).toHaveBeenCalled();
  });

  it("falls back to clearing the local session when global sign-out fails", async () => {
    // e.g. the request is blocked by CSP or the network is down
    signOut
      .mockResolvedValueOnce({ error: new Error("Failed to fetch") })
      .mockResolvedValueOnce({ error: null });
    render(<LogoutButton>Sair</LogoutButton>);

    await userEvent.click(screen.getByRole("button", { name: "Sair" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/auth/login"));
    expect(signOut).toHaveBeenNthCalledWith(2, { scope: "local" });
  });
});

import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createClient } from "@/lib/supabase/client";
import { userService } from "@/lib/services/user";

import { LoginButton } from "./login-button";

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

vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/services/user", () => ({
  userService: { getCurrentUser: vi.fn() },
}));

function mockSession(user: { id: string } | null) {
  vi.mocked(createClient).mockReturnValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user } }),
      onAuthStateChange: vi.fn().mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
    },
  } as unknown as ReturnType<typeof createClient>);
}

describe("LoginButton", () => {
  const fetchSpy = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("does not call /api/users/me for logged-out visitors", async () => {
    mockSession(null);

    render(<LoginButton />);

    const link = await screen.findByRole("link", { name: "Entrar" });
    await waitFor(() => expect(link).not.toHaveAttribute("disabled"));
    expect(link).toHaveAttribute("href", "/auth/login?returnTo=/dashboard");
    expect(userService.getCurrentUser).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("sends signed-in users to the dashboard", async () => {
    mockSession({ id: "user-1" });

    render(<LoginButton />);

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith("/dashboard"),
    );
    expect(screen.queryByRole("link", { name: "Entrar" })).toBeNull();
    expect(userService.getCurrentUser).not.toHaveBeenCalled();
  });
});

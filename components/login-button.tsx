"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { useAuthUser } from "@/hooks/use-user";

/**
 * Landing-page login button. It only needs to know whether a Supabase
 * session exists (to send signed-in users to the dashboard), so it reads the
 * client-side session instead of calling `/api/users/me`, which answered 401
 * and logged console errors for every logged-out visitor.
 */
export const LoginButton = () => {
  const { user, loading } = useAuthUser();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) {
      router.replace("/dashboard");
    }
  }, [user, loading, router]);

  if (!loading && user) {
    return null;
  }

  return (
    <Button asChild className="w-full mb-4" disabled={loading}>
      <Link href="/auth/login?returnTo=/dashboard">Entrar</Link>
    </Button>
  );
};

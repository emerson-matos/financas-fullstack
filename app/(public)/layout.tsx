"use client";

import { ReactNode } from "react";

import { Footer } from "@/components/layout/footer";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen w-full flex-col items-center overflow-y-auto bg-background">
      <div className="flex w-full max-w-3xl flex-1 flex-col justify-center">
        {children}
      </div>
      <Footer />
    </div>
  );
}

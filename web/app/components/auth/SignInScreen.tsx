"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import AuthForm, { type AuthMode } from "./AuthForm";
import { useAuth } from "./AuthProvider";

export default function SignInScreen({ initialMode, notice }: { initialMode: AuthMode; notice?: string }) {
  const { hasGuestSession } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);

  return (
    <main className="grid min-h-dvh bg-[#F7F5F0] text-[#1A1A1A] lg:grid-cols-2">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Link href="/" className="-ml-5 self-start rounded-lg">
          <Image src="/brand/thelook-logo-light.png" alt="TheLook home" width={656} height={390} sizes="104px" className="h-auto w-[104px]" />
        </Link>

        <div className="mx-auto my-auto w-full max-w-sm py-10">
          <h1 className="text-3xl font-semibold tracking-tight">{mode === "create" ? "Create your account" : "Welcome back"}</h1>
          <p className="mb-7 mt-2 text-base leading-7 text-[#5F5954]">
            {mode === "create"
              ? "It’s free, and your wardrobe stays private to you."
              : "Sign in to open your wardrobe and fitting room."}
          </p>
          {hasGuestSession && (
            <p className="mb-6 rounded-xl border border-[#D8CEC1] bg-white p-4 text-sm leading-6 text-[#5F5954]">
              This browser has a guest wardrobe from before accounts were required. It won’t move to your account, and
              once you sign in here you can’t get back to it. If you need something from it, email{" "}
              <a href="mailto:support@thelook.app" className="font-semibold text-[#1A1A1A] underline">support@thelook.app</a>{" "}
              first.
            </p>
          )}
          <AuthForm mode={mode} onModeChange={setMode} notice={notice} />
        </div>

        <nav aria-label="Legal" className="flex gap-6 text-sm text-[#5F5954]">
          <Link href="/terms" className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline">Terms</Link>
          <Link href="/privacy" className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline">Privacy</Link>
        </nav>
      </div>

      <div className="relative hidden overflow-hidden bg-[#EC835E] lg:block">
        <Image src="/showcase/layered-vest.jpg" alt="" fill sizes="50vw" className="object-cover object-bottom" />
      </div>
    </main>
  );
}

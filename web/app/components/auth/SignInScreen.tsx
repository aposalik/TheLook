"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { isInAppBrowser } from "@/lib/in-app-browser";
import { useAuth } from "./AuthProvider";

/** Google is the only way in, so signing in and creating an account differ in wording only. */
export default function SignInScreen({ mode, notice }: { mode: "sign-in" | "create"; notice?: string }) {
  const { hasGuestSession, signInWithGoogle } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(notice ?? null);
  const [inAppBrowser] = useState(() => isInAppBrowser(navigator.userAgent));

  // The Back button can restore this page as it was left for Google, with the button still disabled.
  useEffect(() => {
    const enable = () => setBusy(false);
    window.addEventListener("pageshow", enable);
    return () => window.removeEventListener("pageshow", enable);
  }, []);

  async function start() {
    setBusy(true);
    setError(null);
    const result = await signInWithGoogle();
    if (!result.error) return;
    setBusy(false);
    setError("Google sign-in didn’t open. Please try again.");
  }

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
          {inAppBrowser && (
            <p className="mb-6 rounded-xl border border-[#D8CEC1] bg-white p-4 text-sm leading-6 text-[#5F5954]">
              Google doesn’t allow sign-in inside other apps. Open this page in your phone’s browser first: look for
              “Open in browser” in this app’s menu.
            </p>
          )}
          {/* Colours and logo follow Google's sign-in branding rules, which its app review checks. */}
          <button type="button" onClick={start} disabled={busy} className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#747775] bg-white px-4 py-3 text-base font-medium text-[#1F1F1F] transition hover:shadow-md disabled:opacity-50">
            <Image src="/brand/google-g.png" alt="" width={20} height={20} unoptimized />
            {busy ? "Opening Google…" : "Continue with Google"}
          </button>
          {mode === "sign-in" && <p className="mt-4 text-center text-sm text-[#5F5954]">New here? This creates your account too.</p>}
          <div role="status">
            {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          </div>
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

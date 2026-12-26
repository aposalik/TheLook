"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "./AuthProvider";
import SignInScreen from "./SignInScreen";

// Handled here so they never reach the workspace. The callback's auth_error text is not displayed:
// anyone can put words in a URL.
const AUTH_PARAMS = ["auth", "auth_error"];
const LINK_FAILED = "That sign-in link didn’t complete. If you were confirming your email, sign in below.";

export default function AuthGate({ children }: { children: ReactNode }) {
  return <Suspense fallback={<LoadingScreen />}><Gate>{children}</Gate></Suspense>;
}

function LoadingScreen() {
  return (
    <main className="grid min-h-dvh place-items-center bg-[#F7F5F0] px-6">
      <p role="status" className="text-sm text-[#5F5954]">Loading…</p>
    </main>
  );
}

function Gate({ children }: { children: ReactNode }) {
  const { configured, loading, user } = useAuth();
  // Not window.location: on a client navigation it still holds the previous page's URL at this point.
  const params = useSearchParams();
  const [entry] = useState(() => ({
    mode: params.get("auth") === "create" ? "create" as const : "sign-in" as const,
    failed: params.has("auth_error"),
  }));

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!AUTH_PARAMS.some((key) => url.searchParams.has(key))) return;
    AUTH_PARAMS.forEach((key) => url.searchParams.delete(key));
    window.history.replaceState(window.history.state, "", url);
  }, []);

  if (!configured) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#F7F5F0] px-6 text-[#1A1A1A]">
        <section className="max-w-lg rounded-3xl border border-[#E8E3DB] bg-white p-8 shadow-xl shadow-black/5">
          <p className="text-xs font-semibold uppercase tracking-[.22em] text-[#A18462]">Configuration required</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Connect TheLook to Supabase</h1>
          <p className="mt-3 text-sm leading-6 text-[#6F6964]">
            Add the hosted project URL and publishable key to <code>web/.env.local</code>, then restart the app.
          </p>
        </section>
      </main>
    );
  }

  if (loading) return <LoadingScreen />;
  if (user) return children;

  return <SignInScreen initialMode={entry.mode} notice={entry.failed ? LINK_FAILED : undefined} />;
}

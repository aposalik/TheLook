"use client";

import { useEffect, useState } from "react";
import AuthForm, { type AuthMode } from "./AuthForm";
import { useAuth } from "./AuthProvider";

export default function AuthDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, signOut } = useAuth();
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, open]);

  if (!open) return null;

  async function logout() {
    setBusy(true);
    setError(null);
    const result = await signOut();
    setBusy(false);
    if (result.error) setError(result.error);
    else onClose();
  }

  return (
    <div className="touch-targets fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-black/45 px-4 py-8 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="auth-title" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#E8E3DB] bg-[#FFFDF9] shadow-2xl shadow-black/20">
        <button type="button" onClick={onClose} className="absolute right-4 top-4 z-10 grid h-10 w-10 place-items-center rounded-full border border-[#E8E3DB] bg-white text-lg text-[#5F5954] transition hover:text-black" aria-label="Close account dialog">×</button>

        <div className="border-b border-[#E8E3DB] px-7 pb-5 pt-7">
          <h2 id="auth-title" className="pr-10 text-2xl font-semibold tracking-tight">
            {user ? "Your account" : mode === "create" ? "Create your account" : "Welcome back"}
          </h2>
        </div>

        <div className="p-7">
          {user ? (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#E8E3DB] bg-white p-4">
                <p className="text-sm text-[#6F6964]">Signed in as</p>
                <p className="mt-1 break-all font-medium">{user.email ?? "Google account"}</p>
              </div>
              <button type="button" onClick={logout} disabled={busy} className="w-full rounded-xl border border-[#D8CEC1] bg-white px-4 py-3 text-sm font-semibold transition hover:border-[#A18462] disabled:opacity-50">
                {busy ? "Signing out…" : "Sign out"}
              </button>
              {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            </div>
          ) : (
            <AuthForm mode={mode} onModeChange={setMode} onSignedIn={onClose} />
          )}
        </div>
      </section>
    </div>
  );
}

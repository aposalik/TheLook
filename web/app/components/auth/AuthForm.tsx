"use client";

import { useState, type FormEvent } from "react";
import { googleOAuthEnabled } from "@/lib/supabase/config";
import { useAuth } from "./AuthProvider";
import TurnstileWidget from "./TurnstileWidget";

export type AuthMode = "sign-in" | "create";

const MODES: { id: AuthMode; label: string }[] = [
  { id: "sign-in", label: "Sign in" },
  { id: "create", label: "Create account" },
];

const fieldClass = "mt-1.5 w-full rounded-xl border border-[#D8CEC1] bg-white px-3.5 py-3 text-base font-normal text-[#1A1A1A] outline-none transition focus:border-[#A18462] focus:ring-2 focus:ring-[#C4A882]/30 sm:text-sm";

/** Maps raw Supabase Auth errors to messages people can act on. */
function friendlyError(error: string) {
  const raw = error.toLowerCase();
  if (raw.includes("invalid login credentials") || raw.includes("invalid email or password"))
    return "Email or password is incorrect.";
  if (raw.includes("email address") && raw.includes("invalid"))
    return "That email address was rejected. Make sure it is a real address (e.g. you@gmail.com).";
  if (raw.includes("email not confirmed"))
    return "Please confirm your email first. Check your inbox for a verification link.";
  if (raw.includes("user already registered"))
    return "An account with that email already exists. Try signing in instead.";
  if (raw.includes("password should be") || raw.includes("password must be"))
    return "Password must be at least 8 characters.";
  if (raw.includes("rate limit") || raw.includes("too many"))
    return "Too many attempts. Please wait a minute and try again.";
  if (raw.includes("captcha"))
    return "The human check didn't finish. Wait a moment and try again.";
  return error;
}

/** Google and email sign-in, shared by the sign-in screen and the account dialog. */
export default function AuthForm({
  mode,
  onModeChange,
  notice,
  onSignedIn,
}: {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  /** Shown as an error until the first attempt. */
  notice?: string;
  onSignedIn?: () => void;
}) {
  const { signInWithEmail, signUpWithEmail, signInWithGoogle } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(notice ? { text: notice, ok: false } : null);

  async function submitEmail(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const submit = mode === "create" ? signUpWithEmail : signInWithEmail;
    const result = await submit({ email, password, captchaToken: captchaToken ?? undefined });
    setBusy(false);
    setCaptchaToken(null);
    setCaptchaAttempt((value) => value + 1);

    if (result.error) setMessage({ text: friendlyError(result.error), ok: false });
    else if (result.needsEmailVerification) setMessage({ text: "Check your inbox for a confirmation link, then come back and sign in.", ok: true });
    else onSignedIn?.();
  }

  async function startGoogle() {
    setBusy(true);
    setMessage(null);
    const result = await signInWithGoogle();
    if (result.error) {
      setBusy(false);
      setMessage({ text: friendlyError(result.error), ok: false });
    }
  }

  return (
    <div>
      <div className="mb-5 grid grid-cols-2 rounded-xl bg-[#EEE9E1] p-1 text-sm">
        {MODES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => { onModeChange(id); setMessage(null); }}
            className={`rounded-lg px-3 py-2.5 font-semibold transition ${mode === id ? "bg-white text-[#1A1A1A] shadow-sm" : "text-[#5F5954] hover:text-[#1A1A1A]"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {googleOAuthEnabled && (
        <>
          <button type="button" onClick={startGoogle} disabled={busy} className="flex w-full items-center justify-center gap-3 rounded-xl border border-[#D8CEC1] bg-white px-4 py-3 text-sm font-semibold transition hover:border-[#A18462] disabled:opacity-50">
            <span aria-hidden="true" className="grid h-5 w-5 place-items-center rounded-full bg-[#1A1A1A] text-[10px] text-white">G</span>
            Continue with Google
          </button>
          <div className="my-5 flex items-center gap-3 text-xs text-[#6F6964]"><span className="h-px flex-1 bg-[#E8E3DB]" />or use your email<span className="h-px flex-1 bg-[#E8E3DB]" /></div>
        </>
      )}

      <form onSubmit={submitEmail} className="space-y-4">
        <label className="block text-sm font-medium text-[#1A1A1A]">Email
          <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className={fieldClass} />
        </label>
        <label className="block text-sm font-medium text-[#1A1A1A]">Password
          <input required minLength={8} type="password" autoComplete={mode === "create" ? "new-password" : "current-password"} aria-describedby={mode === "create" ? "password-hint" : undefined} value={password} onChange={(event) => setPassword(event.target.value)} className={fieldClass} />
        </label>
        {mode === "create" && <p id="password-hint" className="-mt-2 text-xs text-[#6F6964]">At least 8 characters.</p>}
        <TurnstileWidget key={captchaAttempt} action={mode === "create" ? "signup" : "login"} onToken={setCaptchaToken} />
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-[#1A1A1A] px-4 py-3 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-50">
          {busy ? "Please wait…" : mode === "create" ? "Create account" : "Sign in"}
        </button>
      </form>
      <div role="status">
        {message && <p className={`mt-4 rounded-xl p-3 text-sm ${message.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{message.text}</p>}
      </div>
    </div>
  );
}

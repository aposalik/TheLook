"use client";

import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type EmailCredentials = {
  email: string;
  password: string;
  captchaToken?: string;
};

type AuthResult = { error: string | null; needsEmailVerification?: boolean };

type AuthContextValue = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  configured: boolean;
  /** Always false: guest access was removed. Kept until the remaining guest branches are deleted. */
  isGuest: boolean;
  /** This browser still holds a guest session from before accounts were required. */
  hasGuestSession: boolean;
  isVerifiedAccount: boolean;
  signInWithEmail: (credentials: EmailCredentials) => Promise<AuthResult>;
  signUpWithEmail: (credentials: EmailCredentials) => Promise<AuthResult>;
  signInWithGoogle: () => Promise<AuthResult>;
  signOut: () => Promise<AuthResult>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => (isSupabaseConfigured ? createClient() : null), []);
  const [storedSession, setStoredSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setStoredSession(data.session);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, nextSession: Session | null) => {
      if (!active) return;
      setStoredSession(nextSession);
      setLoading(false);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [supabase]);

  const signInWithEmail = useCallback(async ({ email, password, captchaToken }: EmailCredentials): Promise<AuthResult> => {
    if (!supabase) return { error: "Supabase is not configured." };
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: captchaToken ? { captchaToken } : undefined,
    });
    return { error: error?.message ?? null };
  }, [supabase]);

  const signUpWithEmail = useCallback(async ({ email, password, captchaToken }: EmailCredentials): Promise<AuthResult> => {
    if (!supabase) return { error: "Supabase is not configured." };
    const emailRedirectTo = `${window.location.origin}/auth/callback`;
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo,
        ...(captchaToken ? { captchaToken } : {}),
      },
    });
    // Supabase returns a fake success with an identities[] array when the email
    // already exists but email confirmation is on — surface it clearly.
    if (!error && data.user && data.user.identities?.length === 0) {
      return { error: "An account with that email already exists. Try signing in instead." };
    }
    return {
      error: error?.message ?? null,
      needsEmailVerification: !error && !data.session,
    };
  }, [supabase]);

  const signInWithGoogle = useCallback(async (): Promise<AuthResult> => {
    if (!supabase) return { error: "Supabase is not configured." };
    const redirectTo = `${window.location.origin}/auth/callback`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });
    return { error: error?.message ?? null };
  }, [supabase]);

  const signOut = useCallback(async (): Promise<AuthResult> => {
    if (!supabase) return { error: "Supabase is not configured." };
    const { error } = await supabase.auth.signOut();
    return { error: error?.message ?? null };
  }, [supabase]);

  // A guest session counts as signed out, but stays in place until the person signs in: it is the
  // only way back to that guest's data.
  const hasGuestSession = Boolean(storedSession?.user.is_anonymous);
  const session = hasGuestSession ? null : storedSession;
  const user = session?.user ?? null;
  const isVerifiedAccount = Boolean(user && (user.email_confirmed_at || user.app_metadata.provider === "google"));

  return (
    <AuthContext.Provider value={{
      user,
      session,
      loading,
      configured: isSupabaseConfigured,
      isGuest: false,
      hasGuestSession,
      isVerifiedAccount,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      signOut,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}

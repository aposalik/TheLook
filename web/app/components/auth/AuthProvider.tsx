"use client";

import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type AuthResult = { error: string | null };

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

  const signInWithGoogle = useCallback(async (): Promise<AuthResult> => {
    if (!supabase) return { error: "Supabase is not configured." };
    // Google replaces this page, so the callback has to be told where to come back to.
    const redirectTo = new URL("/auth/callback", window.location.origin);
    redirectTo.searchParams.set("next", window.location.pathname + window.location.search);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      // Without the prompt, Google can reuse the last account, leaving no way to switch to another one.
      options: { redirectTo: redirectTo.href, queryParams: { prompt: "select_account" } },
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

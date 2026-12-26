import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Compare resolved origins: browsers treat "/\\host" like "//host", so a prefix check is not enough.
function safeNextUrl(value: string | null, origin: string) {
  const fallback = new URL("/app", origin);
  if (!value?.startsWith("/") || !URL.canParse(value, origin)) return fallback;
  const next = new URL(value, origin);
  return next.origin === origin ? next : fallback;
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNextUrl(url.searchParams.get("next"), url.origin);

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(next);
  }

  const errorUrl = new URL("/app", url.origin);
  errorUrl.searchParams.set("auth_error", "We could not complete sign-in. Please try again.");
  return NextResponse.redirect(errorUrl);
}

import { NextResponse, type NextRequest } from "next/server";
import { INVITE_COOKIE, INVITE_COOKIE_PATH, invitePathFromCookie } from "@/lib/boards";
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
  const invitePath = invitePathFromCookie(request.cookies.get(INVITE_COOKIE)?.value);
  const next = safeNextUrl(url.searchParams.get("next") ?? invitePath, url.origin);

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const response = NextResponse.redirect(next);
      if (invitePath) response.cookies.set(INVITE_COOKIE, "", { path: INVITE_COOKIE_PATH, maxAge: 0 });
      return response;
    }
  }

  const errorUrl = new URL("/app", url.origin);
  errorUrl.searchParams.set("auth_error", "We could not complete sign-in. Please try again.");
  return NextResponse.redirect(errorUrl);
}

import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, supabasePublishableKey, supabaseUrl } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  if (!isSupabaseConfigured) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  // Do not remove this call: it refreshes an expired access token when needed.
  const { data } = await supabase.auth.getClaims();

  // Every API route needs an account. Guest sessions created before that rule may still be valid,
  // so they are refused here once; routes keep their own checks and RLS still protects the data.
  if (request.nextUrl.pathname.startsWith("/api/") && (!data || data.claims.is_anonymous)) {
    const blocked = data
      ? NextResponse.json({ error: "Create a free account to continue." }, { status: 403 })
      : NextResponse.json({ error: "Your session has expired. Sign in and try again." }, { status: 401 });
    response.cookies.getAll().forEach((cookie) => blocked.cookies.set(cookie));
    return blocked;
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp3)$).*)",
    // The pattern above skips image extensions, which must not be a way around the API check.
    "/api/:path*",
  ],
};

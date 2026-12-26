/**
 * Session and rate-limit checks for routes that call Gemini or fetch remote URLs.
 * Guests are real (anonymous) Supabase users, so guest features keep working.
 */
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { hashIp, trustedIp } from "@/lib/quota";

const WINDOW_SECONDS = 3600;

// Requests per hour. The IP limit exists because a new guest session is free to
// create; it is higher so people sharing a network do not block each other.
const LIMITS = {
  chat: { user: 30, ip: 90 },
  rerank: { user: 60, ip: 180 },
  analyze: { user: 100, ip: 300 },
  "remote-image": { user: 60, ip: 180 },
  critique: { user: 20, ip: 60 },
} as const;

export type RateLimitBucket = keyof typeof LIMITS;

/** Returns a response to send when the request must not proceed, otherwise null. */
export async function enforceRateLimit(
  req: NextRequest,
  bucket: RateLimitBucket,
  userId: string,
): Promise<NextResponse | null> {
  try {
    const admin = createAdminClient();
    const consume = async (subject: string, limit: number) => {
      const { data, error } = await admin.rpc("consume_rate_limit", {
        p_bucket: bucket,
        p_subject: subject,
        p_limit: limit,
        p_window_seconds: WINDOW_SECONDS,
      });
      if (error) throw new Error(error.message);
      return data === true;
    };
    const allowed = await Promise.all([
      consume(`user:${userId}`, LIMITS[bucket].user),
      consume(`ip:${hashIp(trustedIp(req))}`, LIMITS[bucket].ip),
    ]);
    if (allowed.every(Boolean)) return null;
  } catch (error) {
    // Fail closed: without a working counter these routes would be unmetered.
    console.error(`rate limit check failed (${bucket}):`, error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Service temporarily unavailable. Try again later." }, { status: 503 });
  }

  const now = Math.floor(Date.now() / 1000);
  return NextResponse.json(
    { error: "Too many requests. Please try again later." },
    { status: 429, headers: { "retry-after": String(WINDOW_SECONDS - (now % WINDOW_SECONDS)) } },
  );
}

/** Require any signed-in user, guests included, and count the request. */
export async function guardApiRequest(req: NextRequest, bucket: RateLimitBucket): Promise<NextResponse | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json({ error: "Your session has expired. Reload the page and try again." }, { status: 401 });
  }
  return enforceRateLimit(req, bucket, data.user.id);
}

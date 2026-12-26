import type { NextRequest } from "next/server";
import { findLiveShare, withinShareRateLimit } from "@/lib/look-share-server";
import { isShareToken } from "@/lib/look-share";
import { downloadFromStorage } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};

const plain = (message: string, status: number, headers = {}) =>
  new Response(message, { status, headers: { ...HEADERS, "Content-Type": "text/plain; charset=utf-8", ...headers } });

export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isShareToken(token)) return plain("Not found.", 404);
  if (!await withinShareRateLimit(request.headers)) return plain("Too many requests.", 429, { "Retry-After": "60" });
  try {
    const share = await findLiveShare(token);
    if (!share) return plain("Not found.", 404);
    const image = await downloadFromStorage("shared-previews", share.imagePath);
    return new Response(new Uint8Array(image), { headers: { ...HEADERS, "Content-Type": "image/webp" } });
  } catch {
    console.error("A shared outfit image could not be served.");
    return plain("Temporarily unavailable.", 503);
  }
}

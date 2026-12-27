import { NextRequest, NextResponse } from "next/server";
import { guardApiRequest } from "@/lib/api-guard";
import { toInlineDataUrl } from "@/lib/inline-image";
import { fetchRemoteImage } from "@/lib/remote-image";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, "remote-image");
  if (blocked) return blocked;

  try {
    const { url } = await req.json();
    const { bytes, contentType } = await fetchRemoteImage(String(url));
    return NextResponse.json({ dataUrl: await toInlineDataUrl(bytes, contentType) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}

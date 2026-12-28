import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signedUrl } from "@/lib/storage";

export const runtime = "nodejs";

const RENDER_ID_RE = /^[\w-]+$/;

/** A lasting address for a finished try-on: each request leads to a new link, so it works after the first one ended. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });

    const { id } = await params;
    if (!RENDER_ID_RE.test(id)) return NextResponse.json({ error: "Render not found." }, { status: 404 });
    // The folder comes from the session, so nobody can reach another person's renders.
    const url = await signedUrl("renders", `${data.user.id}/${id}.jpg`);
    return NextResponse.redirect(url, { status: 307, headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}

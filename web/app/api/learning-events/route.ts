import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { normalizeLearningEvents } from "@/lib/studio/learning";
import { loadLearningEvents, recordLearningEvent } from "@/lib/studio/server-learning";

export const runtime = "nodejs";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET() {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
    return NextResponse.json({ events: await loadLearningEvents(supabase, data.user.id) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });

    const [event] = normalizeLearningEvents([await request.json()]);
    if (!event || !UUID_RE.test(event.id)) return NextResponse.json({ error: "Invalid learning event." }, { status: 400 });
    const saved = await recordLearningEvent(supabase, data.user.id, { ...event, createdAt: Date.now() });
    return NextResponse.json({ event: saved }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}

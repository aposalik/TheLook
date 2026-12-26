import { NextRequest, NextResponse } from "next/server";
import { normalizeOutfitFeedback, type OutfitFeedbackEvent } from "@/lib/outfit-feedback";
import { recommend, recommendWithAnchorRecovery, type Item, type StylePreferences } from "@/lib/recommend";
import { createClient } from "@/lib/supabase/server";
import { loadLearningEvents } from "@/lib/studio/server-learning";

async function currentUserLearningEvents() {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    return data.user ? await loadLearningEvents(supabase, data.user.id) : [];
  } catch {
    // Learned preferences are optional: recommendations still work without them.
    return [];
  }
}

export const runtime = "nodejs";

// Back-compatible fixed-catalog endpoint.
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const anchors = [...(sp.get("anchors")?.split(",") ?? []), ...sp.getAll("anchor")].map((s) => s.trim()).filter(Boolean);
  const learningEvents = await currentUserLearningEvents();
  return NextResponse.json({ anchors, looks: recommend(anchors, 3, { learningEvents }) });
}

// Dynamic wardrobe endpoint. Uploaded items and preferences participate in the
// same deterministic constructor; five candidates are returned for AI reranking.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as {
      anchors?: string[];
      wardrobeItems?: Item[];
      recentlyUsedItemIds?: string[];
      seed?: number;
      preferences?: StylePreferences;
      feedback?: OutfitFeedbackEvent[];
    };
    const anchors = Array.isArray(body.anchors) ? body.anchors.slice(0, 12) : [];
    const wardrobeItems = Array.isArray(body.wardrobeItems) ? body.wardrobeItems.slice(0, 60) : [];
    const recentlyUsedItemIds = Array.isArray(body.recentlyUsedItemIds) ? body.recentlyUsedItemIds.slice(0, 30) : [];
    const seed = typeof body.seed === "number" && Number.isFinite(body.seed) ? body.seed : undefined;
    const feedback = normalizeOutfitFeedback(body.feedback);
    const learningEvents = await currentUserLearningEvents();
    const result = recommendWithAnchorRecovery(anchors, 3, {
      extraItems: wardrobeItems,
      recentlyUsedItemIds,
      seed,
      preferences: body.preferences,
      feedback,
      learningEvents,
      candidateLimit: 5,
    });
    return NextResponse.json({
      anchors,
      looks: result.looks,
      usedAnchorIds: result.usedAnchorIds,
      releasedAnchorIds: result.releasedAnchorIds,
      relaxed: result.relaxed,
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}

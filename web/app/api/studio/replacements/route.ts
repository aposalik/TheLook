import { NextRequest, NextResponse } from "next/server";
import { getCatalog, type Item } from "@/lib/recommend";
import {
  parseReplacementRequest,
  rankReplacements,
  type ReplacementGarment,
  type ReplacementResponse,
} from "@/lib/studio/replacement";
import { createClient } from "@/lib/supabase/server";
import { loadFullWardrobe, signWardrobeItems } from "@/lib/wardrobe-load";

export const runtime = "nodejs";

const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
};

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: PRIVATE_HEADERS });
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    // Read-only and owner-scoped, so guest (anonymous) sessions are welcome, as they are in the wardrobe feed.
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || !auth.user) return fail("Not authenticated.", 401);

    const input = parseReplacementRequest(await request.json().catch(() => null));
    if (!input) return fail("Invalid replacement request.", 400);

    const wardrobe = await loadFullWardrobe(supabase, auth.user.id);
    const itemsById = new Map<string, Item>(getCatalog().map((item) => [item.id, { ...item, source: "catalog" }]));
    for (const item of wardrobe.items) itemsById.set(item.id, item);

    // A garment deleted from the wardrobe, or beyond the load limit, can still be on the canvas: use the canvas's copy.
    const garments: ReplacementGarment[] = input.nodes.map(({ id, item, role }) => ({ id, item: itemsById.get(item.id) ?? item, role }));

    const ranking = rankReplacements(garments, input.targetId, wardrobe.items);
    const signed = new Map((await signWardrobeItems(ranking.candidates.map((candidate) => candidate.item), wardrobe.storagePaths)).map((item) => [item.id, item]));
    const candidates = ranking.candidates.flatMap(({ item, reasons }) => {
      const hydrated = signed.get(item.id);
      return hydrated ? [{ item: hydrated, reasons }] : [];
    });
    if (ranking.candidates.length && !candidates.length) throw new Error("No replacement image could be signed.");

    const body: ReplacementResponse = {
      ...ranking,
      candidates,
      wardrobeCount: wardrobe.items.length,
      truncated: wardrobe.truncated,
    };
    return NextResponse.json(body, { headers: PRIVATE_HEADERS });
  } catch (error) {
    console.error("[studio] replacements failed", error);
    return fail("Could not find replacements. Try again.", 500);
  }
}

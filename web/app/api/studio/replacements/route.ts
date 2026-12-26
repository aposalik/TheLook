import { NextRequest, NextResponse } from "next/server";
import { getCatalog, type Item } from "@/lib/recommend";
import { UUID_RE } from "@/lib/studio/document";
import {
  parseReplacementRequest,
  rankReplacements,
  type ReplacementGarment,
  type ReplacementResponse,
} from "@/lib/studio/replacement";
import { createClient } from "@/lib/supabase/server";
import { wardrobeFeedRowToItem, WARDROBE_FEED_COLUMNS, type WardrobeFeedRow } from "@/lib/wardrobe-feed";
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

    // Beyond the load limit a garment can be owned yet absent from the loaded set.
    const unloaded = wardrobe.truncated
      ? [...new Set(input.nodes.map((node) => node.itemId))].filter((id) => UUID_RE.test(id) && !itemsById.has(id))
      : [];
    if (unloaded.length) {
      const { data, error } = await supabase
        .from("wardrobe_items")
        .select(WARDROBE_FEED_COLUMNS)
        .eq("user_id", auth.user.id)
        .in("id", unloaded);
      if (error) throw new Error(`Could not load canvas garments: ${error.message}`);
      for (const row of (data ?? []) as unknown as WardrobeFeedRow[]) itemsById.set(row.id, wardrobeFeedRowToItem(row, ""));
    }

    const garments: ReplacementGarment[] = [];
    for (const node of input.nodes) {
      const item = itemsById.get(node.itemId);
      if (!item) return fail("A garment on this canvas is not in your saved wardrobe. Remove it and try again.", 400);
      garments.push({ id: node.id, item, role: node.role });
    }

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

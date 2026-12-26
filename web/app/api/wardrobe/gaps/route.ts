import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { findWardrobeGaps, type GapsResponse } from "@/lib/wardrobe-gaps";
import { loadFullWardrobe, signWardrobeItems } from "@/lib/wardrobe-load";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
};

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || !auth.user) {
      return NextResponse.json({ error: "Not authenticated." }, { status: 401, headers: PRIVATE_HEADERS });
    }

    const { items, storagePaths, truncated } = await loadFullWardrobe(supabase, auth.user.id);
    const gaps = findWardrobeGaps(items);
    if (gaps.status === "essentials") {
      return NextResponse.json({ ...gaps, truncated } satisfies GapsResponse, { headers: PRIVATE_HEADERS });
    }

    const shownIds = new Set(gaps.suggestions.flatMap(({ examples }) => examples.flat().map(({ itemId }) => itemId)));
    const shown = new Map(items.filter((item) => shownIds.has(item.id)).map((item) => [item.id, item]));
    const signed = new Map((await signWardrobeItems([...shown.values()], storagePaths)).map((item) => [item.id, item.image]));

    const response: GapsResponse = {
      status: "ranked",
      truncated,
      suggestions: gaps.suggestions.map((suggestion) => ({
        ...suggestion,
        examples: suggestion.examples.map((example) => example.map(({ role, itemId }) => ({
          role,
          owned: itemId === null ? null : { id: itemId, title: shown.get(itemId)!.title, image: signed.get(itemId) ?? null },
        }))),
      })),
    };
    return NextResponse.json(response, { headers: PRIVATE_HEADERS });
  } catch (error) {
    console.error("Wardrobe gaps failed:", error);
    return NextResponse.json({ error: "Could not analyse your wardrobe." }, { status: 500, headers: PRIVATE_HEADERS });
  }
}

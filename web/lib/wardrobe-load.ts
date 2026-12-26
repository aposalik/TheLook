import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { signedUrls } from "./storage";
import { wardrobeFeedRowToItem, WARDROBE_FEED_COLUMNS, type WardrobeFeedRow } from "./wardrobe-feed";
import type { Item } from "./recommend";

const PAGE = 500;
export const MAX_FULL_WARDROBE = 2_000;

/** Load every garment the user owns (newest first). Items carry no image URL; sign only what will be displayed. */
export async function loadFullWardrobe(supabase: SupabaseClient, userId: string): Promise<{ items: Item[]; storagePaths: Map<string, string>; truncated: boolean }> {
  const rows: WardrobeFeedRow[] = [];
  let truncated = true;
  for (let from = 0; from < MAX_FULL_WARDROBE; from += PAGE) {
    const { data, error } = await supabase
      .from("wardrobe_items")
      .select(WARDROBE_FEED_COLUMNS)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`Could not load the wardrobe: ${error.message}`);
    rows.push(...((data ?? []) as unknown as WardrobeFeedRow[]));
    if ((data?.length ?? 0) < PAGE) { truncated = false; break; }
  }
  return {
    items: rows.map((row) => wardrobeFeedRowToItem(row, "")),
    storagePaths: new Map(rows.map((row) => [row.id, row.storage_path])),
    truncated,
  };
}

/** Attach short-lived signed URLs; garments whose image cannot be signed are dropped. */
export async function signWardrobeItems(items: Item[], storagePaths: Map<string, string>): Promise<Item[]> {
  const urls = await signedUrls("wardrobe", items.flatMap((item) => storagePaths.get(item.id) ?? []));
  return items.flatMap((item) => {
    const image = urls.get(storagePaths.get(item.id) ?? "");
    return image ? [{ ...item, image }] : [];
  });
}

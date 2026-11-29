import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import {
  parseWardrobeFeedQuery,
  wardrobeFeedRowToItem,
  WARDROBE_FEED_COLUMNS,
  type WardrobeFeedPage,
  type WardrobeFeedRow,
} from "@/lib/wardrobe-feed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
};

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || !auth.user) {
      return NextResponse.json({ error: "Not authenticated." }, { status: 401, headers: PRIVATE_HEADERS });
    }

    const options = parseWardrobeFeedQuery(request.nextUrl.searchParams);
    let query = supabase
      .from("wardrobe_items")
      .select(WARDROBE_FEED_COLUMNS)
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(options.offset, options.offset + options.limit);

    if (options.category) query = query.eq("category", options.category);
    if (options.search) query = query.ilike("title", `%${options.search}%`);

    const { data, error } = await query;
    if (error) throw new Error(`Could not load wardrobe feed: ${error.message}`);

    // Fetch one extra row to determine hasMore without a separate count query.
    const rows = ((data ?? []) as unknown as WardrobeFeedRow[]).slice(0, options.limit);
    const hasMore = (data?.length ?? 0) > options.limit;
    const urls = await signedUrls("wardrobe", rows.map((row) => row.storage_path));
    const items = rows.flatMap((row) => {
      const url = urls.get(row.storage_path);
      return url ? [wardrobeFeedRowToItem(row, url)] : [];
    });

    const page: WardrobeFeedPage = {
      items,
      offset: options.offset,
      nextOffset: hasMore ? options.offset + rows.length : null,
      hasMore,
    };
    return NextResponse.json(page, { headers: PRIVATE_HEADERS });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}

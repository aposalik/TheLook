import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import {
  avatarFeedRowToItem,
  parseAvatarFeedQuery,
  AVATAR_FEED_COLUMNS,
  type AvatarFeedPage,
  type AvatarFeedRow,
} from "@/lib/avatar-feed";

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

    const options = parseAvatarFeedQuery(request.nextUrl.searchParams);
    const { data, error } = await supabase
      .from("avatars")
      .select(AVATAR_FEED_COLUMNS)
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(options.offset, options.offset + options.limit);
    if (error) throw new Error(`Could not load avatar feed: ${error.message}`);

    const rows = ((data ?? []) as unknown as AvatarFeedRow[]).slice(0, options.limit);
    const hasMore = (data?.length ?? 0) > options.limit;
    const urls = await signedUrls("avatars", rows.map((row) => row.storage_path));
    const items = rows.flatMap((row) => {
      const url = urls.get(row.storage_path);
      return url ? [avatarFeedRowToItem(row, url)] : [];
    });

    const page: AvatarFeedPage = {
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

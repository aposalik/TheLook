import { NextRequest, NextResponse } from "next/server";
import catalog from "@/data/catalog.json";
import { createClient } from "@/lib/supabase/server";
import { dbInsertSavedLook } from "@/lib/db";
import { lookWithListPictures } from "@/lib/item-pictures";
import { signedUrls } from "@/lib/storage";
import { withFreshPictures } from "@/lib/tryon-plan";
import { validateOutfitCandidate, type Item } from "@/lib/recommend";
import { noteLearningEvent } from "@/lib/studio/server-learning";
import {
  findExactRenderPath,
  findMatchingRenderPath,
  parseSavedLooksFeedQuery,
  savedLookFeedRowToItem,
  SAVED_LOOKS_FEED_COLUMNS,
  type CompletedRenderJob,
  type SavedLookFeedPage,
  type SavedLookFeedRow,
} from "@/lib/saved-looks-feed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CATALOG_IDS = new Set((catalog as Item[]).map((item) => item.id));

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
    const userId = auth.user.id;
    const options = parseSavedLooksFeedQuery(request.nextUrl.searchParams);
    const { data, error } = await supabase
      .from("saved_looks")
      .select(SAVED_LOOKS_FEED_COLUMNS)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(options.offset, options.offset + options.limit);
    if (error) throw new Error(`Could not load saved Looks feed: ${error.message}`);

    const rows = ((data ?? []) as unknown as SavedLookFeedRow[]).slice(0, options.limit);
    const hasMore = (data?.length ?? 0) > options.limit;
    const missingRenderRows = rows.filter((row) => !row.render_path && row.origin !== "manual");
    const healedPaths = new Map<string, string>();

    // Auto-healing is exceptional: scan a bounded recent-job window once, and only
    // repair exact item-set matches. Never attach an unrelated latest render.
    if (missingRenderRows.length) {
      const { data: jobs, error: jobsError } = await supabase
        .from("render_jobs")
        .select("result_path,selected_items")
        .eq("user_id", userId)
        .eq("status", "completed")
        .order("completed_at", { ascending: false })
        .limit(100);
      if (!jobsError) {
        for (const row of missingRenderRows) {
          const path = findMatchingRenderPath(row, (jobs ?? []) as CompletedRenderJob[]);
          if (path) healedPaths.set(row.id, path);
        }
        await Promise.all([...healedPaths].map(([id, renderPath]) => (
          supabase.from("saved_looks").update({ render_path: renderPath }).eq("user_id", userId).eq("id", id)
        )));
      }
    }

    const renderPaths = rows.flatMap((row) => {
      const path = healedPaths.get(row.id) ?? row.render_path;
      return path ? [path] : [];
    });
    const previewPaths = rows.flatMap((row) => {
      const renderPath = healedPaths.get(row.id) ?? row.render_path;
      return !renderPath && row.preview_path ? [row.preview_path] : [];
    });
    // Looks are stored without garment pictures, and the browser only knows the garments it has loaded.
    const garments = rows.flatMap((row) => (row.saved_look_items ?? []).map((entry) => entry.item_snapshot));
    const [renderUrls, previewUrls, garmentsWithPictures] = await Promise.all([
      signedUrls("renders", [...new Set(renderPaths)]).catch(() => new Map<string, string>()),
      signedUrls("look-previews", [...new Set(previewPaths)]).catch(() => new Map<string, string>()),
      withFreshPictures(garments, userId, CATALOG_IDS, (paths) => signedUrls("wardrobe", [...new Set(paths)])).catch(() => garments),
    ]);
    const garmentsById = new Map(garmentsWithPictures.map((item) => [item.id, item]));
    const looks = rows.map((row) => {
      const healedPath = healedPaths.get(row.id) ?? null;
      const renderPath = healedPath ?? row.render_path;
      const image = renderPath ? (renderUrls.get(renderPath) ?? "") : (row.preview_path ? (previewUrls.get(row.preview_path) ?? "") : "");
      return lookWithListPictures(savedLookFeedRowToItem(row, image, healedPath), garmentsById);
    });
    const page: SavedLookFeedPage = {
      looks,
      offset: options.offset,
      nextOffset: hasMore ? options.offset + rows.length : null,
      hasMore,
    };
    return NextResponse.json(page, { headers: PRIVATE_HEADERS });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
    const userId = data.user.id;

    const body = await req.json() as {
      id: string;
      renderPath: string | null;
      formula: string;
      stylistTitle?: string;
      cohesion?: number;
      reason?: string;
      items: Item[];
      roles?: string[];
    };

    let renderPath = body.renderPath;
    if (!renderPath) {
      // A missing client path may be recovered only from an exact outfit match.
      const { data: jobs } = await supabase
        .from("render_jobs")
        .select("result_path,selected_items")
        .eq("user_id", userId)
        .eq("status", "completed")
        .order("completed_at", { ascending: false })
        .limit(100);
      renderPath = findExactRenderPath(body.items.map((item) => item.id), (jobs ?? []) as CompletedRenderJob[]);
    }

    const roles = Array.isArray(body.roles) && body.roles.length === body.items.length
      ? body.roles
      : body.items.map((item) => item.slot);
    await dbInsertSavedLook(supabase, userId, { ...body, roles, renderPath });
    const learningRecorded = await noteLearningEvent(supabase, userId, {
      id: body.id,
      type: "worn",
      itemIds: body.items.map((item) => item.id),
      roles,
      hardValid: validateOutfitCandidate(body.formula, body.items, roles).valid,
    });
    return NextResponse.json({ ok: true, renderPath, learningRecorded });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}

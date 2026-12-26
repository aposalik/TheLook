import { NextRequest, NextResponse } from "next/server";
import { formatDate, parsePlanCreate, parsePlanRange, type PlannedOutfit } from "@/lib/planned-outfits";
import {
  loadPlanRows, plannedOutfitErrorResponse, PlannedOutfitError, PRIVATE_HEADERS, resolveLocation, throwPlanWriteError,
} from "@/lib/planned-outfits-server";
import { savedLookFeedRowToItem, SAVED_LOOKS_FEED_COLUMNS, type SavedLookFeedRow } from "@/lib/saved-looks-feed";
import { signedUrls } from "@/lib/storage";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PlanRow = {
  id: string;
  planned_date: string;
  occasion: string | null;
  notes: string | null;
  location_label: string | null;
  latitude: number | null;
  packing_tags: string[];
  look: SavedLookFeedRow;
};

const PLAN_COLUMNS = `id,planned_date,occasion,notes,location_label,latitude,packing_tags,look:saved_looks!planned_outfits_look_fk(${SAVED_LOOKS_FEED_COLUMNS})`;

export async function GET(request: NextRequest) {
  try {
    const { supabase, user } = await requirePermanentStudioUser();
    const rows = await loadPlanRows<PlanRow>(supabase, user.id, parsePlanRange(request.nextUrl.searchParams), PLAN_COLUMNS);
    const looks = rows.map((row) => row.look);
    const renderPaths = looks.flatMap((look) => look.render_path ? [look.render_path] : []);
    const previewPaths = looks.flatMap((look) => !look.render_path && look.preview_path ? [look.preview_path] : []);
    const [renderUrls, previewUrls] = await Promise.all([
      signedUrls("renders", [...new Set(renderPaths)]).catch(() => new Map<string, string>()),
      signedUrls("look-previews", [...new Set(previewPaths)]).catch(() => new Map<string, string>()),
    ]);
    const plans = rows.map((row): PlannedOutfit => ({
      id: row.id,
      date: row.planned_date,
      occasion: row.occasion,
      notes: row.notes,
      locationLabel: row.location_label,
      hasCoordinates: row.latitude !== null,
      packingTags: row.packing_tags,
      look: savedLookFeedRowToItem(
        row.look,
        (row.look.render_path ? renderUrls.get(row.look.render_path) : previewUrls.get(row.look.preview_path ?? "")) ?? "",
      ),
    }));
    return NextResponse.json({ plans }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    return plannedOutfitErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requirePermanentStudioUser();
    const input = parsePlanCreate(await request.json());
    const { data: clashes, error: clashError } = await supabase
      .from("planned_outfits")
      .select("planned_date")
      .eq("user_id", user.id)
      .eq("look_id", input.lookId)
      .in("planned_date", input.dates)
      .order("planned_date");
    if (clashError) throw new Error(`Could not check plans: ${clashError.message}`);
    if (clashes.length) {
      const days = clashes.map((clash) => formatDate(clash.planned_date as string, { day: "numeric", month: "short", year: "numeric" }));
      throw new PlannedOutfitError(409, `This look is already planned on ${days.join(", ")}.`);
    }
    const location = await resolveLocation(input.location);
    const { error } = await supabase.from("planned_outfits").insert(input.dates.map((date) => ({
      user_id: user.id,
      look_id: input.lookId,
      planned_date: date,
      occasion: input.occasion,
      notes: input.notes,
      packing_tags: input.packingTags,
      ...location,
    })));
    if (error) throwPlanWriteError(error);
    return NextResponse.json({ ok: true }, { status: 201, headers: PRIVATE_HEADERS });
  } catch (error) {
    return plannedOutfitErrorResponse(error);
  }
}

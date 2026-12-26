import { NextRequest, NextResponse } from "next/server";
import { parsePlanPatch } from "@/lib/planned-outfits";
import {
  plannedOutfitErrorResponse, PlannedOutfitError, PRIVATE_HEADERS, requirePlanId, resolveLocation, throwPlanWriteError,
} from "@/lib/planned-outfits-server";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

const missingPlan = () => new PlannedOutfitError(404, "This plan no longer exists.");

export async function PATCH(request: NextRequest, { params }: Context) {
  try {
    const { supabase, user } = await requirePermanentStudioUser();
    const id = requirePlanId((await params).id);
    const { lookId, date, location, packingTags, ...text } = parsePlanPatch(await request.json());
    const { data: current, error: readError } = await supabase
      .from("planned_outfits")
      .select("location_label,latitude")
      .eq("user_id", user.id)
      .eq("id", id)
      .maybeSingle();
    if (readError) throw new Error(`Could not load plan: ${readError.message}`);
    if (!current) throw missingPlan();

    // Looking a resolved label up again could move it to another place with the same name.
    const keepsLocation = location === undefined || (location === current.location_label && current.latitude !== null);
    const { data, error } = await supabase
      .from("planned_outfits")
      .update({
        ...text,
        ...(lookId !== undefined && { look_id: lookId }),
        ...(date !== undefined && { planned_date: date }),
        ...(packingTags !== undefined && { packing_tags: packingTags }),
        ...(keepsLocation ? {} : await resolveLocation(location)),
      })
      .eq("user_id", user.id)
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error) throwPlanWriteError(error);
    if (!data) throw missingPlan();
    return NextResponse.json({ ok: true }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    return plannedOutfitErrorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: Context) {
  try {
    const { supabase, user } = await requirePermanentStudioUser();
    const { error } = await supabase
      .from("planned_outfits")
      .delete()
      .eq("user_id", user.id)
      .eq("id", requirePlanId((await params).id));
    if (error) throw new Error(`Could not remove plan: ${error.message}`);
    return NextResponse.json({ ok: true }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    return plannedOutfitErrorResponse(error);
  }
}

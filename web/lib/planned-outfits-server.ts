import "server-only";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isUuid, MAX_PLAN_LOCATION_LENGTH, PlanInputError, type DateRange } from "./planned-outfits";
import { StudioAuthError } from "./studio/server-auth";
import { geocode } from "./weather";

export const PRIVATE_HEADERS = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" };

const MAX_PLANS_PER_RANGE = 500;

/** The message is written for the user. */
export class PlannedOutfitError extends Error {
  constructor(readonly status: 404 | 409, message: string) {
    super(message);
    this.name = "PlannedOutfitError";
  }
}

export function plannedOutfitErrorResponse(error: unknown): NextResponse {
  const respond = (status: number, message: string) => NextResponse.json({ error: message }, { status, headers: PRIVATE_HEADERS });
  if (error instanceof StudioAuthError) {
    return respond(error.status, error.status === 401
      ? "Sign in to use the outfit calendar."
      : "The outfit calendar needs an account. Create one to plan your saved looks.");
  }
  if (error instanceof PlannedOutfitError) return respond(error.status, error.message);
  if (error instanceof PlanInputError) return respond(400, error.message);
  if (error instanceof SyntaxError) return respond(400, "Invalid request.");
  console.error("[planned-outfits]", error instanceof Error ? error.message : String(error));
  return respond(500, "The outfit calendar is unavailable right now. Please try again.");
}

export function requirePlanId(id: string): string {
  if (!isUuid(id)) throw new PlannedOutfitError(404, "This plan no longer exists.");
  return id;
}

export function throwPlanWriteError(error: { code?: string; message: string }): never {
  if (error.code === "23505") throw new PlannedOutfitError(409, "This look is already planned on that date.");
  if (error.code === "23503") throw new PlannedOutfitError(404, "This look is no longer saved. Choose another one.");
  throw new Error(`Could not save plan: ${error.message}`);
}

export async function loadPlanRows<Row>(supabase: SupabaseClient, userId: string, range: DateRange, columns: string): Promise<Row[]> {
  const { data, error } = await supabase
    .from("planned_outfits")
    .select(columns)
    .eq("user_id", userId)
    .gte("planned_date", range.from)
    .lte("planned_date", range.to)
    .order("planned_date")
    .order("created_at")
    .order("id")
    .limit(MAX_PLANS_PER_RANGE + 1);
  if (error) throw new Error(`Could not load plans: ${error.message}`);
  if (data.length > MAX_PLANS_PER_RANGE) throw new PlanInputError("There are too many plans in this period. Choose a shorter one.");
  return data as Row[];
}

export type ResolvedLocation = { location_label: string | null; latitude: number | null; longitude: number | null };

/** An outage keeps the typed text without coordinates, so a weather lookup never blocks saving a plan. */
export async function resolveLocation(location: string | null): Promise<ResolvedLocation> {
  const unresolved = { location_label: location, latitude: null, longitude: null };
  if (!location) return unresolved;
  let place;
  try {
    place = await geocode(location);
  } catch {
    return unresolved;
  }
  if (!place) throw new PlanInputError(`We couldn't find "${location}". Check the spelling or leave the location empty.`);
  const label = place.country ? `${place.name}, ${place.country}` : place.name;
  return { location_label: label.slice(0, MAX_PLAN_LOCATION_LENGTH), latitude: place.lat, longitude: place.lon };
}

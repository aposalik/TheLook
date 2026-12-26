import { NextRequest, NextResponse } from "next/server";
import { loadPlanForecasts } from "@/lib/planned-forecasts";
import { parsePlanRange } from "@/lib/planned-outfits";
import { loadPlanRows, plannedOutfitErrorResponse, PRIVATE_HEADERS } from "@/lib/planned-outfits-server";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";
import { forecastDays } from "@/lib/weather";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LocationRow = { id: string; planned_date: string; latitude: number | null; longitude: number | null };

export async function GET(request: NextRequest) {
  try {
    const { supabase, user } = await requirePermanentStudioUser();
    const rows = await loadPlanRows<LocationRow>(
      supabase, user.id, parsePlanRange(request.nextUrl.searchParams), "id,planned_date,latitude,longitude",
    );
    const targets = rows.flatMap((row) => row.latitude !== null && row.longitude !== null
      ? [{ id: row.id, date: row.planned_date, lat: row.latitude, lon: row.longitude }]
      : []);
    return NextResponse.json({ forecasts: await loadPlanForecasts(targets, forecastDays) }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    return plannedOutfitErrorResponse(error);
  }
}

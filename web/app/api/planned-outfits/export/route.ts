import { NextRequest } from "next/server";
import { buildCalendar } from "@/lib/ics";
import { parsePlanRange, planLookTitle } from "@/lib/planned-outfits";
import { loadPlanRows, plannedOutfitErrorResponse, PlannedOutfitError, PRIVATE_HEADERS } from "@/lib/planned-outfits-server";
import type { Item } from "@/lib/recommend";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ExportRow = {
  id: string;
  planned_date: string;
  occasion: string | null;
  notes: string | null;
  location_label: string | null;
  packing_tags: string[];
  updated_at: string;
  look: {
    stylist_title: string | null;
    origin: string;
    saved_look_items: Array<{ item_snapshot: Partial<Item>; position: number }>;
  };
};

const EXPORT_COLUMNS = "id,planned_date,occasion,notes,location_label,packing_tags,updated_at,look:saved_looks!planned_outfits_look_fk(stylist_title,origin,saved_look_items(item_snapshot,position))";

export async function GET(request: NextRequest) {
  try {
    const { supabase, user } = await requirePermanentStudioUser();
    const range = parsePlanRange(request.nextUrl.searchParams);
    const rows = await loadPlanRows<ExportRow>(supabase, user.id, range, EXPORT_COLUMNS);
    if (!rows.length) throw new PlannedOutfitError(404, "Nothing is planned in this period yet.");
    const calendar = buildCalendar(rows.map((row) => {
      const title = planLookTitle({ stylistTitle: row.look.stylist_title, origin: row.look.origin });
      const garments = [...row.look.saved_look_items]
        .sort((a, b) => a.position - b.position)
        .flatMap(({ item_snapshot }) => item_snapshot.title ? [item_snapshot.title] : []);
      return {
        uid: `planned-outfit-${row.id}@thelook`,
        date: row.planned_date,
        updatedAt: new Date(row.updated_at),
        summary: row.occasion ? `${row.occasion}: ${title}` : title,
        description: [
          garments.length ? `Wearing: ${garments.join(", ")}` : "",
          row.packing_tags.length ? `Packing: ${row.packing_tags.join(", ")}` : "",
          row.notes ?? "",
        ].filter(Boolean).join("\n"),
        location: row.location_label,
      };
    }));
    return new Response(calendar, {
      headers: {
        ...PRIVATE_HEADERS,
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="thelook-outfits-${range.from}-to-${range.to}.ics"`,
      },
    });
  } catch (error) {
    return plannedOutfitErrorResponse(error);
  }
}

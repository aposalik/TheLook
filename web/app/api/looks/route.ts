import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { dbInsertSavedLook } from "@/lib/db";
import { signedUrl } from "@/lib/storage";
import { validateOutfitCandidate, type Item } from "@/lib/recommend";
import { recordLearningEvent } from "@/lib/studio/server-learning";

export const runtime = "nodejs";

export async function GET() {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
    const userId = data.user.id;

    const { data: lookRows, error: looksError } = await supabase
      .from("saved_looks")
      .select("id, render_path, preview_path, outfit_document_id, origin, formula, stylist_title, cohesion, created_at, saved_look_items(item_snapshot, position, role)")
      .order("created_at", { ascending: false });

    if (looksError) throw new Error(looksError.message);

    // Fetch user's completed render jobs in case any saved look needs auto-healing
    const { data: completedJobs } = await supabase
      .from("render_jobs")
      .select("id, result_path, selected_items, completed_at")
      .eq("user_id", userId)
      .eq("status", "completed")
      .order("completed_at", { ascending: false });

    const looks = await Promise.all(
      (lookRows ?? []).map(async (row) => {
        let renderPath = row.render_path as string | null;

        // Auto-heal missing render_path if possible
        if (!renderPath && row.origin !== "manual" && completedJobs && completedJobs.length > 0) {
          const rowItems = ((row.saved_look_items as Array<{ item_snapshot: Item; position: number; role: string }> | null) ?? []);
          const rowItemIds = new Set(rowItems.map((entry) => entry.item_snapshot.id));
          const matchingJob = completedJobs.find((job) => {
            const jobItemIds = ((job.selected_items as Array<{ id: string }> | null) ?? []).map((i) => i.id);
            return jobItemIds.length > 0 && jobItemIds.every((id) => rowItemIds.has(id));
          }) ?? completedJobs[0];

          if (matchingJob?.result_path) {
            renderPath = matchingJob.result_path;
            supabase.from("saved_looks").update({ render_path: renderPath }).eq("id", row.id).then();
          }
        }

        const previewPath = row.preview_path as string | null;
        let image = "";
        if (renderPath) {
          try {
            image = await signedUrl("renders", renderPath);
          } catch {
            image = "";
          }
        } else if (previewPath) {
          try {
            image = await signedUrl("look-previews", previewPath);
          } catch {
            image = "";
          }
        }

        const savedItems = ((row.saved_look_items as Array<{ item_snapshot: Item; position: number; role: string }> | null) ?? [])
          .sort((a, b) => a.position - b.position);
        const items = savedItems.map((entry) => entry.item_snapshot);
        const storedRoles = savedItems.map((entry) => entry.role);
        const manualLayered = row.origin === "manual" && storedRoles.some((role) => role === "mid" || role === "outer");
        const roles = storedRoles.map((role) => {
          if (row.origin !== "manual") return role;
          if (role === "base") return manualLayered ? "base" : "top";
          if (role === "mid") return "overshirt";
          if (role === "shoe") return "shoes";
          return role;
        });
        const hardValid = items.length > 0 && validateOutfitCandidate(row.formula as string, items, roles).valid;

        return {
          id: row.id as string,
          image,
          renderPath,
          previewPath,
          outfitDocumentId: row.outfit_document_id as string | null,
          origin: row.origin as "generated" | "manual" | "assistant",
          formula: row.formula as string,
          stylistTitle: row.stylist_title as string | null,
          cohesion: row.cohesion as number | null,
          items,
          roles,
          hardValid,
          createdAt: new Date(row.created_at as string).getTime(),
        };
      })
    );

    return NextResponse.json({ looks });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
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
      // Look up latest completed render job for this user as fallback
      const { data: latestJob } = await supabase
        .from("render_jobs")
        .select("result_path")
        .eq("user_id", userId)
        .eq("status", "completed")
        .order("completed_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (latestJob?.result_path) {
        renderPath = latestJob.result_path;
      }
    }

    const roles = Array.isArray(body.roles) && body.roles.length === body.items.length
      ? body.roles
      : body.items.map((item) => item.slot);
    await dbInsertSavedLook(supabase, userId, { ...body, roles, renderPath });
    await recordLearningEvent(supabase, userId, {
      id: body.id,
      type: "worn",
      itemIds: body.items.map((item) => item.id),
      roles,
      hardValid: validateOutfitCandidate(body.formula, body.items, roles).valid,
    });
    return NextResponse.json({ ok: true, renderPath, learningRecorded: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}

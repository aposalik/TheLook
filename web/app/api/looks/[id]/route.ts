import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { dbDeleteSavedLook } from "@/lib/db";
import { discardSharedImages, sharedImagePaths } from "@/lib/look-share-server";
import { deleteFromStorage } from "@/lib/storage";
import { validateOutfitCandidate, type Item } from "@/lib/recommend";
import { recordLearningEvent } from "@/lib/studio/server-learning";

const EARLY_DELETE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export const runtime = "nodejs";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });

    const { id } = await params;
    const { data: look } = await supabase
      .from("saved_looks")
      .select("preview_path, origin, formula, created_at, saved_look_items(item_snapshot, position, role)")
      .eq("user_id", data.user.id)
      .eq("id", id)
      .maybeSingle();
    if (!look) return NextResponse.json({ error: "Look not found." }, { status: 404 });

    const age = Date.now() - new Date(look.created_at as string).getTime();
    if (age <= EARLY_DELETE_WINDOW_MS) {
      const entries = ((look.saved_look_items as Array<{ item_snapshot: Item; position: number; role: string }> | null) ?? [])
        .sort((a, b) => a.position - b.position);
      const items = entries.map((entry) => entry.item_snapshot);
      const storedRoles = entries.map((entry) => entry.role);
      const manualLayered = look.origin === "manual" && storedRoles.some((role) => role === "mid" || role === "outer");
      const roles = storedRoles.map((role) => {
        if (look.origin !== "manual") return role;
        if (role === "base") return manualLayered ? "base" : "top";
        if (role === "mid") return "overshirt";
        if (role === "shoe") return "shoes";
        return role;
      });
      if (items.length) {
        await recordLearningEvent(supabase, data.user.id, {
          type: "deleted_early",
          itemIds: items.map((item) => item.id),
          roles,
          hardValid: validateOutfitCandidate(look.formula as string, items, roles).valid,
        });
      }
    }
    // The share rows cascade with the Look, so their image paths must be read first.
    const sharedImages = await sharedImagePaths(data.user.id, id).catch(() => []);
    await dbDeleteSavedLook(supabase, data.user.id, id);
    await discardSharedImages(sharedImages);
    if (look?.preview_path) await deleteFromStorage("look-previews", look.preview_path as string).catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}

import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildLookSnapshot, type LookSnapshot } from "./look-snapshot";
import type { SavedLookItemRow } from "./saved-looks-feed";
import { downloadFromStorage, uploadToStorage } from "./storage";

export class LookSnapshotError extends Error {
  constructor(message: string, readonly status: 404 | 409) {
    super(message);
    this.name = "LookSnapshotError";
  }
}

/**
 * Copy an owned Manual Outfit into the service-only `shared-previews` bucket.
 * Fitting Room Looks are rejected: their image is a photo of the user's body.
 * The caller owns the returned object and must delete it if its own insert fails.
 */
export async function freezeOwnedManualLook(
  supabase: SupabaseClient,
  userId: string,
  lookId: string,
): Promise<{ snapshot: LookSnapshot; imagePath: string }> {
  const { data, error } = await supabase
    .from("saved_looks")
    .select("origin,render_path,preview_path,stylist_title,saved_look_items(item_snapshot,position,role)")
    .eq("user_id", userId)
    .eq("id", lookId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the Look: ${error.message}`);
  if (!data) throw new LookSnapshotError("Look not found.", 404);
  if (data.origin !== "manual" || data.render_path) throw new LookSnapshotError("Only Manual Outfits can be shared.", 409);
  if (!data.preview_path) throw new LookSnapshotError("Open this outfit in Studio and choose Update Look to create its preview first.", 409);

  // preview_path is client-writable and only prefix-checked in the database. Storage URLs
  // resolve "..", so anything but a file directly in the owner's folder could copy another user's object.
  const previewPath = data.preview_path as string;
  if (!new RegExp(`^${userId}/[\\w-]+\\.webp$`).test(previewPath)) throw new LookSnapshotError("This outfit's preview can't be shared. Choose Update Look in Studio to recreate it.", 409);

  const imagePath = `${userId}/${randomUUID()}.webp`;
  await uploadToStorage("shared-previews", imagePath, await downloadFromStorage("look-previews", previewPath), "image/webp");
  return {
    snapshot: buildLookSnapshot({
      stylist_title: data.stylist_title as string | null,
      saved_look_items: data.saved_look_items as unknown as SavedLookItemRow[] | null,
    }),
    imagePath,
  };
}

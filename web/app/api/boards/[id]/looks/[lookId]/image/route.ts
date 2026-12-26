import { NextRequest } from "next/server";
import { boardErrorFromDatabase, parseId } from "@/lib/boards";
import { boardsApiError, PRIVATE_HEADERS, requireBoardRole } from "@/lib/boards-server";
import { downloadFromStorage } from "@/lib/storage";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

/** Streams the bytes instead of signing a URL, so removing a member cuts off images at once. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string; lookId: string }> }) {
  try {
    const { supabase, user } = await requirePermanentStudioUser();
    const { id, lookId } = await params;
    const boardId = parseId(id);
    const boardLookId = parseId(lookId);
    await requireBoardRole(supabase, user.id, boardId);
    const { data, error } = await createAdminClient()
      .from("board_looks")
      .select("image_path")
      .eq("id", boardLookId)
      .eq("board_id", boardId)
      .maybeSingle();
    if (error || !data) throw boardErrorFromDatabase(error?.message ?? "board_look_not_found");
    const image = await downloadFromStorage("shared-previews", data.image_path as string);
    return new Response(new Uint8Array(image), { headers: { ...PRIVATE_HEADERS, "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    return boardsApiError(error);
  }
}

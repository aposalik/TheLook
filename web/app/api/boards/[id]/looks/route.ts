import { NextRequest } from "next/server";
import { boardErrorFromDatabase, canAddLooks, parseId } from "@/lib/boards";
import { boardsApiError, boardsJson, callBoardFunction, discardPreviews, readBody, requireBoardRole } from "@/lib/boards-server";
import { freezeOwnedManualLook } from "@/lib/look-snapshot-server";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { supabase, user } = await requirePermanentStudioUser();
    const boardId = parseId((await params).id);
    const lookId = parseId((await readBody(request)).lookId);
    // add_board_look checks this again; here it only avoids copying an image for nothing.
    if (!canAddLooks(await requireBoardRole(supabase, user.id, boardId))) throw boardErrorFromDatabase("board_forbidden");

    const { snapshot, imagePath } = await freezeOwnedManualLook(supabase, user.id, lookId);
    try {
      const id = await callBoardFunction<string>(createAdminClient(), "add_board_look", {
        p_actor_id: user.id,
        p_board_id: boardId,
        p_source_look_id: lookId,
        p_snapshot: snapshot,
        p_image_path: imagePath,
      });
      return boardsJson({ id }, 201);
    } catch (error) {
      await discardPreviews([imagePath]);
      throw error;
    }
  } catch (error) {
    return boardsApiError(error);
  }
}

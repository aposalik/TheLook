import { NextRequest } from "next/server";
import { parseId } from "@/lib/boards";
import { boardsApiError, boardsJson, callBoardFunction, discardPreviews } from "@/lib/boards-server";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string; lookId: string }> }) {
  try {
    const { user } = await requirePermanentStudioUser();
    const { id, lookId } = await params;
    const imagePath = await callBoardFunction<string>(createAdminClient(), "delete_board_look", {
      p_actor_id: user.id,
      p_board_id: parseId(id),
      p_board_look_id: parseId(lookId),
    });
    await discardPreviews([imagePath]);
    return boardsJson({ ok: true });
  } catch (error) {
    return boardsApiError(error);
  }
}

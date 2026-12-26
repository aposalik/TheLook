import { NextRequest } from "next/server";
import { parseId } from "@/lib/boards";
import { boardsApiError, boardsJson, callBoardFunction } from "@/lib/boards-server";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";

export const runtime = "nodejs";

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string; lookId: string; commentId: string }> }) {
  try {
    const { supabase } = await requirePermanentStudioUser();
    const { id, commentId } = await params;
    await callBoardFunction(supabase, "delete_board_comment", { p_board_id: parseId(id), p_comment_id: parseId(commentId) });
    return boardsJson({ ok: true });
  } catch (error) {
    return boardsApiError(error);
  }
}

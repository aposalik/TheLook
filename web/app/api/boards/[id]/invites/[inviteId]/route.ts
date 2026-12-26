import { NextRequest } from "next/server";
import { parseId } from "@/lib/boards";
import { boardsApiError, boardsJson, callBoardFunction } from "@/lib/boards-server";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";

export const runtime = "nodejs";

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string; inviteId: string }> }) {
  try {
    const { supabase } = await requirePermanentStudioUser();
    const { id, inviteId } = await params;
    await callBoardFunction(supabase, "revoke_board_invite", { p_board_id: parseId(id), p_invite_id: parseId(inviteId) });
    return boardsJson({ ok: true });
  } catch (error) {
    return boardsApiError(error);
  }
}

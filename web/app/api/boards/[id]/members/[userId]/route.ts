import { NextRequest } from "next/server";
import { parseId, parseInviteRole } from "@/lib/boards";
import { boardsApiError, boardsJson, callBoardFunction, readBody } from "@/lib/boards-server";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string; userId: string }> };

export async function PATCH(request: NextRequest, { params }: Context) {
  try {
    const { supabase } = await requirePermanentStudioUser();
    const { id, userId } = await params;
    const { role } = await readBody(request);
    await callBoardFunction(supabase, "set_board_member_role", { p_board_id: parseId(id), p_user_id: parseId(userId), p_role: parseInviteRole(role) });
    return boardsJson({ ok: true });
  } catch (error) {
    return boardsApiError(error);
  }
}

/** The owner removes someone, or a member leaves by removing themselves. */
export async function DELETE(_request: NextRequest, { params }: Context) {
  try {
    const { supabase } = await requirePermanentStudioUser();
    const { id, userId } = await params;
    await callBoardFunction(supabase, "remove_board_member", { p_board_id: parseId(id), p_user_id: parseId(userId) });
    return boardsJson({ ok: true });
  } catch (error) {
    return boardsApiError(error);
  }
}

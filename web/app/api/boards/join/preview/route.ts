import { NextRequest } from "next/server";
import { boardErrorFromDatabase, parseInviteToken, type InvitePreview, type InviteRole } from "@/lib/boards";
import { boardsApiError, boardsJson, callBoardFunction, readBody } from "@/lib/boards-server";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";

export const runtime = "nodejs";

type PreviewRow = { board_title: string; inviter_name: string; role: InviteRole; joined_board_id: string | null };

/** POST keeps the token out of the URL; this changes nothing. */
export async function POST(request: NextRequest) {
  try {
    const { supabase } = await requirePermanentStudioUser();
    const { token } = await readBody(request);
    const [row] = await callBoardFunction<PreviewRow[]>(supabase, "preview_board_invite", { p_token: parseInviteToken(token) });
    if (!row) throw boardErrorFromDatabase("invite_invalid");
    const preview: InvitePreview = { boardTitle: row.board_title, inviterName: row.inviter_name, role: row.role, joinedBoardId: row.joined_board_id };
    return boardsJson({ preview });
  } catch (error) {
    return boardsApiError(error);
  }
}

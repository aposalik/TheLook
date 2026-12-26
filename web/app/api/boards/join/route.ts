import { NextRequest } from "next/server";
import { parseDisplayName, parseInviteToken } from "@/lib/boards";
import { boardsApiError, boardsJson, callBoardFunction, readBody } from "@/lib/boards-server";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { supabase } = await requirePermanentStudioUser();
    const body = await readBody(request);
    const boardId = await callBoardFunction<string>(supabase, "accept_board_invite", {
      p_token: parseInviteToken(body.token),
      p_display_name: parseDisplayName(body.displayName),
    });
    return boardsJson({ boardId });
  } catch (error) {
    return boardsApiError(error);
  }
}

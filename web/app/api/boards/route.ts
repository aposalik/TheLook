import { NextRequest } from "next/server";
import { boardErrorFromDatabase, parseBoardDetails, parseDisplayName, type BoardRole, type BoardSummary } from "@/lib/boards";
import { boardsApiError, boardsJson, callBoardFunction, readBody } from "@/lib/boards-server";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";

export const runtime = "nodejs";

type MembershipRow = {
  role: BoardRole;
  display_name: string;
  boards: { id: string; title: string; description: string; updated_at: string; board_members: unknown[]; board_looks: unknown[] };
};

export async function GET() {
  try {
    const { supabase, user } = await requirePermanentStudioUser();
    const { data, error } = await supabase
      .from("board_members")
      .select("role,display_name,boards(id,title,description,updated_at,board_members(user_id),board_looks(id))")
      .eq("user_id", user.id);
    if (error) throw boardErrorFromDatabase(error.message);
    const boards: BoardSummary[] = ((data ?? []) as unknown as MembershipRow[])
      .map(({ role, display_name, boards: board }) => ({
        id: board.id,
        title: board.title,
        description: board.description,
        role,
        displayName: display_name,
        memberCount: board.board_members.length,
        lookCount: board.board_looks.length,
        updatedAt: board.updated_at,
      }))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    return boardsJson({ boards });
  } catch (error) {
    return boardsApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase } = await requirePermanentStudioUser();
    const body = await readBody(request);
    const { title, description } = parseBoardDetails(body);
    const id = await callBoardFunction<string>(supabase, "create_board", {
      p_title: title,
      p_description: description,
      p_display_name: parseDisplayName(body.displayName),
    });
    return boardsJson({ id }, 201);
  } catch (error) {
    return boardsApiError(error);
  }
}

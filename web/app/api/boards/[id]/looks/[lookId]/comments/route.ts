import { NextRequest } from "next/server";
import { boardErrorFromDatabase, parseComment, parseId, type BoardComment } from "@/lib/boards";
import { boardsApiError, boardsJson, callBoardFunction, readBody } from "@/lib/boards-server";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string; lookId: string }> };
type CommentRow = { id: string; author_id: string; body: string; created_at: string };

export async function GET(_request: NextRequest, { params }: Context) {
  try {
    const { supabase } = await requirePermanentStudioUser();
    const { id, lookId } = await params;
    const { data, error } = await supabase
      .from("board_looks")
      .select("id,board_comments(id,author_id,body,created_at)")
      .eq("id", parseId(lookId))
      .eq("board_id", parseId(id))
      .maybeSingle();
    if (error || !data) throw boardErrorFromDatabase(error?.message ?? "board_look_not_found");
    const comments: BoardComment[] = (data.board_comments as CommentRow[])
      .map((row) => ({ id: row.id, authorId: row.author_id, body: row.body, createdAt: row.created_at }))
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    return boardsJson({ comments });
  } catch (error) {
    return boardsApiError(error);
  }
}

export async function POST(request: NextRequest, { params }: Context) {
  try {
    const { supabase } = await requirePermanentStudioUser();
    const { id, lookId } = await params;
    const { body } = await readBody(request);
    const commentId = await callBoardFunction<string>(supabase, "add_board_comment", {
      p_board_id: parseId(id),
      p_board_look_id: parseId(lookId),
      p_body: parseComment(body),
    });
    return boardsJson({ id: commentId }, 201);
  } catch (error) {
    return boardsApiError(error);
  }
}

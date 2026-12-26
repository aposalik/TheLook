import "server-only";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BoardError, boardErrorFromDatabase, type BoardRole } from "./boards";
import { LookSnapshotError } from "./look-snapshot-server";
import { deleteFromStorage } from "./storage";
import { StudioAuthError } from "./studio/server-auth";

export const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };

export const boardsJson = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: PRIVATE_HEADERS });

export function boardsApiError(error: unknown): NextResponse {
  if (error instanceof StudioAuthError) {
    return boardsJson({ error: error.status === 401 ? error.message : "Boards need a permanent account." }, error.status);
  }
  if (error instanceof BoardError || error instanceof LookSnapshotError) return boardsJson({ error: error.message }, error.status);
  if (error instanceof SyntaxError) return boardsJson({ error: "Invalid JSON body." }, 400);
  return boardsJson({ error: "Something went wrong with this board. Please try again." }, 500);
}

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json();
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new BoardError("Invalid JSON body.", 400);
  return body as Record<string, unknown>;
}

export async function callBoardFunction<T = null>(client: SupabaseClient, name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await client.rpc(name, args);
  if (error) throw boardErrorFromDatabase(error.message);
  return data as T;
}

/** The caller's role, or a 404 that does not reveal whether the board exists. */
export async function requireBoardRole(supabase: SupabaseClient, userId: string, boardId: string): Promise<BoardRole> {
  const { data, error } = await supabase.from("board_members").select("role").eq("board_id", boardId).eq("user_id", userId).maybeSingle();
  if (error || !data) throw boardErrorFromDatabase(error?.message ?? "board_not_found");
  return data.role as BoardRole;
}

/** Best effort: no row points at these any more, so a leftover object is unreachable. */
export async function discardPreviews(paths: string[]): Promise<void> {
  if (paths.length) await deleteFromStorage("shared-previews", paths).catch(() => {});
}

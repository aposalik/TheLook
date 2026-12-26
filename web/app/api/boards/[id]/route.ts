import { NextRequest } from "next/server";
import { boardErrorFromDatabase, isInviteOpen, parseBoardDetails, parseId, type BoardDetail, type BoardRole, type InviteRole } from "@/lib/boards";
import { boardsApiError, boardsJson, callBoardFunction, discardPreviews, readBody } from "@/lib/boards-server";
import type { LookSnapshot } from "@/lib/look-snapshot";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

type BoardRow = {
  id: string;
  title: string;
  description: string;
  board_members: Array<{ user_id: string; role: BoardRole; display_name: string; joined_at: string }>;
  board_looks: Array<{ id: string; added_by: string; snapshot: LookSnapshot; created_at: string }>;
  board_invites: Array<{ id: string; role: InviteRole; expires_at: string; max_uses: number; uses: number; revoked_at: string | null }>;
};

export async function GET(_request: NextRequest, { params }: Context) {
  try {
    const { supabase, user } = await requirePermanentStudioUser();
    const { data, error } = await supabase
      .from("boards")
      .select("id,title,description,board_members(user_id,role,display_name,joined_at),board_looks(id,added_by,snapshot,created_at),board_invites(id,role,expires_at,max_uses,uses,revoked_at)")
      .eq("id", parseId((await params).id))
      .maybeSingle();
    if (error) throw boardErrorFromDatabase(error.message);
    const row = data as unknown as BoardRow | null;
    const me = row?.board_members.find((member) => member.user_id === user.id);
    if (!row || !me) throw boardErrorFromDatabase("board_not_found");

    const now = Date.now();
    const board: BoardDetail = {
      id: row.id,
      title: row.title,
      description: row.description,
      role: me.role,
      userId: user.id,
      members: row.board_members
        .sort((a, b) => Number(b.role === "owner") - Number(a.role === "owner") || Date.parse(a.joined_at) - Date.parse(b.joined_at))
        .map((member) => ({ userId: member.user_id, role: member.role, displayName: member.display_name })),
      looks: row.board_looks
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
        .map((look) => ({ id: look.id, addedBy: look.added_by, snapshot: look.snapshot, createdAt: look.created_at })),
      invites: row.board_invites
        .filter((invite) => isInviteOpen({ revokedAt: invite.revoked_at, expiresAt: invite.expires_at, uses: invite.uses, maxUses: invite.max_uses }, now))
        .map((invite) => ({ id: invite.id, role: invite.role, expiresAt: invite.expires_at, maxUses: invite.max_uses, uses: invite.uses })),
    };
    return boardsJson({ board });
  } catch (error) {
    return boardsApiError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: Context) {
  try {
    const { supabase } = await requirePermanentStudioUser();
    const id = parseId((await params).id);
    const { title, description } = parseBoardDetails(await readBody(request));
    await callBoardFunction(supabase, "update_board", { p_board_id: id, p_title: title, p_description: description });
    return boardsJson({ ok: true });
  } catch (error) {
    return boardsApiError(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: Context) {
  try {
    const { user } = await requirePermanentStudioUser();
    const id = parseId((await params).id);
    const imagePaths = await callBoardFunction<string[]>(createAdminClient(), "delete_board", { p_actor_id: user.id, p_board_id: id });
    await discardPreviews(imagePaths);
    return boardsJson({ ok: true });
  } catch (error) {
    return boardsApiError(error);
  }
}

import { createHash, randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { parseId, parseInviteOptions } from "@/lib/boards";
import { boardsApiError, boardsJson, callBoardFunction, readBody } from "@/lib/boards-server";
import { requirePermanentStudioUser } from "@/lib/studio/server-auth";

export const runtime = "nodejs";

/** The token is returned here once; only its hash is stored. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { supabase } = await requirePermanentStudioUser();
    const id = parseId((await params).id);
    const { role, expiresInDays, maxUses } = parseInviteOptions(await readBody(request));
    const token = randomBytes(32).toString("base64url");
    await callBoardFunction<string>(supabase, "create_board_invite", {
      p_board_id: id,
      p_token_hash: createHash("sha256").update(token).digest("hex"),
      p_role: role,
      p_expires_in_days: expiresInDays,
      p_max_uses: maxUses,
    });
    return boardsJson({ token }, 201);
  } catch (error) {
    return boardsApiError(error);
  }
}

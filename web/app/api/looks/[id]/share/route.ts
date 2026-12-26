import { NextResponse, type NextRequest } from "next/server";
import { parseShareRequest } from "@/lib/look-share";
import { createShare, getShareStatus, LookShareError, stopShare, updateShare } from "@/lib/look-share-server";
import { LookSnapshotError } from "@/lib/look-snapshot-server";
import { requirePermanentStudioUser, StudioAuthError } from "@/lib/studio/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const respond = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: PRIVATE_HEADERS });

function shareApiError(error: unknown): NextResponse {
  if (error instanceof StudioAuthError) {
    return respond({ error: error.status === 403 ? "Sharing needs a free account. Guest outfits can't be shared." : error.message }, error.status);
  }
  if (error instanceof LookShareError || error instanceof LookSnapshotError) return respond({ error: error.message }, error.status);
  if (error instanceof SyntaxError) return respond({ error: "Invalid JSON body." }, 400);
  console.error("Look share request failed:", error instanceof Error ? error.message : "unknown error");
  return respond({ error: "Sharing isn't available right now. Please try again." }, 500);
}

async function authorize({ params }: RouteContext) {
  const { id } = await params;
  const { supabase, user } = await requirePermanentStudioUser();
  if (!UUID_RE.test(id)) throw new LookShareError("Look not found.", 404);
  return [supabase, user.id, id] as const;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    return respond({ share: await getShareStatus(...await authorize(context)) });
  } catch (error) { return shareApiError(error); }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const owner = await authorize(context);
    const body = parseShareRequest(await request.json());
    if (!body) return respond({ error: "Choose 7 days, 30 days or no expiry." }, 400);
    const { share, token } = await createShare(...owner, body.expiry ?? "never");
    return respond({ share, path: `/l/${token}` }, 201);
  } catch (error) { return shareApiError(error); }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const owner = await authorize(context);
    const body = parseShareRequest(await request.json());
    if (!body || (!body.refresh && !body.expiry)) return respond({ error: "Choose a new expiry or update the shared version." }, 400);
    return respond({ share: await updateShare(...owner, body) });
  } catch (error) { return shareApiError(error); }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    await stopShare(...await authorize(context));
    return respond({ share: null });
  } catch (error) { return shareApiError(error); }
}

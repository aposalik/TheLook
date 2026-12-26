import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LookSnapshot } from "./look-snapshot";
import { freezeOwnedManualLook } from "./look-snapshot-server";
import {
  createShareToken, hashShareToken, isShareLive, isShareToken, shareExpiresAt, toShareStatus,
  type ShareExpiry, type ShareStatus,
} from "./look-share";
import { hashIp, trustedIp } from "./quota";
import { deleteFromStorage } from "./storage";
import { createAdminClient } from "./supabase/admin";

const REQUESTS_PER_MINUTE = 120;
const STATUS_COLUMNS = "created_at,expires_at";

export class LookShareError extends Error {
  constructor(message: string, readonly status: 404 | 409) {
    super(message);
    this.name = "LookShareError";
  }
}

// ---------------------------------------------------------------------------
// Public side
// ---------------------------------------------------------------------------

/** The only way a visitor reaches a share. Null covers malformed, unknown, expired, revoked and deleted alike. */
export async function findLiveShare(token: string): Promise<{ snapshot: LookSnapshot; imagePath: string } | null> {
  if (!isShareToken(token)) return null;
  const { data, error } = await createAdminClient()
    .from("look_shares")
    .select("snapshot,image_path,expires_at,revoked_at")
    .eq("token_hash", hashShareToken(token))
    .maybeSingle();
  if (error) throw new Error("Could not load the shared outfit.");
  if (!data || !isShareLive(data as { revoked_at: string | null; expires_at: string | null })) return null;
  return { snapshot: data.snapshot as LookSnapshot, imagePath: data.image_path as string };
}

/** Fails open: the token is the protection, so a broken limiter must not take public links down. */
export async function withinShareRateLimit(headers: { get(name: string): string | null }): Promise<boolean> {
  try {
    const { data, error } = await createAdminClient().rpc("hit_share_rate_limit", {
      p_ip_hash: hashIp(trustedIp({ headers })),
      p_limit: REQUESTS_PER_MINUTE,
    });
    if (error) throw new Error(`database error ${error.code || "unreachable"}`);
    return data !== false;
  } catch (error) {
    console.error("Share rate limiter skipped:", error instanceof Error ? error.message : "unknown error");
    return true;
  }
}

// ---------------------------------------------------------------------------
// Owner side. Every function proves ownership with the user's own client before
// the service role writes.
// ---------------------------------------------------------------------------

async function assertOwnedLook(supabase: SupabaseClient, userId: string, lookId: string): Promise<void> {
  const { data, error } = await supabase.from("saved_looks").select("id").eq("user_id", userId).eq("id", lookId).maybeSingle();
  if (error) throw new Error(`Could not verify the Look: ${error.message}`);
  if (!data) throw new LookShareError("Look not found.", 404);
}

async function discardImage(path: string): Promise<void> {
  await deleteFromStorage("shared-previews", path).catch(() => {
    console.error("A superseded shared preview could not be deleted.");
  });
}

const activeShare = (userId: string, lookId: string) =>
  createAdminClient().from("look_shares").select("id,image_path").eq("user_id", userId).eq("look_id", lookId).is("revoked_at", null).maybeSingle();

type WriteResult = { data: unknown; error: { message: string } | null; status: number };

/** Settle a write that points a share at a newly frozen image, removing that image only if nothing can reference it. */
async function settleFrozenWrite(write: PromiseLike<WriteResult>, newImagePath: string): Promise<ShareStatus> {
  const { data, error, status } = await write;
  if (data) return toShareStatus(data as { created_at: string; expires_at: string | null });
  // A timeout or gateway error may hide a committed write. An orphaned private
  // image is harmless; a live link without its image is not.
  if (!error || (status >= 400 && status < 500)) await discardImage(newImagePath);
  if (error && status !== 409) throw new Error(`Could not save the share: ${error.message}`);
  throw new LookShareError("This outfit or its link just changed. Check it and try again.", 409);
}

export async function getShareStatus(supabase: SupabaseClient, userId: string, lookId: string): Promise<ShareStatus | null> {
  await assertOwnedLook(supabase, userId, lookId);
  const { data, error } = await supabase
    .from("look_shares").select(STATUS_COLUMNS).eq("user_id", userId).eq("look_id", lookId).is("revoked_at", null).maybeSingle();
  if (error) throw new Error(`Could not load the share: ${error.message}`);
  return data ? toShareStatus(data as { created_at: string; expires_at: string | null }) : null;
}

/** Create a link, or replace the active one. Swapping the token hash in place kills the old link in the same write. */
export async function createShare(
  supabase: SupabaseClient, userId: string, lookId: string, expiry: ShareExpiry,
): Promise<{ share: ShareStatus; token: string }> {
  await assertOwnedLook(supabase, userId, lookId);
  const { data: active, error } = await activeShare(userId, lookId);
  if (error) throw new Error(`Could not load the share: ${error.message}`);

  const { snapshot, imagePath } = await freezeOwnedManualLook(supabase, userId, lookId);
  const token = createShareToken();
  const values = { token_hash: hashShareToken(token), snapshot, image_path: imagePath, expires_at: shareExpiresAt(expiry) };
  const shares = createAdminClient().from("look_shares");
  const share = await settleFrozenWrite(
    active
      ? shares.update({ ...values, created_at: new Date().toISOString() })
        .eq("id", active.id).eq("image_path", active.image_path).is("revoked_at", null).select(STATUS_COLUMNS).maybeSingle()
      : shares.insert({ ...values, user_id: userId, look_id: lookId }).select(STATUS_COLUMNS).maybeSingle(),
    imagePath,
  );
  if (active) await discardImage(active.image_path as string);
  return { share, token };
}

/** Re-freeze the shared version and/or change expiry. The link stays the same. */
export async function updateShare(
  supabase: SupabaseClient, userId: string, lookId: string, change: { expiry?: ShareExpiry; refresh: boolean },
): Promise<ShareStatus> {
  await assertOwnedLook(supabase, userId, lookId);
  const { data: active, error } = await activeShare(userId, lookId);
  if (error) throw new Error(`Could not load the share: ${error.message}`);
  if (!active) throw new LookShareError("This outfit is not being shared.", 404);

  const expiryChange = change.expiry ? { expires_at: shareExpiresAt(change.expiry) } : {};
  const update = (values: Record<string, unknown>) =>
    createAdminClient().from("look_shares").update(values).eq("id", active.id).is("revoked_at", null);

  if (!change.refresh) {
    const { data, error: updateError } = await update(expiryChange).select(STATUS_COLUMNS).maybeSingle();
    if (updateError) throw new Error(`Could not update the share: ${updateError.message}`);
    if (!data) throw new LookShareError("This outfit is not being shared.", 404);
    return toShareStatus(data as { created_at: string; expires_at: string | null });
  }

  const { snapshot, imagePath } = await freezeOwnedManualLook(supabase, userId, lookId);
  const share = await settleFrozenWrite(
    update({ ...expiryChange, snapshot, image_path: imagePath }).eq("image_path", active.image_path).select(STATUS_COLUMNS).maybeSingle(),
    imagePath,
  );
  await discardImage(active.image_path as string);
  return share;
}

/** Revoke first, then clean up: a storage failure can leave an orphan but never a working link. */
export async function stopShare(supabase: SupabaseClient, userId: string, lookId: string): Promise<void> {
  await assertOwnedLook(supabase, userId, lookId);
  const { data, error } = await createAdminClient()
    .from("look_shares").update({ revoked_at: new Date().toISOString() })
    .eq("user_id", userId).eq("look_id", lookId).is("revoked_at", null).select("image_path");
  if (error) throw new Error(`Could not stop sharing: ${error.message}`);
  await Promise.all((data ?? []).map((row) => discardImage(row.image_path as string)));
}

/**
 * Every stored image for a Look the caller has already verified. Includes revoked
 * shares, so an image whose earlier cleanup failed goes when the Look does.
 */
export async function sharedImagePaths(userId: string, lookId: string): Promise<string[]> {
  const { data, error } = await createAdminClient().from("look_shares").select("image_path").eq("user_id", userId).eq("look_id", lookId);
  if (error) throw new Error(`Could not load shared images: ${error.message}`);
  return (data ?? []).map((row) => row.image_path as string);
}

export const discardSharedImages = (paths: string[]) => Promise.all(paths.map(discardImage));

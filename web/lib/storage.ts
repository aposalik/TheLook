/**
 * Server-side Supabase Storage helpers.
 * Uses the service-role key so it can write to any user's private folder.
 * Never expose this module to the browser.
 */
import { createClient } from "@supabase/supabase-js";
import { isSafeStoragePath } from "./storage-path";

export type StorageBucket = "avatars" | "wardrobe" | "renders" | "look-previews" | "shared-previews";

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase service-role key is not configured.");
  return createClient(url, key, { auth: { persistSession: false } });
}

function assertSafePath(path: string) {
  if (!isSafeStoragePath(path)) throw new Error("Unsafe storage path.");
}

async function withStorageRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < attempts) {
        await new Promise((r) => setTimeout(r, 300 * i));
      }
    }
  }
  throw lastErr;
}

/** Upload bytes to a private bucket. Overwrites if the path already exists. */
export async function uploadToStorage(
  bucket: StorageBucket,
  path: string,
  data: Buffer,
  contentType: string,
): Promise<void> {
  assertSafePath(path);
  await withStorageRetry(async () => {
    const supabase = serviceClient();
    const { error } = await supabase.storage.from(bucket).upload(path, data, {
      contentType,
      upsert: true,
    });
    if (error) throw new Error(`Storage upload failed (${bucket}/${path}): ${error.message}`);
  });
}

/** Generate a signed URL valid for the given number of seconds (default 1 hour). */
export async function signedUrl(
  bucket: StorageBucket,
  path: string,
  expiresIn = 3600,
): Promise<string> {
  assertSafePath(path);
  return withStorageRetry(async () => {
    const supabase = serviceClient();
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
    if (error || !data?.signedUrl) throw new Error(`Could not sign URL (${bucket}/${path}): ${error?.message}`);
    return data.signedUrl;
  });
}

/** Generate signed URLs in one Storage request. Missing objects are omitted. */
export async function signedUrls(
  bucket: StorageBucket,
  paths: string[],
  expiresIn = 3600,
): Promise<Map<string, string>> {
  const safePaths = paths.filter(isSafeStoragePath);
  if (safePaths.length === 0) return new Map();
  return withStorageRetry(async () => {
    const supabase = serviceClient();
    const { data, error } = await supabase.storage.from(bucket).createSignedUrls(safePaths, expiresIn);
    if (error || !data) throw new Error(`Could not batch-sign URLs (${bucket}): ${error?.message}`);
    return new Map(
      data.flatMap((entry) => entry.path && entry.signedUrl ? [[entry.path, entry.signedUrl] as const] : []),
    );
  });
}

/** Delete one or more objects from a private bucket. Silently ignores not-found. */
export async function deleteFromStorage(
  bucket: StorageBucket,
  path: string | string[],
): Promise<void> {
  const paths = [path].flat();
  paths.forEach(assertSafePath);
  await withStorageRetry(async () => {
    const supabase = serviceClient();
    const { error } = await supabase.storage.from(bucket).remove(paths);
    if (error) throw new Error(`Storage delete failed (${bucket}/${path}): ${error.message}`);
  });
}

/** Read an object's bytes from a private bucket. */
export async function downloadFromStorage(bucket: StorageBucket, path: string): Promise<Buffer> {
  assertSafePath(path);
  return withStorageRetry(async () => {
    const supabase = serviceClient();
    const { data, error } = await supabase.storage.from(bucket).download(path);
    if (error || !data) throw new Error(`Storage download failed (${bucket}/${path}): ${error?.message}`);
    return Buffer.from(await data.arrayBuffer());
  });
}

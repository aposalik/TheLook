const SEGMENT_RE = /^[\w-][\w.-]*$/;

/**
 * supabase-js puts object paths into request URLs, where ".." is resolved before the
 * service-role request is sent. Only plain "folder/file.ext" segments may reach it.
 */
export function isSafeStoragePath(path: string): boolean {
  const segments = path.split("/");
  return segments.length > 1 && segments.every((segment) => SEGMENT_RE.test(segment));
}

// The database only accepts these paths (see foundation.sql), so a file can be found by its owner and id.
export const garmentPath = (userId: string, itemId: string) => `${userId}/${itemId}.png`;
export const avatarPath = (userId: string, avatarId: string) => `${userId}/${avatarId}.jpg`;

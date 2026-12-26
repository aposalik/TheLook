const SEGMENT_RE = /^[\w-][\w.-]*$/;

/**
 * supabase-js puts object paths into request URLs, where ".." is resolved before the
 * service-role request is sent. Only plain "folder/file.ext" segments may reach it.
 */
export function isSafeStoragePath(path: string): boolean {
  const segments = path.split("/");
  return segments.length > 1 && segments.every((segment) => SEGMENT_RE.test(segment));
}

export const AVATAR_FEED_PAGE_SIZE = 24;
export const AVATAR_FEED_MAX_PAGE_SIZE = 72;
export const AVATAR_FEED_COLUMNS = "id,storage_path,created_at";

export type AvatarFeedRow = {
  id: string;
  storage_path: string;
  created_at: string;
};

export type AvatarFeedItem = {
  id: string;
  url: string;
  storagePath?: string;
  isCutout?: boolean;
};

export type AvatarFeedPage = {
  items: AvatarFeedItem[];
  offset: number;
  nextOffset: number | null;
  hasMore: boolean;
};

export type AvatarFeedQuery = {
  offset: number;
  limit: number;
};

function boundedInteger(value: string | null, fallback: number, minimum: number, maximum: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(maximum, Math.max(minimum, parsed));
}

export function parseAvatarFeedQuery(params: URLSearchParams): AvatarFeedQuery {
  return {
    offset: boundedInteger(params.get("offset"), 0, 0, 100_000),
    limit: boundedInteger(params.get("limit"), AVATAR_FEED_PAGE_SIZE, 1, AVATAR_FEED_MAX_PAGE_SIZE),
  };
}

export function avatarFeedRowToItem(row: AvatarFeedRow, signedUrl: string): AvatarFeedItem {
  return {
    id: row.id,
    storagePath: row.storage_path,
    url: signedUrl,
  };
}

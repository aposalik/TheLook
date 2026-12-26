import type { AvatarFeedItem } from "./avatar-feed";

export const AVATAR_FEED_CACHE_VERSION = 1;
export const AVATAR_FEED_FRESH_MS = 5 * 60 * 1000;
export const AVATAR_FEED_CACHE_PREFIX = "thelook_avatar_feed:v1:";

export type AvatarFeedCacheRecord = {
  version: typeof AVATAR_FEED_CACHE_VERSION;
  items: AvatarFeedItem[];
  nextOffset: number | null;
  hasMore: boolean;
  updatedAt: number;
};

export function avatarFeedCacheKey(userId: string): string {
  return `${AVATAR_FEED_CACHE_PREFIX}${userId}`;
}

export function isAvatarFeedFresh(record: Pick<AvatarFeedCacheRecord, "updatedAt">, now = Date.now()): boolean {
  return record.updatedAt > 0 && now - record.updatedAt < AVATAR_FEED_FRESH_MS;
}

export function mergeAvatarFeedItems(existing: AvatarFeedItem[], incoming: AvatarFeedItem[]): AvatarFeedItem[] {
  const incomingById = new Map(incoming.map((item) => [item.id, item]));
  const merged = existing.map((item) => {
    const next = incomingById.get(item.id);
    if (!next) return item;
    incomingById.delete(item.id);
    return { ...item, ...next, isCutout: next.isCutout ?? item.isCutout };
  });
  return [...merged, ...incomingById.values()];
}

export function parseAvatarFeedCache(raw: string | null): AvatarFeedCacheRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AvatarFeedCacheRecord>;
    if (parsed.version !== AVATAR_FEED_CACHE_VERSION || !Array.isArray(parsed.items)) return null;
    return {
      version: AVATAR_FEED_CACHE_VERSION,
      items: parsed.items.filter((item): item is AvatarFeedItem => Boolean(
        item && typeof item.id === "string" && typeof item.url === "string",
      )),
      nextOffset: typeof parsed.nextOffset === "number" ? parsed.nextOffset : null,
      hasMore: parsed.hasMore === true,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
    };
  } catch {
    return null;
  }
}

export function serializeAvatarFeedCache(record: AvatarFeedCacheRecord): string {
  return JSON.stringify(record);
}

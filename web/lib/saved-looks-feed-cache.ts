import type { SavedLookFeedItem } from "./saved-looks-feed";

export const SAVED_LOOKS_FEED_CACHE_VERSION = 1;
export const SAVED_LOOKS_FEED_FRESH_MS = 5 * 60 * 1000;
export const SAVED_LOOKS_FEED_CACHE_PREFIX = "thelook_saved_looks_feed:v1:";

export type SavedLooksFeedCacheRecord = {
  version: typeof SAVED_LOOKS_FEED_CACHE_VERSION;
  looks: SavedLookFeedItem[];
  nextOffset: number | null;
  hasMore: boolean;
  updatedAt: number;
};

export function savedLooksFeedCacheKey(userId: string): string {
  return `${SAVED_LOOKS_FEED_CACHE_PREFIX}${userId}`;
}

export function isSavedLooksFeedFresh(record: Pick<SavedLooksFeedCacheRecord, "updatedAt">, now = Date.now()): boolean {
  return record.updatedAt > 0 && now - record.updatedAt < SAVED_LOOKS_FEED_FRESH_MS;
}

export function mergeSavedLooks(existing: SavedLookFeedItem[], incoming: SavedLookFeedItem[], prepend = false): SavedLookFeedItem[] {
  const normalizedIncoming = Array.from(new Map(incoming.map((look) => [look.id, look])).values());
  if (prepend) {
    const incomingIds = new Set(normalizedIncoming.map((look) => look.id));
    return [...normalizedIncoming, ...existing.filter((look) => !incomingIds.has(look.id))];
  }
  const incomingById = new Map(normalizedIncoming.map((look) => [look.id, look]));
  const merged = existing.map((look) => incomingById.get(look.id) ?? look);
  const existingIds = new Set(existing.map((look) => look.id));
  return [...merged, ...normalizedIncoming.filter((look) => !existingIds.has(look.id))];
}

export function parseSavedLooksFeedCache(raw: string | null): SavedLooksFeedCacheRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SavedLooksFeedCacheRecord>;
    if (parsed.version !== SAVED_LOOKS_FEED_CACHE_VERSION || !Array.isArray(parsed.looks)) return null;
    return {
      version: SAVED_LOOKS_FEED_CACHE_VERSION,
      looks: parsed.looks.filter((look): look is SavedLookFeedItem => Boolean(
        look && typeof look.id === "string" && typeof look.image === "string" && Array.isArray(look.items),
      )),
      nextOffset: typeof parsed.nextOffset === "number" ? parsed.nextOffset : null,
      hasMore: parsed.hasMore === true,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
    };
  } catch {
    return null;
  }
}

export function serializeSavedLooksFeedCache(record: SavedLooksFeedCacheRecord): string {
  return JSON.stringify(record);
}

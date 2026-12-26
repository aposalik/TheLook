import type { Item } from "./recommend";

export const WARDROBE_FEED_CACHE_VERSION = 1;
export const WARDROBE_FEED_FRESH_MS = 5 * 60 * 1000;
export const WARDROBE_FEED_CACHE_PREFIX = "thelook_wardrobe_feed:v1:";

export type WardrobeFeedCacheRecord = {
  version: typeof WARDROBE_FEED_CACHE_VERSION;
  items: Item[];
  nextOffset: number | null;
  hasMore: boolean;
  updatedAt: number;
};

export function wardrobeFeedCacheKey(userId: string): string {
  return `${WARDROBE_FEED_CACHE_PREFIX}${userId}`;
}

export function isWardrobeFeedFresh(record: Pick<WardrobeFeedCacheRecord, "updatedAt">, now = Date.now()): boolean {
  return record.updatedAt > 0 && now - record.updatedAt < WARDROBE_FEED_FRESH_MS;
}

export function mergeWardrobeFeedItems(existing: Item[], incoming: Item[], prepend = false): Item[] {
  const normalizedIncoming = Array.from(new Map(incoming.map((item) => [item.id, item])).values());
  if (prepend) {
    const incomingIds = new Set(normalizedIncoming.map((item) => item.id));
    return [...normalizedIncoming, ...existing.filter((item) => !incomingIds.has(item.id))];
  }
  const incomingById = new Map(normalizedIncoming.map((item) => [item.id, item]));
  const merged = existing.map((item) => incomingById.get(item.id) ?? item);
  const existingIds = new Set(existing.map((item) => item.id));
  return [...merged, ...normalizedIncoming.filter((item) => !existingIds.has(item.id))];
}

export function parseWardrobeFeedCache(raw: string | null): WardrobeFeedCacheRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<WardrobeFeedCacheRecord>;
    if (parsed.version !== WARDROBE_FEED_CACHE_VERSION || !Array.isArray(parsed.items)) return null;
    return {
      version: WARDROBE_FEED_CACHE_VERSION,
      items: parsed.items.filter((item): item is Item => Boolean(item && typeof item.id === "string" && typeof item.image === "string")),
      nextOffset: typeof parsed.nextOffset === "number" ? parsed.nextOffset : null,
      hasMore: parsed.hasMore === true,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
    };
  } catch {
    return null;
  }
}

export function serializeWardrobeFeedCache(record: WardrobeFeedCacheRecord): string {
  return JSON.stringify(record);
}

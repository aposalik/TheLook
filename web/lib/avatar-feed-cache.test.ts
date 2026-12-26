import assert from "node:assert/strict";
import test from "node:test";
import {
  avatarFeedCacheKey,
  isAvatarFeedFresh,
  mergeAvatarFeedItems,
  parseAvatarFeedCache,
  serializeAvatarFeedCache,
  AVATAR_FEED_CACHE_VERSION,
  AVATAR_FEED_FRESH_MS,
  type AvatarFeedCacheRecord,
} from "./avatar-feed-cache";
import type { AvatarFeedItem } from "./avatar-feed";

function avatar(id: string, url = `https://example.test/${id}`): AvatarFeedItem {
  return { id, url, storagePath: `owner/${id}.jpg` };
}

test("merges avatar pages without duplicates and keeps cached cutout metadata", () => {
  const existing = { ...avatar("a", "old"), isCutout: true };
  assert.deepEqual(mergeAvatarFeedItems([existing, avatar("b")], [avatar("a", "new"), avatar("c")]), [
    { ...avatar("a", "new"), isCutout: true },
    avatar("b"),
    avatar("c"),
  ]);
});

test("round-trips a versioned owner cache and rejects malformed records", () => {
  const record: AvatarFeedCacheRecord = {
    version: AVATAR_FEED_CACHE_VERSION,
    items: [avatar("a")],
    nextOffset: 24,
    hasMore: true,
    updatedAt: 1000,
  };
  assert.equal(avatarFeedCacheKey("owner"), "thelook_avatar_feed:v1:owner");
  assert.deepEqual(parseAvatarFeedCache(serializeAvatarFeedCache(record)), record);
  assert.equal(parseAvatarFeedCache("not json"), null);
  assert.equal(parseAvatarFeedCache(JSON.stringify({ ...record, version: 0 })), null);
});

test("freshness uses the avatar SWR window boundary", () => {
  const now = 10_000_000;
  assert.equal(isAvatarFeedFresh({ updatedAt: now - AVATAR_FEED_FRESH_MS + 1 }, now), true);
  assert.equal(isAvatarFeedFresh({ updatedAt: now - AVATAR_FEED_FRESH_MS }, now), false);
  assert.equal(isAvatarFeedFresh({ updatedAt: 0 }, now), false);
});

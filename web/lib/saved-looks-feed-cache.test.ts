import assert from "node:assert/strict";
import test from "node:test";
import {
  isSavedLooksFeedFresh,
  mergeSavedLooks,
  parseSavedLooksFeedCache,
  savedLooksFeedCacheKey,
  serializeSavedLooksFeedCache,
  SAVED_LOOKS_FEED_CACHE_VERSION,
  SAVED_LOOKS_FEED_FRESH_MS,
  type SavedLooksFeedCacheRecord,
} from "./saved-looks-feed-cache";
import type { SavedLookFeedItem } from "./saved-looks-feed";

function look(id: string, image = `https://example.test/${id}`): SavedLookFeedItem {
  return {
    id,
    image,
    renderPath: `owner/${id}.jpg`,
    previewPath: null,
    outfitDocumentId: null,
    origin: "generated",
    formula: "custom",
    stylistTitle: null,
    cohesion: null,
    items: [],
    roles: [],
    hardValid: false,
    createdAt: 1,
  };
}

test("merges saved Look pages without duplicates and supports optimistic prepend", () => {
  assert.deepEqual(mergeSavedLooks([look("a", "old"), look("b")], [look("a", "new"), look("c")]), [
    look("a", "new"), look("b"), look("c"),
  ]);
  assert.deepEqual(mergeSavedLooks([look("a"), look("b")], [look("c"), look("a", "new")], true), [
    look("c"), look("a", "new"), look("b"),
  ]);
});

test("round-trips a versioned owner cache and rejects malformed records", () => {
  const record: SavedLooksFeedCacheRecord = {
    version: SAVED_LOOKS_FEED_CACHE_VERSION,
    looks: [look("a")],
    nextOffset: 24,
    hasMore: true,
    updatedAt: 1000,
  };
  assert.equal(savedLooksFeedCacheKey("owner"), "thelook_saved_looks_feed:v1:owner");
  assert.deepEqual(parseSavedLooksFeedCache(serializeSavedLooksFeedCache(record)), record);
  assert.equal(parseSavedLooksFeedCache("not json"), null);
  assert.equal(parseSavedLooksFeedCache(JSON.stringify({ ...record, version: 0 })), null);
});

test("freshness uses the saved Looks SWR window boundary", () => {
  const now = 10_000_000;
  assert.equal(isSavedLooksFeedFresh({ updatedAt: now - SAVED_LOOKS_FEED_FRESH_MS + 1 }, now), true);
  assert.equal(isSavedLooksFeedFresh({ updatedAt: now - SAVED_LOOKS_FEED_FRESH_MS }, now), false);
  assert.equal(isSavedLooksFeedFresh({ updatedAt: 0 }, now), false);
});

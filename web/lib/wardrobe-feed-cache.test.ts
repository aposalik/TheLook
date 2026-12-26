import assert from "node:assert/strict";
import test from "node:test";
import {
  isWardrobeFeedFresh,
  mergeWardrobeFeedItems,
  parseWardrobeFeedCache,
  serializeWardrobeFeedCache,
  WARDROBE_FEED_CACHE_VERSION,
  WARDROBE_FEED_FRESH_MS,
  type WardrobeFeedCacheRecord,
} from "./wardrobe-feed-cache";
import type { Item } from "./recommend";

function item(id: string, title = id): Item {
  return { id, title, slot: "top", color: "#000000", palette: "neutral", image: `https://example.test/${id}` };
}

test("merges pages without duplicate items and preserves stable order", () => {
  assert.deepEqual(
    mergeWardrobeFeedItems([item("a"), item("b")], [item("b", "new b"), item("c")]).map((entry) => entry.title),
    ["a", "new b", "c"],
  );
  assert.deepEqual(
    mergeWardrobeFeedItems([item("a"), item("b")], [item("b", "new b"), item("c")], true).map((entry) => entry.title),
    ["new b", "c", "a"],
  );
});

test("round-trips versioned persistent cache and rejects malformed records", () => {
  const record: WardrobeFeedCacheRecord = {
    version: WARDROBE_FEED_CACHE_VERSION,
    items: [item("a")],
    nextOffset: 36,
    hasMore: true,
    updatedAt: 1000,
  };
  assert.deepEqual(parseWardrobeFeedCache(serializeWardrobeFeedCache(record)), record);
  assert.equal(parseWardrobeFeedCache("not json"), null);
  assert.equal(parseWardrobeFeedCache(JSON.stringify({ ...record, version: 0 })), null);
});

test("freshness uses the SWR window boundary", () => {
  const now = 10_000_000;
  assert.equal(isWardrobeFeedFresh({ updatedAt: now - WARDROBE_FEED_FRESH_MS + 1 }, now), true);
  assert.equal(isWardrobeFeedFresh({ updatedAt: now - WARDROBE_FEED_FRESH_MS }, now), false);
  assert.equal(isWardrobeFeedFresh({ updatedAt: 0 }, now), false);
});

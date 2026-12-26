import assert from "node:assert/strict";
import test from "node:test";
import { parseWardrobeFeedQuery, wardrobeFeedRowToItem, WARDROBE_FEED_PAGE_SIZE } from "./wardrobe-feed";

test("bounds pagination and accepts supported feed filters", () => {
  const parsed = parseWardrobeFeedQuery(new URLSearchParams({
    offset: "72",
    limit: "999",
    category: "UPPER",
    search: "  linen,(shirt)  ",
  }));

  assert.deepEqual(parsed, {
    offset: 72,
    limit: 72,
    category: "upper",
    search: "linen shirt",
  });
  assert.equal(parseWardrobeFeedQuery(new URLSearchParams()).limit, WARDROBE_FEED_PAGE_SIZE);
  assert.equal(parseWardrobeFeedQuery(new URLSearchParams({ category: "invalid" })).category, null);
});

test("maps selective database rows to recommendation-compatible items", () => {
  const item = wardrobeFeedRowToItem({
    id: "10000000-0000-0000-0000-000000000001",
    storage_path: "owner/item.png",
    title: "Linen overshirt",
    category: "upper",
    subcategory: "overshirt",
    layer: "mid",
    dominant_color: "#AABBCC",
    palette: "cool",
    color_role: "neutral",
    fit: "relaxed",
    formality: 2,
    styles: ["minimal", "slot:top", "slot:outerwear"],
    seasons: ["spring"],
    material: "linen",
    description: "Light layer",
    semantics: { canWearOpen: true },
    created_at: "2026-11-29T12:00:00.000Z",
  }, "https://storage.example/signed");

  assert.equal(item.image, "https://storage.example/signed");
  assert.deepEqual(item.slots, ["top", "outerwear"]);
  assert.deepEqual(item.styles, ["minimal"]);
  assert.equal(item.source, "user");
  assert.equal(item.semantics?.canWearOpen, true);
});

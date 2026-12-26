import assert from "node:assert/strict";
import test from "node:test";
import type { Item } from "./recommend";
import { buildLookSnapshot } from "./look-snapshot";

test("snapshots keep only allowlisted fields in wearing order", () => {
  const item = { id: "private-id", slot: "top", title: "Navy tee", color: "#112233", palette: "cool", image: "https://signed.example/x", category: "upper", description: "private", source_url: "https://shop.example" } as unknown as Item;
  const snapshot = buildLookSnapshot({
    stylist_title: "  Weekend  ",
    saved_look_items: [
      { item_snapshot: { ...item, title: "Jeans", color: "red;}", category: "bottom" }, position: 1, role: "bottom" },
      { item_snapshot: item, position: 0, role: "base" },
    ],
  });
  assert.deepEqual(snapshot, {
    version: 1,
    title: "Weekend",
    items: [
      { title: "Navy tee", category: "upper", role: "base", color: "#112233" },
      { title: "Jeans", category: "bottom", role: "bottom", color: null },
    ],
  });
});

test("incomplete Looks still produce a displayable snapshot", () => {
  assert.deepEqual(buildLookSnapshot({ stylist_title: null, saved_look_items: null }), { version: 1, title: "Untitled outfit", items: [] });
});

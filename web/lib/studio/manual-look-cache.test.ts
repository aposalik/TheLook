import assert from "node:assert/strict";
import test from "node:test";
import type { Item } from "../recommend";
import { createStudioDocumentFromLook } from "./document";
import { manualLookCacheItem } from "./manual-look-cache";

const shirt: Item = {
  id: "catalog-shirt",
  slot: "top",
  title: "Blue shirt",
  color: "#557799",
  palette: "cool",
  image: "/shirt.png",
  category: "upper",
  layer: "base",
  source: "catalog",
};

const ownerId = "00000000-0000-0000-0000-000000000001";
const lookId = "10000000-0000-0000-0000-000000000001";

test("builds the immediate Saved Looks cache entry after a Studio create", () => {
  const document = createStudioDocumentFromLook({ ownerId, items: [shirt], roles: ["outer"], title: "Layered blue" });
  const cached = manualLookCacheItem({
    document,
    items: [shirt],
    look: { id: lookId, image: "https://example.test/preview", previewPath: `${ownerId}/preview.webp` },
    now: 42,
  });

  assert.equal(cached.id, lookId);
  assert.equal(cached.origin, "manual");
  assert.equal(cached.outfitDocumentId, document.id);
  assert.deepEqual(cached.roles, ["outer"]);
  assert.equal(cached.createdAt, 42);
  assert.equal(cached.image, "https://example.test/preview");
});

test("Studio updates retain the original Saved Look creation time", () => {
  const document = createStudioDocumentFromLook({ ownerId, items: [shirt], roles: ["base"] });
  const first = manualLookCacheItem({ document, items: [shirt], look: { id: lookId, image: "old", previewPath: "old.webp" }, now: 42 });
  const updated = manualLookCacheItem({ document: { ...document, title: "Updated" }, items: [shirt], look: { id: lookId, image: "new", previewPath: "new.webp" }, previous: first, now: 99 });

  assert.equal(updated.createdAt, 42);
  assert.equal(updated.stylistTitle, "Updated");
  assert.equal(updated.image, "new");
});

import assert from "node:assert/strict";
import test from "node:test";
import type { Item } from "./recommend";
import { adjacentGarment, filterWardrobe, primaryCategory } from "./wardrobe-groups";

function item(id: string, slot: string, category: string, extra: Partial<Item> = {}): Item {
  return { id, slot, category, title: id, color: "#557799", palette: "cool", image: `/${id}.png`, ...extra } as Item;
}

const jeans = item("jeans", "bottom", "bottom", { title: "Blue jeans" });
const chinos = item("chinos", "bottom", "bottom", { title: "Beige chinos" });
const skirt = item("skirt", "bottom", "bottom", { title: "Pleated skirt" });
const loafers = item("loafers", "shoe", "shoe", { title: "Brown loafers" });
const coat = item("coat", "outerwear", "upper", { title: "Wool coat", layer: "outer" });
const wardrobe = [jeans, loafers, chinos, coat, skirt];

test("garments fall into the group shown on their filter chip", () => {
  assert.deepEqual(wardrobe.map(primaryCategory), ["bottoms", "shoes", "bottoms", "outerwear", "bottoms"]);
});

test("filtering combines the chip and the search text", () => {
  assert.deepEqual(filterWardrobe(wardrobe, "bottoms", "").map(({ id }) => id), ["jeans", "chinos", "skirt"]);
  assert.deepEqual(filterWardrobe(wardrobe, "bottoms", " BEIGE ").map(({ id }) => id), ["chinos"]);
  assert.deepEqual(filterWardrobe(wardrobe, "shoes", "beige"), []);
  assert.equal(filterWardrobe(wardrobe, "all", "").length, wardrobe.length);
});

test("swiping stays in the group and wraps at both ends", () => {
  assert.equal(adjacentGarment(wardrobe, jeans, 1)?.id, "chinos");
  assert.equal(adjacentGarment(wardrobe, jeans, -1)?.id, "skirt");
  assert.equal(adjacentGarment(wardrobe, skirt, 1)?.id, "jeans");
});

test("swiping skips pieces already in the outfit", () => {
  assert.equal(adjacentGarment(wardrobe, jeans, 1, ["jeans", "chinos"])?.id, "skirt");
  assert.equal(adjacentGarment(wardrobe, jeans, 1, ["jeans", "chinos", "skirt"]), null);
  assert.equal(adjacentGarment(wardrobe, loafers, 1), null);
});

test("a piece missing from the wardrobe can still be swapped out", () => {
  const deleted = item("deleted", "bottom", "bottom");
  assert.equal(adjacentGarment(wardrobe, deleted, 1)?.id, "jeans");
  assert.equal(adjacentGarment(wardrobe, deleted, -1)?.id, "skirt");
});

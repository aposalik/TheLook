import assert from "node:assert/strict";
import test from "node:test";
import type { Item } from "./recommend";
import {
  createOutfitHistory,
  mapOutfitHistory,
  placeGarment,
  recordOutfit,
  redoOutfit,
  swapGarment,
  toggleGarment,
  undoOutfit,
} from "./outfit-history";

function item(id: string, slot: string, category: string, layer?: string): Item {
  return { id, slot, category, layer, title: id, color: "#557799", palette: "cool", image: `/${id}.png` } as Item;
}

const shirt = item("shirt", "top", "upper", "base");
const tee = item("tee", "top", "upper", "base");
const cardigan = item("cardigan", "top", "upper", "mid");
const coat = item("coat", "outerwear", "upper", "outer");
const jeans = item("jeans", "bottom", "bottom");
const chinos = item("chinos", "bottom", "bottom");
const scarf = item("scarf", "accessory", "accessory");
const watch = item("watch", "accessory", "accessory");
const ids = (outfit: Item[]) => outfit.map(({ id }) => id);

test("undo and redo walk through outfits, and a new choice clears redo", () => {
  let state = recordOutfit(createOutfitHistory(), [shirt]);
  state = recordOutfit(state, [shirt, jeans]);
  state = undoOutfit(state);
  assert.deepEqual(ids(state.present), ["shirt"]);
  assert.deepEqual(ids(redoOutfit(state).present), ["shirt", "jeans"]);
  state = recordOutfit(state, [shirt, chinos]);
  assert.equal(redoOutfit(state), state);
});

test("choosing the same outfit again does not add an undo step", () => {
  const state = recordOutfit(createOutfitHistory(), [shirt]);
  assert.equal(recordOutfit(state, [{ ...shirt }]), state);
});

test("undo cannot bring back a deleted piece", () => {
  let state = recordOutfit(createOutfitHistory(), [shirt]);
  state = recordOutfit(state, [shirt, jeans]);
  state = recordOutfit(state, [shirt, jeans, scarf]);
  state = mapOutfitHistory(state, (outfit) => outfit.filter(({ id }) => id !== "jeans"));
  assert.deepEqual(ids(state.present), ["shirt", "scarf"]);
  assert.deepEqual(state.past.map(ids), [[], ["shirt"]]);
});

test("a piece replaces the one in the same place, layers coexist and accessories stack", () => {
  assert.deepEqual(ids(placeGarment([shirt, jeans], tee)), ["jeans", "tee"]);
  assert.deepEqual(ids(placeGarment([shirt, jeans], coat)), ["shirt", "jeans", "coat"]);
  assert.deepEqual(ids(placeGarment([scarf], watch)), ["scarf", "watch"]);
});

test("swapping a mid layer for an outer one leaves neither the old layer nor a second coat", () => {
  assert.deepEqual(ids(swapGarment([shirt, cardigan, jeans], "cardigan", coat)), ["shirt", "coat", "jeans"]);
  const parka = item("parka", "outerwear", "upper", "outer");
  assert.deepEqual(ids(swapGarment([shirt, cardigan, coat], "cardigan", parka)), ["shirt", "parka"]);
});

test("tapping a worn piece takes it off, and a new one replaces what it conflicts with", () => {
  assert.deepEqual(ids(toggleGarment([shirt, jeans], shirt)), ["jeans"]);
  assert.deepEqual(ids(toggleGarment([shirt, jeans], chinos)), ["shirt", "chinos"]);
  assert.deepEqual(ids(toggleGarment([shirt, scarf], watch)), ["shirt", "scarf", "watch"]);
});

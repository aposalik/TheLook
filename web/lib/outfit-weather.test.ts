import assert from "node:assert/strict";
import test from "node:test";
import { outfitWeatherWarnings } from "./outfit-weather";
import { getCatalog, type Item } from "./recommend";

const garment = (title: string, category: string, extra: Partial<Item> = {}): Item => ({
  id: title, title, category, slot: category, color: "#000000", palette: "neutral", image: "", ...extra,
});
const tee = garment("White T-shirt", "upper", { layer: "base" });
const jeans = garment("Blue Jeans", "bottom");
const sneakers = garment("White Sneakers", "shoe");
const day = (tempMax: number, weatherCode = 3) => ({ date: "2026-12-30", tempMin: tempMax - 6, tempMax, condition: "", weatherCode });
const kinds = (items: Item[], roles: string[], tempMax: number, code?: number) => (
  outfitWeatherWarnings(items, roles, day(tempMax, code)).map((warning) => warning.kind)
);

test("a cold day warns only when nothing worn is warm", () => {
  assert.deepEqual(kinds([tee, jeans], ["top", "bottom"], 4), ["cold"]);
  assert.deepEqual(kinds([tee, jeans], ["top", "bottom"], 16), []);
  assert.deepEqual(kinds([tee, garment("Wool Coat", "upper", { layer: "outer" }), jeans], ["base", "outer", "bottom"], 4), []);
  assert.deepEqual(kinds([garment("Crew", "upper", { semantics: { garmentType: "t-shirt", fabricWeight: "heavy" } }), jeans], ["top", "bottom"], 4), []);
});

test("warm trousers do not stand in for a warm layer", () => {
  assert.deepEqual(kinds([tee, garment("Wool Trousers", "bottom")], ["top", "bottom"], 4), ["cold"]);
});

test("unrecognised garments never cause a warning", () => {
  const unknown = garment("Wardrobe item", "upper", { seasons: ["all-season"], semantics: { layerRole: "base" } });
  for (const [temp, code] of [[-5, 75], [36, 95]] as const) assert.deepEqual(kinds([unknown], ["top"], temp, code), []);
  assert.deepEqual(kinds([jeans], ["bottom"], -5), [], "an incomplete look has no top to judge");
  const unsure = garment("Item", "shoe", { semantics: { garmentType: "sandal", inferenceConfidence: "low" } });
  assert.deepEqual(kinds([unsure], ["shoes"], 15, 63), []);
});

test("bundled catalog pieces trigger no hot-weather guess", () => {
  for (const item of getCatalog()) assert.deepEqual(kinds([item], [item.slot], 33), [], item.title);
});

test("rain flags open shoes and exposed suede", () => {
  const sandals = garment("Leather Sandals", "shoe");
  const suedeJacket = garment("Suede Jacket", "upper", { layer: "outer" });
  assert.deepEqual(kinds([tee, jeans, sandals], ["top", "bottom", "shoes"], 20, 63), ["wet"]);
  assert.deepEqual(kinds([tee, suedeJacket, jeans], ["base", "outer", "bottom"], 15, 61), ["wet"]);
  assert.deepEqual(kinds([tee, suedeJacket, jeans], ["base", "outer", "bottom"], 15, 3), []);
  assert.deepEqual(kinds([garment("Suede Shirt", "upper"), garment("Raincoat", "upper"), jeans], ["overshirt", "outer", "bottom"], 15, 63), [], "suede under a coat is covered");
  assert.deepEqual(kinds([tee, jeans, sneakers], ["top", "bottom", "shoes"], 15, 63), []);
});

test("snow also flags low shoes, once per shoe", () => {
  const coat = garment("Wool Coat", "upper", { layer: "outer" });
  assert.deepEqual(kinds([coat, jeans, sneakers], ["outer", "bottom", "shoes"], 0, 75), ["wet"]);
  assert.deepEqual(kinds([coat, jeans, garment("Suede Sneakers", "shoe")], ["outer", "bottom", "shoes"], 0, 75), ["wet"]);
  assert.deepEqual(kinds([coat, jeans, garment("Leather Boots", "shoe")], ["outer", "bottom", "shoes"], 0, 75), []);
});

test("a hot day flags heavy layers but trusts an analysed light fabric", () => {
  const hoodie = garment("Grey Hoodie", "upper", { layer: "mid" });
  assert.deepEqual(kinds([tee, hoodie, jeans], ["base", "overshirt", "bottom"], 32), ["hot"]);
  assert.deepEqual(kinds([tee, { ...hoodie, semantics: { garmentType: "hoodie", fabricWeight: "light" } }, jeans], ["base", "overshirt", "bottom"], 32), []);
  assert.deepEqual(kinds([tee, garment("Linen Blazer", "upper", { layer: "outer" })], ["base", "outer"], 32), []);
  assert.deepEqual(kinds([tee, garment("Heavy Denim Jeans", "bottom", { semantics: { garmentType: "jeans", fabricWeight: "heavy" } })], ["top", "bottom"], 32), []);
});

test("a waistcoat is not a coat and faux suede is not suede", () => {
  const waistcoat = garment("Cotton Waistcoat", "upper", { semantics: { garmentType: "other", fabricWeight: "medium" } });
  assert.deepEqual(kinds([tee, waistcoat], ["base", "mid"], 30), []);
  assert.deepEqual(kinds([garment("Faux Suede Jacket", "upper", { layer: "outer" })], ["outer"], 15, 63), []);
  assert.deepEqual(kinds([garment("Suede Jacket", "upper", { layer: "outer" })], ["outer"], 15, 63), ["wet"]);
});

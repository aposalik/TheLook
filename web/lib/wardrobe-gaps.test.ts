import assert from "node:assert/strict";
import test from "node:test";
import { groupByOutfitRole, outfitTemplates, validateOutfitCandidate, type Item } from "./recommend";
import { wardrobeFeedRowToItem } from "./wardrobe-feed";
import { GAP_PIECES } from "./wardrobe-gap-pieces";
import { findWardrobeGaps, GAP_EVALUATION_BUDGET, type GapSuggestion, type WardrobeGaps } from "./wardrobe-gaps";

/** Owned garments described as "piece-id" or "piece-id:colour index". */
function own(...specs: string[]): Item[] {
  return specs.map((spec, index) => {
    const [id, colorIndex = "0"] = spec.split(":");
    const piece = GAP_PIECES.find((entry) => entry.item.id === `gap:${id}`);
    assert.ok(piece, `unknown piece ${id}`);
    const color = piece.colors[Number(colorIndex)]!;
    return { ...piece.item, id: `own-${String(index).padStart(4, "0")}`, title: `${color.name} ${piece.label}`, color: color.hex };
  });
}

function ranked(gaps: WardrobeGaps): GapSuggestion[] {
  if (gaps.status !== "ranked") assert.fail(`expected ranked suggestions, got ${gaps.status}`);
  return gaps.suggestions;
}

function largeWardrobe(size: number): Item[] {
  const kinds = ["top", "bottom", "top", "shoes", "top", "bottom", "layer", "top", "shoes", "bottom"];
  return Array.from({ length: size }, (_, index) => {
    const options = GAP_PIECES.filter((piece) => piece.kind === kinds[index % kinds.length]);
    const { item } = options[(index * 7 + Math.floor(index / 10)) % options.length]!;
    const color = `#${((index * 2_654_435) % 0xffffff).toString(16).padStart(6, "0")}`;
    return { ...item, id: `own-${String(index).padStart(4, "0")}`, color };
  });
}

const TOPS = ["crew-tee", "crew-tee:1", "breton-tee", "oxford-shirt", "oxford-shirt:1", "linen-shirt", "knit-polo", "crewneck-sweater"];
const SHOES = ["minimal-sneakers", "minimal-sneakers:1", "loafers", "chelsea-boots"];

test("every hypothetical piece is accepted by the validator in at least one outfit", () => {
  const partners = own("crew-tee", "oxford-shirt", "crewneck-sweater", "straight-jeans", "tailored-trousers", "minimal-sneakers", "loafers");
  for (const { item } of GAP_PIECES) {
    const accepted = outfitTemplates(groupByOutfitRole([item, ...partners])).some(({ name, roles, pools }) => {
      const visit = (items: Item[]): boolean => items.length === pools.length
        ? items.includes(item) && new Set(items).size === items.length && validateOutfitCandidate(name, items, roles).valid
        : pools[items.length]!.some((next) => next !== null && visit([...items, next]));
      return roles.includes("shoes") && visit([]);
    });
    assert.ok(accepted, `${item.id} never forms a valid outfit`);
  }
});

test("hypothetical pieces have unique ids and the slots a real garment would be given", () => {
  assert.equal(new Set(GAP_PIECES.map((piece) => piece.item.id)).size, GAP_PIECES.length);
  for (const { item } of GAP_PIECES) {
    const loaded = wardrobeFeedRowToItem({
      id: item.id, storage_path: "", title: item.title, category: item.category ?? "", subcategory: null, layer: item.layer ?? null,
      dominant_color: item.color, palette: item.palette, color_role: item.color_role ?? null, fit: item.fit ?? null,
      formality: item.formality ?? null, styles: item.styles ?? [], seasons: item.seasons ?? [], material: item.material ?? null,
      description: null, semantics: item.semantics, created_at: "2026-01-01T00:00:00Z",
    }, "");
    const rolesOf = (value: Item) => Object.entries(groupByOutfitRole([value])).filter(([, items]) => items.length).map(([role]) => role);
    assert.deepEqual(rolesOf(item), rolesOf(loaded), item.id);
  }
});

test("bottoms rank first when many tops and shoes share one pair", () => {
  const suggestions = ranked(findWardrobeGaps(own(...TOPS, ...SHOES, "straight-jeans")));
  assert.equal(suggestions[0]!.kind, "bottom");
  assert.ok(suggestions.length > 1 && suggestions.length <= 5);
  for (const kind of ["top", "layer", "bottom", "shoes"]) {
    assert.ok(suggestions.filter((entry) => entry.kind === kind).length <= 2);
  }
});

test("examples use owned garments around exactly one suggested piece, and pass the validator", () => {
  const wardrobe = own(...TOPS, ...SHOES, "straight-jeans", "overshirt");
  const owned = new Map(wardrobe.map((item) => [item.id, item]));
  for (const suggestion of ranked(findWardrobeGaps(wardrobe))) {
    assert.ok(suggestion.newOutfits >= suggestion.examples.length && suggestion.examples.length > 0);
    assert.ok(suggestion.reasons.length > 0);
    const piece = GAP_PIECES.find((entry) => entry.item.id === suggestion.id)!.item;
    for (const example of suggestion.examples) {
      assert.equal(example.filter((entry) => entry.itemId === null).length, 1);
      const items = example.map((entry) => entry.itemId === null ? piece : owned.get(entry.itemId)!);
      const roles = example.map((entry) => entry.role);
      const formula = outfitTemplates(groupByOutfitRole([...wardrobe, piece])).find((entry) => entry.roles.join() === roles.join());
      assert.ok(formula, roles.join());
      assert.ok(validateOutfitCandidate(formula.name, items, roles).valid);
    }
  }
});

test("newOutfits is the exact number of new combinations for a small wardrobe", () => {
  const suggestions = ranked(findWardrobeGaps(own("crew-tee", "oxford-shirt", "minimal-sneakers")));
  const jeans = suggestions.find((entry) => entry.id === "gap:straight-jeans");
  assert.equal(jeans?.newOutfits, 2);
  assert.equal(jeans?.estimated, false);
});

test("a colour already owned is not suggested, and a piece owned in every colour drops out", () => {
  const base = [...TOPS, ...SHOES];
  const jeans = (specs: string[]) => ranked(findWardrobeGaps(own(...base, ...specs))).find((entry) => entry.id === "gap:straight-jeans");
  assert.deepEqual(jeans([])?.colors.length, 3);
  assert.equal(jeans(["straight-jeans", "straight-jeans:1", "straight-jeans:2"]), undefined);

  const sneakers = ranked(findWardrobeGaps(own(...TOPS, "straight-jeans", "chinos", "tailored-trousers", "minimal-sneakers")))
    .find((entry) => entry.id === "gap:minimal-sneakers");
  assert.ok(!sneakers?.colors.some((color) => color.name === "White"));
});

test("owning a similar piece lowers its rank", () => {
  const rank = (...bottoms: string[]) => {
    const index = ranked(findWardrobeGaps(own(...TOPS, ...SHOES, ...bottoms))).findIndex((entry) => entry.id === "gap:straight-jeans");
    return index < 0 ? Infinity : index;
  };
  assert.ok(rank("straight-jeans") > rank("tailored-trousers"));
});

test("missing essentials are reported instead of a ranking", () => {
  assert.deepEqual(findWardrobeGaps([]), { status: "essentials", missing: ["top", "bottom", "shoes"] });
  assert.deepEqual(findWardrobeGaps(own("crew-tee", "oxford-shirt")), { status: "essentials", missing: ["bottom", "shoes"] });
  assert.deepEqual(findWardrobeGaps(own("straight-jeans")), { status: "essentials", missing: ["top", "shoes"] });
});

test("one missing role is ranked, because a single garment completes the outfit", () => {
  const suggestions = ranked(findWardrobeGaps(own("crew-tee", "oxford-shirt", "minimal-sneakers")));
  assert.ok(suggestions.length > 0 && suggestions.every((entry) => entry.kind === "bottom"));
  assert.match(suggestions[0]!.reasons[0]!, /no bottoms/);
});

test("the result does not depend on input order", () => {
  for (const wardrobe of [own(...TOPS, ...SHOES, "straight-jeans", "overshirt"), largeWardrobe(120)]) {
    const expected = findWardrobeGaps(wardrobe, { budget: 20_000 });
    assert.deepEqual(findWardrobeGaps([...wardrobe].reverse(), { budget: 20_000 }), expected);
    assert.deepEqual(findWardrobeGaps([...wardrobe.slice(5), ...wardrobe.slice(0, 5)], { budget: 20_000 }), expected);
  }
});

test("a capped analysis is flagged and never claims more than the full one", () => {
  const wardrobe = own(...TOPS, ...SHOES, "straight-jeans", "chinos", "overshirt", "bomber");
  const full = ranked(findWardrobeGaps(wardrobe, { budget: Number.MAX_SAFE_INTEGER }));
  const capped = ranked(findWardrobeGaps(wardrobe, { budget: 600 }));
  assert.ok(full.every((entry) => !entry.estimated));
  assert.ok(capped.some((entry) => entry.estimated));
  for (const entry of capped) {
    const exact = full.find((other) => other.id === entry.id);
    if (exact) assert.ok(entry.newOutfits <= exact.newOutfits);
    if (entry.estimated) assert.ok(entry.reasons.some((reason) => reason.includes("at least")));
  }
});

test("a 2,000-garment wardrobe stays within the evaluation budget", () => {
  const started = performance.now();
  const suggestions = ranked(findWardrobeGaps(largeWardrobe(2_000)));
  // Catches an unbounded search (minutes), not a slow machine.
  assert.ok(performance.now() - started < 10_000);
  assert.ok(suggestions.length > 0);
  assert.ok(suggestions.reduce((sum, entry) => sum + entry.newOutfits, 0) <= GAP_EVALUATION_BUDGET);
});

test("a wardrobe of sweaters is never told it has no tops", () => {
  const wardrobe = own("crewneck-sweater", "crewneck-sweater:1", "straight-jeans", "minimal-sneakers");
  const suggestions = ranked(findWardrobeGaps(wardrobe));
  assert.ok(suggestions.length);
  for (const { reasons } of suggestions) assert.ok(!reasons.some((reason) => reason.includes("no tops")), reasons.join(" "));
  const bottom = suggestions.find((entry) => entry.kind === "bottom");
  assert.ok(bottom?.reasons.some((reason) => /2 tops/.test(reason)), JSON.stringify(suggestions.map((entry) => [entry.id, entry.reasons])));
});

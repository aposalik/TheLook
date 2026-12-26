import assert from "node:assert/strict";
import test from "node:test";
import type { Item } from "../recommend";
import type { StudioWearingRole } from "./document";
import {
  MAX_REPLACEMENT_CANDIDATES,
  parseReplacementRequest,
  rankReplacements,
  type ReplacementGarment,
} from "./replacement";

function item(id: string, category: string, patch: Partial<Item> = {}): Item {
  const slot = category === "upper" ? "top" : category;
  return {
    id, category, slot, slots: [slot], title: id, color: "#445566", palette: "neutral", image: "",
    layer: category === "upper" ? "base" : null, formality: 2, fit: "regular", source: "user", ...patch,
  };
}
const outerwear = (id: string, patch: Partial<Item> = {}) =>
  item(id, "upper", { title: "Wool coat", slot: "outerwear", slots: ["outerwear"], layer: "outer", ...patch });
const overshirt = (id: string, patch: Partial<Item> = {}) =>
  item(id, "upper", { title: "Overshirt", slots: ["top", "outerwear"], layer: "mid", ...patch });
const tee = (id: string, patch: Partial<Item> = {}) => item(id, "upper", { title: "Cotton t-shirt", ...patch });
const garment = (role: StudioWearingRole, value: Item): ReplacementGarment => ({ id: `node-${value.id}`, item: value, role });
const ids = (ranking: ReturnType<typeof rankReplacements>) => ranking.candidates.map((candidate) => candidate.item.id).sort();

const jeans = item("jeans", "bottom", { title: "Jeans" });
const sneakers = item("sneakers", "shoe", { title: "Sneakers" });
const wardrobe = [
  tee("tee-a"), overshirt("overshirt-a"), outerwear("coat-a"),
  item("chinos", "bottom", { title: "Chinos" }), item("boots", "shoe", { title: "Boots" }),
  item("belt", "accessory", { title: "Belt" }), item("dress-a", "dress", { title: "Midi dress" }),
];

test("offers only garments that suit the role being replaced", () => {
  const layered = [garment("base", tee("tee")), garment("mid", overshirt("overshirt")), garment("outer", outerwear("coat")), garment("bottom", jeans), garment("shoe", sneakers)];
  const offered = (id: string) => ids(rankReplacements(layered, `node-${id}`, wardrobe));

  assert.deepEqual(offered("tee"), ["tee-a"]);
  assert.deepEqual(offered("overshirt"), ["overshirt-a"]);
  // A substantial overshirt is a legitimate outermost layer in the recommendation rules; a tee is not.
  assert.deepEqual(offered("coat"), ["coat-a", "overshirt-a"]);
  assert.deepEqual(offered("jeans"), ["chinos"]);
  assert.deepEqual(offered("sneakers"), ["boots"]);
});

test("a dress is only ever exchanged for a dress", () => {
  const dressLook = [garment("base", item("dress", "dress", { title: "Slip dress" })), garment("shoe", sneakers)];
  assert.deepEqual(ids(rankReplacements(dressLook, "node-dress", wardrobe)), ["dress-a"]);
  assert.deepEqual(ids(rankReplacements([garment("base", tee("tee"))], "node-tee", wardrobe)), ["tee-a"]);
});

test("missing pieces do not disqualify candidates in an unfinished outfit", () => {
  const ranking = rankReplacements([garment("shoe", sneakers)], "node-sneakers", wardrobe);
  assert.deepEqual(ids(ranking), ["boots"]);
});

test("rejects a candidate that adds a problem and names the problem", () => {
  const casual = [garment("base", tee("tee", { formality: 1 })), garment("bottom", item("shorts", "bottom", { formality: 1 }))];
  const ranking = rankReplacements(casual, "node-shorts", [
    item("tux", "bottom", { formality: 5 }), item("tails", "bottom", { formality: 4 }), item("jeans-a", "bottom", { formality: 2 }),
  ]);
  assert.deepEqual(ids(ranking), ["jeans-a"]);
  assert.equal(ranking.roleMatches, 3);
  assert.equal(ranking.compatibleCount, 1);
  assert.match(ranking.commonConflict ?? "", /formality/);
});

test("keeps an existing problem from blocking swaps and ranks the garment that fixes it first", () => {
  const clashing = [garment("base", tee("tee", { formality: 1 })), garment("bottom", item("tux", "bottom", { formality: 5, palette: "warm" }))];
  const ranking = rankReplacements(clashing, "node-tux", [
    item("also-formal", "bottom", { formality: 5, palette: "warm" }), item("fixes-it", "bottom", { formality: 1 }),
  ]);
  assert.deepEqual(ranking.candidates.map((candidate) => candidate.item.id), ["fixes-it", "also-formal"]);
  assert.equal(ranking.candidates[0]!.reasons[0], "Closes the outfit's formality gap");
  assert.ok(!ranking.candidates[1]!.reasons.includes("Matches how dressy the outfit is"));
});

test("a base under an outer layer is checked against that layer", () => {
  const jacket = outerwear("jacket", { title: "Light jacket" });
  const look = [garment("base", tee("tee")), garment("outer", jacket), garment("bottom", jeans)];
  const options = [tee("plain"), item("hoodie", "upper", { title: "Oversized hoodie", fit: "oversized" })];

  const underJacket = rankReplacements(look, "node-tee", options);
  assert.deepEqual(ids(underJacket), ["plain"]);
  assert.match(underJacket.commonConflict ?? "", /bulkier/);
  assert.deepEqual(ids(rankReplacements([look[0]!, look[2]!], "node-tee", options)), ["hoodie", "plain"]);
});

test("the target is the garment validated when two garments share its role", () => {
  const striped = tee("striped-a", { title: "Striped t-shirt" });
  const look = [
    garment("base", tee("first")), garment("base", tee("second")),
    garment("outer", outerwear("coat", { title: "Checked wool coat" })), garment("bottom", jeans),
  ];
  for (const target of ["node-first", "node-second"]) {
    assert.deepEqual(ids(rankReplacements(look, target, [striped, tee("plain")])), ["plain"], target);
  }
});

test("never offers a garment that is already on the canvas", () => {
  const boots = wardrobe.find((entry) => entry.id === "boots")!;
  const look = [garment("shoe", sneakers), garment("shoe", boots)];
  assert.deepEqual(rankReplacements(look, "node-sneakers", [sneakers, boots]).candidates, []);
});

test("ranking ignores wardrobe order, breaks ties by id and is capped", () => {
  const options = Array.from({ length: 20 }, (_, index) => item(`shoe-${String(index).padStart(2, "0")}`, "shoe"));
  const look = [garment("base", tee("tee")), garment("bottom", jeans), garment("shoe", sneakers)];
  const forward = rankReplacements(look, "node-sneakers", options);
  assert.deepEqual(forward, rankReplacements(look, "node-sneakers", options.slice().reverse()));
  assert.equal(forward.candidates.length, MAX_REPLACEMENT_CANDIDATES);
  assert.equal(forward.candidates[0]!.item.id, "shoe-00");
  assert.equal(forward.compatibleCount, 20);
});

test("prefers the outfit's palette and claims it only for garments that share it", () => {
  const look = [garment("base", tee("tee", { palette: "warm" })), garment("bottom", item("tan", "bottom", { palette: "warm" })), garment("shoe", sneakers)];
  const ranking = rankReplacements(look, "node-sneakers", [
    item("cool-shoe", "shoe", { palette: "cool" }), item("warm-shoe", "shoe", { palette: "warm" }),
  ]);
  const [first, second] = ranking.candidates;
  assert.equal(first!.item.id, "warm-shoe");
  assert.ok(first!.reasons.includes("Keeps the outfit's warm palette"));
  assert.ok(second!.reasons.every((reason) => !reason.includes("palette")));
  assert.ok(ranking.candidates.every((candidate) => candidate.reasons.length <= 2));
});

test("request parsing accepts canvas ids and rejects malformed or inconsistent input", () => {
  const node = { id: "studio-1-abc", item: { ...sneakers, id: "shoe_sneakers" }, role: "shoe" };
  assert.equal(parseReplacementRequest({ targetId: node.id, nodes: [node] })?.nodes[0]?.item.id, "shoe_sneakers");
  for (const invalid of [
    null, [], {}, { targetId: node.id, nodes: [] }, { targetId: "missing", nodes: [node] },
    { targetId: node.id, nodes: [node, node] }, { targetId: node.id, nodes: [{ ...node, role: "hat" }] },
    { targetId: node.id, nodes: [{ ...node, item: { ...node.item, id: "x".repeat(161) } }] }, { targetId: node.id, nodes: [{ ...node, item: { ...node.item, id: 7 } }] },
    { targetId: node.id, nodes: [null] }, { targetId: node.id, nodes: [{ ...node, item: undefined }] },
    { targetId: "n0", nodes: Array.from({ length: 13 }, (_, index) => ({ ...node, id: `n${index}` })) },
  ]) assert.equal(parseReplacementRequest(invalid), null, JSON.stringify(invalid));
});

test("a canvas garment keeps only well-formed fields and can still be ranked against", () => {
  const messy = { ...jeans, image: "https://example.test/x", seasons: ["summer", 4], formality: "high", semantics: { garmentType: "nope", fabric: "denim" }, extra: 1 };
  const parsed = parseReplacementRequest({
    targetId: "a",
    nodes: [{ id: "a", item: tee("gone"), role: "base" }, { id: "b", item: messy, role: "bottom" }],
  })!;
  const [, bottom] = parsed.nodes;
  assert.equal(bottom!.item.image, "");
  assert.deepEqual(bottom!.item.seasons, ["summer"]);
  assert.equal(bottom!.item.formality, undefined);
  assert.deepEqual(bottom!.item.semantics, { fabric: "denim" });
  assert.equal("extra" in bottom!.item, false);
  assert.ok(ids(rankReplacements(parsed.nodes, "a", [tee("other")])).includes("other"));
});

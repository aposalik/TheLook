import assert from "node:assert/strict";
import test from "node:test";
import type { Item } from "../recommend";
import {
  MAX_STUDIO_NODES,
  addEarlyGarments,
  addGarment,
  bringForward,
  createEditorState,
  deleteSelected,
  moveNodeToIndex,
  redo,
  replaceGarment,
  sendBackward,
  toggleNodeLock,
  transformNode,
  undo,
} from "./editor";

const top: Item = {
  id: "top-shirt",
  slot: "top",
  title: "Blue shirt",
  color: "#557799",
  palette: "cool",
  image: "/cutouts/top_shirt-blue.png",
  category: "upper",
};

const bottom: Item = {
  id: "bottom-jeans",
  slot: "bottom",
  title: "Jeans",
  color: "#667788",
  palette: "cool",
  image: "/cutouts/bottom_jeans-lightblue.png",
  category: "bottom",
};

test("adds garments with category-aware normalized placement", () => {
  const first = addGarment(createEditorState(), top);
  const second = addGarment(first, bottom);

  assert.equal(second.present.nodes.length, 2);
  assert.equal(second.present.selectedNodeId, second.present.nodes[1]?.id);
  assert.ok(second.present.nodes[0]!.y < second.present.nodes[1]!.y);
  assert.deepEqual(second.present.nodes.map((node) => node.zIndex), [0, 1]);
  assert.equal(second.past.length, 2);
});

test("commits one transform and restores it through undo and redo", () => {
  const added = addGarment(createEditorState(), top);
  const node = added.present.nodes[0]!;
  const moved = transformNode(added, node.id, {
    x: 0.3,
    y: 0.22,
    width: 0.4,
    height: 0.35,
    rotation: 8,
  });

  assert.equal(moved.past.length, 2);
  assert.equal(moved.present.nodes[0]!.x, 0.3);
  assert.equal(undo(moved).present.nodes[0]!.x, node.x);
  assert.equal(redo(undo(moved)).present.nodes[0]!.rotation, 8);
});

test("normalizes visual order when sending nodes backward and forward", () => {
  let state = addGarment(createEditorState(), top);
  state = addGarment(state, bottom);
  const topId = state.present.nodes[0]!.id;
  const bottomId = state.present.nodes[1]!.id;

  state = bringForward(state, topId);
  assert.deepEqual(state.present.nodes.map((node) => [node.item.id, node.zIndex]), [
    ["bottom-jeans", 0],
    ["top-shirt", 1],
  ]);

  state = sendBackward(state, topId);
  assert.deepEqual(state.present.nodes.map((node) => [node.item.id, node.zIndex]), [
    ["top-shirt", 0],
    ["bottom-jeans", 1],
  ]);
  assert.equal(state.present.nodes.find((node) => node.id === bottomId)?.zIndex, 1);
});

test("moves a layer several places as one undo step", () => {
  const shoes: Item = { ...bottom, id: "shoe-loafers", slot: "shoe", category: "shoe" };
  let state = addGarment(addGarment(addGarment(createEditorState(), top), bottom), shoes);
  const order = () => state.present.nodes.map((node) => [node.item.id, node.zIndex]);
  const topId = state.present.nodes[0]!.id;

  state = moveNodeToIndex(state, topId, 9);
  assert.deepEqual(order(), [["bottom-jeans", 0], ["shoe-loafers", 1], ["top-shirt", 2]]);
  assert.equal(moveNodeToIndex(state, topId, 2), state);

  state = undo(state);
  assert.deepEqual(order(), [["top-shirt", 0], ["bottom-jeans", 1], ["shoe-loafers", 2]]);
});

test("deletes the selected garment and can undo the deletion", () => {
  const added = addGarment(createEditorState(), top);
  const deleted = deleteSelected(added);

  assert.equal(deleted.present.nodes.length, 0);
  assert.equal(deleted.present.selectedNodeId, null);
  assert.equal(undo(deleted).present.nodes.length, 1);
});

test("caps command history at one hundred snapshots", () => {
  let state = addGarment(createEditorState(), top);
  const id = state.present.nodes[0]!.id;
  for (let index = 0; index < 120; index += 1) {
    state = transformNode(state, id, { x: (index % 80) / 100 });
  }
  assert.equal(state.past.length, 100);
});

const jacket: Item = { ...top, id: "jacket", slot: "outerwear", title: "Jacket", layer: "outer" };

test("replaces a garment in place as one exactly reversible step", () => {
  let state = addGarment(addGarment(createEditorState(), top), bottom);
  const id = state.present.nodes[0]!.id;
  state = toggleNodeLock(transformNode(state, id, { x: 0.1, y: 0.2, width: 0.5, height: 0.6, rotation: 12 }), id);
  const original = state.present.nodes[0]!;
  const replaced = replaceGarment(state, id, jacket);

  assert.equal(replaced.past.length, state.past.length + 1);
  assert.deepEqual(replaced.present.nodes[0], { ...original, item: jacket, wearingRole: "base" });
  assert.equal(replaced.present.nodes[1], state.present.nodes[1]);
  assert.equal(replaced.present.selectedNodeId, id);
  assert.deepEqual(undo(replaced).present, state.present);
  assert.deepEqual(redo(undo(replaced)).present, replaced.present);
});

test("replacing is a no-op for a missing node or a garment already on the canvas", () => {
  const state = addGarment(addGarment(createEditorState(), top), bottom);
  const id = state.present.nodes[0]!.id;
  assert.equal(replaceGarment(state, "gone", jacket), state);
  assert.equal(replaceGarment(state, id, bottom), state);
  assert.equal(replaceGarment(state, id, top), state);
});

test("garments added while an outfit was loading go on top of it and undo in one step", () => {
  const outfit = createEditorState(addGarment(addGarment(createEditorState(), top), bottom).present.nodes);
  const early = addGarment(addGarment(createEditorState(), jacket), { ...bottom, id: "skirt" }).present;
  const opened = addEarlyGarments(outfit, early);

  assert.deepEqual(opened.present.nodes.map((node) => [node.item.id, node.zIndex]), [
    ["top-shirt", 0],
    ["bottom-jeans", 1],
    ["jacket", 2],
    ["skirt", 3],
  ]);
  assert.equal(opened.present.selectedNodeId, early.selectedNodeId);
  assert.deepEqual(undo(opened).present, outfit.present);
});

test("early garments keep to the limit, and an outfit without any opens unchanged", () => {
  const filled = (count: number) => Array.from({ length: count }).reduce<ReturnType<typeof createEditorState>>(
    (state) => addGarment(state, top), createEditorState(),
  );
  const early = addGarment(filled(1), jacket).present;
  const almostFull = createEditorState(filled(MAX_STUDIO_NODES - 1).present.nodes);
  const full = createEditorState(filled(MAX_STUDIO_NODES).present.nodes);

  assert.equal(addEarlyGarments(almostFull, early).present.nodes.length, MAX_STUDIO_NODES);
  assert.equal(addEarlyGarments(full, early), full);
  assert.equal(addEarlyGarments(almostFull, createEditorState().present), almostFull);
});

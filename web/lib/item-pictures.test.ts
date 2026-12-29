import assert from "node:assert/strict";
import test from "node:test";

import { canvasWithListPictures, lookWithListPictures, withListPicture, withListPictures } from "./item-pictures";
import type { Item } from "./recommend";
import { addGarment, createEditorState } from "./studio/editor";

const garment = (id: string, image: string): Item => ({
  id, image, slot: "top", title: `Garment ${id}`, color: "#111111", palette: "neutral", category: "upper", source: "user",
});
const listOf = (...items: Item[]) => new Map(items.map((item) => [item.id, item]));

const shirt = garment("shirt", "https://files/shirt?token=old");
const jeans = garment("jeans", "https://files/jeans?token=old");
const newShirt = garment("shirt", "https://files/shirt?token=new");

test("a copy shows the picture from the list", () => {
  assert.equal(withListPicture(shirt, listOf(newShirt)).image, newShirt.image);
  assert.equal(withListPicture({ ...shirt, image: "" }, listOf(newShirt)).image, newShirt.image);
});

test("a copy keeps what it says about the garment", () => {
  const worn = { ...shirt, slot: "outerwear", layer: "outer" };
  assert.deepEqual(withListPicture(worn, listOf(newShirt)), { ...worn, image: newShirt.image });
});

test("a copy keeps its own picture when the list has none", () => {
  assert.equal(withListPicture(shirt, listOf()), shirt);
  assert.equal(withListPicture(shirt, listOf({ ...shirt, image: "" })), shirt);
});

test("only garments with another picture change", () => {
  const shown = withListPictures([shirt, jeans], listOf(newShirt, jeans));
  assert.deepEqual(shown, [newShirt, jeans]);
  assert.equal(shown[1], jeans);
});

test("nothing is copied when the pictures are the same", () => {
  const list = listOf(shirt, jeans);
  const items = [shirt, jeans];
  const look = { formula: "tee-jeans", items };
  const editor = addGarment(createEditorState(), shirt);
  assert.equal(withListPictures(items, list), items);
  assert.equal(lookWithListPictures(look, list), look);
  assert.equal(canvasWithListPictures(editor, list), editor);
});

test("a look shows the pictures from the list", () => {
  const look = { formula: "tee-jeans", items: [shirt, jeans] };
  assert.deepEqual(lookWithListPictures(look, listOf(newShirt)), { formula: "tee-jeans", items: [newShirt, jeans] });
});

test("the canvas shows the pictures from the list and keeps its layout and undo steps", () => {
  const editor = addGarment(addGarment(createEditorState(), shirt), jeans);
  const shown = canvasWithListPictures(editor, listOf(newShirt));
  assert.deepEqual(shown.present.nodes.map((node) => node.item), [newShirt, jeans]);
  assert.deepEqual(
    shown.present.nodes.map((node) => ({ ...node, item: null })),
    editor.present.nodes.map((node) => ({ ...node, item: null })),
  );
  assert.equal(shown.present.selectedNodeId, editor.present.selectedNodeId);
  assert.equal(shown.past, editor.past);
});

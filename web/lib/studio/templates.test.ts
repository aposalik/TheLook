import assert from "node:assert/strict";
import test from "node:test";
import type { Item } from "../recommend";
import { addGarment, createEditorState, undo, type StudioEditorState } from "./editor";
import { applyStudioTemplate, getStudioTemplate } from "./templates";

const shirt: Item = {
  id: "shirt",
  slot: "top",
  title: "Shirt",
  color: "#557799",
  palette: "cool",
  image: "/shirt.png",
  category: "upper",
  layer: "base",
};

const shoes: Item = {
  id: "shoes",
  slot: "shoe",
  title: "Shoes",
  color: "#222222",
  palette: "neutral",
  image: "/shoes.png",
  category: "shoe",
};

test("applies deterministic role-aware layouts without changing garment identity", () => {
  const original = addGarment(addGarment(createEditorState(), shirt), shoes);
  const applied = applyStudioTemplate(original, "flat-lay");

  assert.deepEqual(applied.present.nodes.map((node) => node.item.id), ["shirt", "shoes"]);
  assert.deepEqual(
    applied.present.nodes.map(({ x, y, width, height, rotation }) => ({ x, y, width, height, rotation })),
    [
      { x: 0.3, y: 0.08, width: 0.4, height: 0.32, rotation: 0 },
      { x: 0.32, y: 0.78, width: 0.36, height: 0.16, rotation: 0 },
    ],
  );
  assert.deepEqual(undo(applied).present, original.present);
});

test("packing layout is bounded and template lookup rejects unknown ids", () => {
  const original = Array.from({ length: 12 }).reduce<StudioEditorState>(
    (state, _, index) => addGarment(state, { ...shirt, id: `shirt-${index}` }),
    createEditorState(),
  );
  const applied = applyStudioTemplate(original, "packing-board");

  assert.equal(applied.present.nodes.every((node) => node.x >= 0 && node.y >= 0 && node.x + node.width <= 1 && node.y + node.height <= 1), true);
  assert.equal(getStudioTemplate("editorial").aspectRatio, "3:4");
  assert.throws(() => getStudioTemplate("unknown" as "editorial"), /unknown/i);
});

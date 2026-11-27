import assert from "node:assert/strict";
import test from "node:test";
import {
  rerankValidCandidatesByLearning,
  type Item,
  type Look,
  type OutfitScoreBreakdown,
} from "../recommend";
import { normalizeLearningEvents, personalizedAdjustment, type LearningEvent } from "./learning";

const event: LearningEvent = {
  id: "e1",
  itemIds: ["shirt", "jeans"],
  roles: ["top", "bottom"],
  type: "worn",
  createdAt: 0,
  hardValid: true,
};

const scoreBreakdown: OutfitScoreBreakdown = {
  compatibility: 0.8,
  palette: 0.8,
  silhouette: 0.8,
  formality: 0.8,
  style: 0.8,
  footwear: 0.8,
  preference: 0.8,
  total: 0.8,
};

function item(id: string, category: "upper" | "bottom"): Item {
  return {
    id,
    slot: category === "upper" ? "top" : "bottom",
    title: id,
    color: "#333333",
    palette: "neutral",
    image: "",
    category,
    layer: category === "upper" ? "base" : null,
  };
}

function look(idSuffix: string, valid = true): Look {
  const items = valid
    ? [item(`shirt${idSuffix}`, "upper"), item(`jeans${idSuffix}`, "bottom")]
    : [item(`shirt${idSuffix}`, "upper")];
  return {
    formula: "Simple",
    archetype: "safe-casual",
    selectionMode: "alternate",
    items,
    roles: valid ? ["top", "bottom"] : ["top"],
    score: 0.8,
    cohesion: 0.8,
    scoreBreakdown: { ...scoreBreakdown },
    reason: "test",
  };
}

test("normalizes bounded durable learning events", () => {
  assert.deepEqual(
    normalizeLearningEvents([
      event,
      { ...event, id: "bad-role-count", roles: ["top"] },
      { ...event, id: "duplicate-items", itemIds: ["shirt", "shirt"] },
      { ...event },
    ]),
    [event],
  );
});

test("uses outfit structure, validity, polarity, and recency as bounded preference signals", () => {
  const valid = personalizedAdjustment(["shirt", "jeans"], ["top", "bottom"], [event], 0);
  const roleMismatch = personalizedAdjustment(["shirt", "jeans"], ["bottom", "top"], [event], 0);
  const invalid = personalizedAdjustment(
    ["shirt", "jeans"],
    ["top", "bottom"],
    [{ ...event, hardValid: false }],
    0,
  );
  const negative = personalizedAdjustment(
    ["shirt", "jeans"],
    ["top", "bottom"],
    [{ ...event, type: "not_my_style" }],
    0,
  );
  assert.ok(valid > roleMismatch && roleMismatch > 0);
  assert.ok(invalid > 0 && invalid < valid);
  assert.ok(negative < 0);
  assert.ok(Math.abs(valid) <= 0.15 && Math.abs(negative) <= 0.15);
});

test("learning reranks only candidates that already pass hard compatibility", () => {
  const preferred = look("");
  const alternate = look("-alternate");
  const invalid = look("-invalid", false);
  const ranked = rerankValidCandidatesByLearning([alternate, invalid, preferred], [event], 0);

  assert.equal(ranked.length, 2, "invalid candidate must never enter learned ranking");
  assert.deepEqual(ranked[0]!.items.map((entry) => entry.id), ["shirt", "jeans"]);
  assert.ok((ranked[0]!.learningAdjustment ?? 0) > 0);
  assert.equal(ranked[0]!.scoreBreakdown.compatibility, scoreBreakdown.compatibility);
});

test("negative learning demotes a matching valid candidate without mutating its garments", () => {
  const disliked: LearningEvent = { ...event, type: "not_my_style" };
  const target = look("");
  const ranked = rerankValidCandidatesByLearning([target, look("-alternate")], [disliked], 0);

  assert.equal(ranked[0]!.items[0]!.id, "shirt-alternate");
  assert.deepEqual(target.items.map((entry) => entry.id), ["shirt", "jeans"]);
});

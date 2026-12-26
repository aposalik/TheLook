import assert from "node:assert/strict";
import test from "node:test";
import { recommend, recommendWithAnchorRecovery, validateOutfitCandidate } from "./recommend";

test("recovers from mutually exclusive selected bottoms without returning an invalid outfit", () => {
  const anchors = ["bottom_baggy-jeans", "bottom_trousers-brown"];
  assert.equal(recommend(anchors, 3, { seed: 7 }).length, 0);

  const recovered = recommendWithAnchorRecovery(anchors, 3, { seed: 7, candidateLimit: 5 });
  assert.equal(recovered.relaxed, true);
  assert.equal(recovered.usedAnchorIds.length, 1);
  assert.equal(recovered.releasedAnchorIds.length, 1);
  assert.ok(recovered.looks.length > 0);
  for (const look of recovered.looks) {
    assert.ok(look.items.some((item) => item.id === recovered.usedAnchorIds[0]));
    assert.equal(validateOutfitCandidate(look.formula, look.items, look.roles).valid, true);
  }
});

test("keeps all selected anchors when the strict constructor succeeds", () => {
  const anchors = ["top_polo-cream", "bottom_trousers-brown"];
  const recovered = recommendWithAnchorRecovery(anchors, 3, { seed: 11 });
  assert.equal(recovered.relaxed, false);
  assert.deepEqual(recovered.usedAnchorIds, anchors);
  assert.deepEqual(recovered.releasedAnchorIds, []);
  assert.ok(recovered.looks.length > 0);
});

import assert from "node:assert/strict";
import test from "node:test";
import { settleSnap, sheetHeights } from "./sheet";

const heights = sheetHeights(700, 170);

test("snap heights come from the space available", () => {
  assert.deepEqual(heights, { closed: 0, peek: 170, half: 350, full: 700 });
});

test("snap heights stay in order on a short landscape screen", () => {
  assert.deepEqual(sheetHeights(240, 170), { closed: 0, peek: 170, half: 240, full: 240 });
  assert.deepEqual(sheetHeights(120, 170), { closed: 0, peek: 120, half: 120, full: 120 });
});

test("a slow release settles on the nearest snap", () => {
  assert.equal(settleSnap({ height: 300, velocity: 0, heights }), "half");
  assert.equal(settleSnap({ height: 200, velocity: 0.2, heights }), "peek");
  assert.equal(settleSnap({ height: 40, velocity: 0, heights }), "closed");
});

test("a flick moves one snap in its direction, even after a short drag", () => {
  assert.equal(settleSnap({ height: 185, velocity: 0.9, heights }), "half");
  assert.equal(settleSnap({ height: 640, velocity: -0.9, heights }), "half");
  assert.equal(settleSnap({ height: 150, velocity: -0.9, heights }), "closed");
  assert.equal(settleSnap({ height: 700, velocity: 2, heights }), "full");
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_SPLIT_POSITION,
  MIN_SPLIT_POSITION,
  adjustSplitPosition,
  clampSplitPosition,
  splitPositionFromClientX,
} from "./split-inspection";

test("clampSplitPosition bounds the divider between 10 and 90 percent", () => {
  assert.equal(clampSplitPosition(-20), MIN_SPLIT_POSITION);
  assert.equal(clampSplitPosition(42.5), 42.5);
  assert.equal(clampSplitPosition(120), MAX_SPLIT_POSITION);
});

test("splitPositionFromClientX converts pointer coordinates to a bounded percentage", () => {
  assert.equal(splitPositionFromClientX(250, { left: 100, width: 300 }), 50);
  assert.equal(splitPositionFromClientX(80, { left: 100, width: 300 }), MIN_SPLIT_POSITION);
  assert.equal(splitPositionFromClientX(500, { left: 100, width: 300 }), MAX_SPLIT_POSITION);
  assert.equal(splitPositionFromClientX(100, { left: 100, width: 0 }), MIN_SPLIT_POSITION);
});

test("adjustSplitPosition supports arrows and boundary keys", () => {
  assert.equal(adjustSplitPosition(50, "ArrowLeft"), 48);
  assert.equal(adjustSplitPosition(50, "ArrowRight"), 52);
  assert.equal(adjustSplitPosition(50, "Home"), MIN_SPLIT_POSITION);
  assert.equal(adjustSplitPosition(50, "End"), MAX_SPLIT_POSITION);
  assert.equal(adjustSplitPosition(50, "Enter"), 50);
  assert.equal(adjustSplitPosition(11, "ArrowLeft"), MIN_SPLIT_POSITION);
});

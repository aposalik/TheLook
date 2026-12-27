import assert from "node:assert/strict";
import test from "node:test";
import {
  clampView,
  DEFAULT_CANVAS_VIEW,
  dragGarment,
  measurePinch,
  pinchGarment,
  pinchView,
  reorderIndex,
  resizeGarment,
  scaleGarment,
  stepZoom,
  swipeDirection,
} from "./gestures";

const size = { width: 400, height: 500 };
const frame = { x: 20, y: 60, ...size };
const garment = { x: 0.3, y: 0.2, width: 0.4, height: 0.3, rotation: 0 };
const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≈ ${expected}`);

test("pinching zooms around the fingers, not the corner", () => {
  const start = measurePinch({ x: 170, y: 310 }, { x: 270, y: 310 });
  const view = pinchView(DEFAULT_CANVAS_VIEW, start, measurePinch({ x: 120, y: 310 }, { x: 320, y: 310 }), frame);
  assert.deepEqual(view, { scale: 2, x: -0.5, y: -0.5 });
  // The canvas point that started under the fingers is still there.
  assert.equal(view.x + 0.5 * view.scale, 0.5);
});

test("two fingers moving together pan a zoomed canvas", () => {
  const start = measurePinch({ x: 170, y: 310 }, { x: 270, y: 310 });
  const view = pinchView({ scale: 2, x: -0.5, y: -0.5 }, start, measurePinch({ x: 210, y: 260 }, { x: 310, y: 260 }), frame);
  close(view.x, -0.4);
  close(view.y, -0.6);
});

test("the canvas cannot shrink below its frame or be panned out of sight", () => {
  assert.deepEqual(clampView({ scale: 0.4, x: 0.2, y: -0.2 }), { scale: 1, x: 0, y: 0 });
  assert.deepEqual(clampView({ scale: 2, x: 0.1, y: -1.8 }), { scale: 2, x: 0, y: -1 });
  assert.equal(clampView({ scale: 9, x: 0, y: 0 }).scale, 3);
});

test("zoom buttons step around the centre and return exactly to the start", () => {
  const zoomed = stepZoom(DEFAULT_CANVAS_VIEW, 1);
  assert.deepEqual(zoomed, { scale: 1.5, x: -0.25, y: -0.25 });
  assert.deepEqual(stepZoom(zoomed, -1), DEFAULT_CANVAS_VIEW);
});

test("pinching a garment scales it around its centre and keeps its proportions", () => {
  const start = measurePinch({ x: 150, y: 200 }, { x: 250, y: 200 });
  const next = pinchGarment(garment, start, measurePinch({ x: 125, y: 200 }, { x: 275, y: 200 }), size);
  close(next.width, 0.6);
  close(next.height, 0.45);
  close(next.x + next.width / 2, garment.x + garment.width / 2);
  assert.equal(next.rotation, 0);
});

test("a garment stops growing before its proportions change", () => {
  const start = measurePinch({ x: 190, y: 200 }, { x: 210, y: 200 });
  const next = pinchGarment(garment, start, measurePinch({ x: 0, y: 200 }, { x: 400, y: 200 }), size);
  close(next.width, 1.5);
  close(next.width / next.height, garment.width / garment.height);
});

test("a deliberate twist rotates, a slight one does not", () => {
  const start = measurePinch({ x: 100, y: 200 }, { x: 300, y: 200 });
  const twist = (degrees: number) => {
    const angle = degrees * Math.PI / 180;
    const offset = { x: Math.cos(angle) * 100, y: Math.sin(angle) * 100 };
    return pinchGarment(garment, start, measurePinch(
      { x: 200 - offset.x, y: 200 - offset.y },
      { x: 200 + offset.x, y: 200 + offset.y },
    ), size).rotation;
  };
  assert.equal(twist(5), 0);
  close(twist(38), 30);
  close(twist(-38), -30);
});

test("only a clearly horizontal movement is a swipe", () => {
  assert.equal(swipeDirection(-80, 10), 1);
  assert.equal(swipeDirection(80, -10), -1);
  assert.equal(swipeDirection(30, 0), 0);
  assert.equal(swipeDirection(-80, 70), 0);
});

test("a dragged layer lands on the row it covers and stays in the list", () => {
  assert.equal(reorderIndex(1, 40, 64, 4), 2);
  assert.equal(reorderIndex(1, 20, 64, 4), 1);
  assert.equal(reorderIndex(1, -500, 64, 4), 0);
  assert.equal(reorderIndex(1, 900, 64, 4), 3);
});

test("a garment can hang off the canvas but never leaves it", () => {
  const moved = dragGarment(garment, 0.1, -0.1);
  close(moved.x, 0.4);
  close(moved.y, 0.1);
  const topLeft = dragGarment(garment, -5, -5);
  close(topLeft.x, -0.32);
  close(topLeft.y, -0.24);
  const bottomRight = dragGarment(garment, 5, 5);
  close(bottomRight.x, 0.92);
  close(bottomRight.y, 0.94);
});

test("the corner handle keeps the top-left corner and the proportions", () => {
  const next = resizeGarment(garment, 0.2, 0);
  close(next.width, 0.6);
  close(next.height, 0.45);
  assert.deepEqual([next.x, next.y], [garment.x, garment.y]);
});

test("the size slider grows a garment around its middle and keeps its proportions", () => {
  const next = scaleGarment(garment, 0.8);
  close(next.width, 0.8);
  close(next.height, 0.6);
  close(next.x + next.width / 2, garment.x + garment.width / 2);
  close(next.y + next.height / 2, garment.y + garment.height / 2);
  const smallest = scaleGarment(garment, 0);
  close(smallest.height, 0.05);
  close(smallest.width / smallest.height, garment.width / garment.height);
});

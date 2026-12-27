import type { NodeTransform } from "./editor";

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
/**
 * Canvas pan and zoom from the top-left corner. `x` and `y` are fractions of the frame,
 * so a zoomed view stays in place when a sheet opens and the canvas gets smaller.
 */
export type CanvasView = { scale: number; x: number; y: number };
export type Pinch = { center: Point; distance: number; angle: number };

export const DEFAULT_CANVAS_VIEW: CanvasView = { scale: 1, x: 0, y: 0 };
export const MAX_CANVAS_SCALE = 3;
const MIN_NODE_SIZE = 0.05;
const MAX_NODE_SIZE = 1.5;
/** Two fingers never pinch in a perfectly straight line, so small twists are ignored. */
const TWIST_DEAD_ZONE = 8;
const SWIPE_DISTANCE = 48;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeAngle(degrees: number): number {
  return ((degrees + 180) % 360 + 360) % 360 - 180;
}

export function measurePinch(a: Point, b: Point): Pinch {
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
    angle: Math.atan2(b.y - a.y, b.x - a.x) * (180 / Math.PI),
  };
}

/** Keep the zoomed canvas covering its frame, so it can never be panned out of sight. */
export function clampView(view: CanvasView): CanvasView {
  const scale = clamp(view.scale, 1, MAX_CANVAS_SCALE);
  return { scale, x: clamp(view.x, 1 - scale, 0), y: clamp(view.y, 1 - scale, 0) };
}

/** Zoom while the canvas point under `from` ends up under `to`. Both are fractions of the frame. */
function zoomAround(view: CanvasView, scale: number, from: Point, to: Point): CanvasView {
  const nextScale = clamp(scale, 1, MAX_CANVAS_SCALE);
  const ratio = nextScale / view.scale;
  return clampView({
    scale: nextScale,
    x: to.x - (from.x - view.x) * ratio,
    y: to.y - (from.y - view.y) * ratio,
  });
}

/** `frame` is where the unzoomed canvas sits on screen. */
export function pinchView(view: CanvasView, start: Pinch, now: Pinch, frame: Point & Size): CanvasView {
  const toFrame = ({ x, y }: Point) => ({ x: (x - frame.x) / frame.width, y: (y - frame.y) / frame.height });
  return zoomAround(view, view.scale * (now.distance / start.distance), toFrame(start.center), toFrame(now.center));
}

export function stepZoom(view: CanvasView, direction: -1 | 1): CanvasView {
  const center = { x: 0.5, y: 0.5 };
  return zoomAround(view, view.scale + direction * 0.5, center, center);
}

/** `dx` and `dy` are fractions of the artboard. A fifth of the garment always stays reachable. */
export function dragGarment(origin: NodeTransform, dx: number, dy: number): NodeTransform {
  return {
    ...origin,
    x: clamp(origin.x + dx, -origin.width * 0.8, 1 - origin.width * 0.2),
    y: clamp(origin.y + dy, -origin.height * 0.8, 1 - origin.height * 0.2),
  };
}

export function resizeGarment(origin: NodeTransform, dx: number, dy: number): NodeTransform {
  const relativeDelta = Math.max(dx / Math.max(origin.width, 0.05), dy / Math.max(origin.height, 0.05));
  const scale = clamp(1 + relativeDelta, 0.2, 3);
  return {
    ...origin,
    width: clamp(origin.width * scale, MIN_NODE_SIZE, MAX_NODE_SIZE),
    height: clamp(origin.height * scale, MIN_NODE_SIZE, MAX_NODE_SIZE),
  };
}

/** Resize around the middle so the garment's longer side becomes `longest`. */
export function scaleGarment(origin: NodeTransform, longest: number): NodeTransform {
  // Limit the ratio rather than each side, or hitting a limit would distort the garment.
  const smallest = Math.min(origin.width, origin.height);
  const largest = Math.max(origin.width, origin.height);
  const ratio = clamp(longest / largest, MIN_NODE_SIZE / smallest, MAX_NODE_SIZE / largest);
  const width = origin.width * ratio;
  const height = origin.height * ratio;
  return { ...origin, width, height, x: origin.x + (origin.width - width) / 2, y: origin.y + (origin.height - height) / 2 };
}

/** Scale, twist and move a garment with two fingers. `artboard` is its size on screen, zoom included. */
export function pinchGarment(origin: NodeTransform, start: Pinch, now: Pinch, artboard: Size): NodeTransform {
  const scaled = scaleGarment(origin, Math.max(origin.width, origin.height) * (now.distance / start.distance));
  const twist = normalizeAngle(now.angle - start.angle);
  const rotation = Math.sign(twist) * Math.max(0, Math.abs(twist) - TWIST_DEAD_ZONE);
  return {
    ...scaled,
    x: scaled.x + (now.center.x - start.center.x) / artboard.width,
    y: scaled.y + (now.center.y - start.center.y) / artboard.height,
    rotation: normalizeAngle(origin.rotation + rotation),
  };
}

/** 1 for a swipe to the left (next), -1 to the right (previous), 0 when it was not a horizontal swipe. */
export function swipeDirection(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}

/** Row a dragged list item is over, given how far it has moved. */
export function reorderIndex(from: number, offset: number, rowHeight: number, count: number): number {
  return clamp(from + Math.round(offset / rowHeight), 0, count - 1);
}

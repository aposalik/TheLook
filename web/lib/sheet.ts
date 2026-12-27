export type SheetSnap = "closed" | "peek" | "half" | "full";
export type SheetHeights = Record<SheetSnap, number>;

const ORDER: SheetSnap[] = ["closed", "peek", "half", "full"];
/** Faster than this (px per ms) counts as a flick, whatever the distance. */
const FLICK_VELOCITY = 0.5;
const MIN_HALF_HEIGHT = 280;

/** Visible height of each snap point, in px. Short screens can make two snaps equal, never out of order. */
export function sheetHeights(container: number, peek: number): SheetHeights {
  const full = Math.max(0, container);
  const visiblePeek = Math.min(full, peek);
  const half = Math.min(full, Math.max(visiblePeek, MIN_HALF_HEIGHT, Math.round(full / 2)));
  return { closed: 0, peek: visiblePeek, half, full };
}

/** Where the sheet lands when released. `velocity` is positive while the sheet is growing. */
export function settleSnap({ height, velocity, heights }: {
  height: number;
  velocity: number;
  heights: SheetHeights;
}): SheetSnap {
  if (velocity >= FLICK_VELOCITY) return ORDER.find((snap) => heights[snap] > height) ?? "full";
  if (velocity <= -FLICK_VELOCITY) return ORDER.findLast((snap) => heights[snap] < height) ?? "closed";
  return ORDER.reduce((nearest, snap) =>
    Math.abs(heights[snap] - height) < Math.abs(heights[nearest] - height) ? snap : nearest);
}

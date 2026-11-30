export const MIN_SPLIT_POSITION = 10;
export const MAX_SPLIT_POSITION = 90;
export const DEFAULT_SPLIT_POSITION = 50;

export function clampSplitPosition(position: number): number {
  return Math.min(MAX_SPLIT_POSITION, Math.max(MIN_SPLIT_POSITION, position));
}

export function splitPositionFromClientX(
  clientX: number,
  bounds: { left: number; width: number },
): number {
  if (bounds.width <= 0) return MIN_SPLIT_POSITION;
  return clampSplitPosition(((clientX - bounds.left) / bounds.width) * 100);
}

export function adjustSplitPosition(position: number, key: string, step = 2): number {
  if (key === "Home") return MIN_SPLIT_POSITION;
  if (key === "End") return MAX_SPLIT_POSITION;
  if (key === "ArrowLeft") return clampSplitPosition(position - step);
  if (key === "ArrowRight") return clampSplitPosition(position + step);
  return clampSplitPosition(position);
}

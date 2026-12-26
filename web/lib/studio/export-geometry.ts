import type { OutfitStudioDocument, StudioAspectRatio } from "./document";

type Size = { width: number; height: number };
type GradientStop = { color: string; offset: number };

export type StudioBackground = OutfitStudioDocument["background"];
export type ParsedGradient = { angle: number; stops: GradientStop[] };

export const EXPORT_WIDTH = 1600;

export function exportSize(aspectRatio: StudioAspectRatio): Size {
  const [width, height] = aspectRatio.split(":").map(Number) as [number, number];
  return { width: EXPORT_WIDTH, height: Math.round((EXPORT_WIDTH * height) / width) };
}

/** The largest size with the image's own proportions that fits the box, like CSS `object-fit: contain`. */
export function containSize(image: Size, box: Size): Size {
  const scale = Math.min(box.width / image.width, box.height / image.height);
  return { width: image.width * scale, height: image.height * scale };
}

/** Reads the `linear-gradient(<angle>deg, <hex> <percent>, …)` form that Studio templates use. */
export function parseLinearGradient(value: string): ParsedGradient | null {
  const match = /^linear-gradient\(\s*(-?\d+(?:\.\d+)?)deg\s*,(.+)\)$/i.exec(value.trim());
  if (!match) return null;
  const stops: GradientStop[] = [];
  for (const part of match[2]!.split(",")) {
    const stop = /^\s*(#[0-9a-f]{3,8})\s+(\d+(?:\.\d+)?)%\s*$/i.exec(part);
    if (!stop) return null;
    stops.push({ color: stop[1]!, offset: Math.min(1, Number(stop[2]) / 100) });
  }
  return stops.length >= 2 ? { angle: Number(match[1]), stops } : null;
}

/** Start and end points of a CSS gradient line, where 0deg points up and angles run clockwise. */
export function gradientLine(angle: number, { width, height }: Size) {
  const radians = (angle * Math.PI) / 180;
  const sin = Math.sin(radians);
  const cos = Math.cos(radians);
  const half = (Math.abs(width * sin) + Math.abs(height * cos)) / 2;
  return {
    x0: width / 2 - sin * half,
    y0: height / 2 + cos * half,
    x1: width / 2 + sin * half,
    y1: height / 2 - cos * half,
  };
}

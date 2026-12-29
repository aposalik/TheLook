import { drawableSize, loadDrawable, releaseDrawable } from "../drawable";
import type { StudioAspectRatio } from "./document";
import type { StudioNode } from "./editor";
import { containSize, exportSize, gradientLine, parseLinearGradient, type StudioBackground } from "./export-geometry";

function encode(canvas: HTMLCanvasElement, type: "image/webp" | "image/jpeg"): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("The browser could not encode the outfit preview.")),
      type,
      0.92,
    );
  });
}

/**
 * Safari can't write WebP and makes a PNG instead. With large garments that PNG passes the 4.5 MB Vercel
 * accepts per request, and the look isn't saved. A JPEG stays near 1 MB, but it has no transparency.
 */
export async function canvasToBlob(canvas: HTMLCanvasElement, transparent: boolean): Promise<Blob> {
  const picture = await encode(canvas, "image/webp");
  return picture.type === "image/webp" || transparent ? picture : encode(canvas, "image/jpeg");
}

function paintBackground(context: CanvasRenderingContext2D, background: StudioBackground) {
  const { width, height } = context.canvas;
  if (background.type === "transparent") return;
  // Canvas ignores a colour it cannot read, which leaves this default in place.
  context.fillStyle = "#f4f0e8";
  const gradient = background.type === "gradient" ? parseLinearGradient(background.value) : null;
  if (gradient) {
    const { x0, y0, x1, y1 } = gradientLine(gradient.angle, { width, height });
    const fill = context.createLinearGradient(x0, y0, x1, y1);
    gradient.stops.forEach(({ offset, color }) => fill.addColorStop(offset, color));
    context.fillStyle = fill;
  } else if (background.type === "solid") {
    context.fillStyle = background.value;
  }
  context.fillRect(0, 0, width, height);
}

/** Draws the canvas as Studio shows it: same shape, same background, garments never stretched. */
export async function exportStudioPreview(
  nodes: StudioNode[],
  { aspectRatio, background }: { aspectRatio: StudioAspectRatio; background: StudioBackground },
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  const size = exportSize(aspectRatio);
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas export is unavailable in this browser.");

  paintBackground(context, background);

  const ordered = nodes.slice().sort((a, b) => a.zIndex - b.zIndex);
  for (const node of ordered) {
    const drawable = await loadDrawable(node.item.image);
    const frame = { width: node.width * size.width, height: node.height * size.height };
    const { width, height } = containSize(drawableSize(drawable), frame);

    context.save();
    context.translate(node.x * size.width + frame.width / 2, node.y * size.height + frame.height / 2);
    context.rotate((node.rotation * Math.PI) / 180);
    context.shadowColor = "rgba(28, 24, 18, 0.12)";
    context.shadowBlur = 28;
    context.shadowOffsetY = 14;
    context.drawImage(drawable, -width / 2, -height / 2, width, height);
    context.restore();

    releaseDrawable(drawable);
  }

  return canvasToBlob(canvas, background.type === "transparent");
}

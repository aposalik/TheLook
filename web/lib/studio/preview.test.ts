import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { normalizeStudioPreview, StudioPreviewError } from "./preview";

async function dataUrl(format: "png" | "jpeg" | "webp") {
  const image = sharp({ create: { width: 8, height: 8, channels: 4, background: "#d6c4a8" } });
  const buffer = format === "png" ? await image.png().toBuffer() : format === "jpeg" ? await image.jpeg().toBuffer() : await image.webp().toBuffer();
  const mime = format === "jpeg" ? "image/jpeg" : `image/${format}`;
  return `data:${mime};base64,${buffer.toString("base64")}`;
}

test("normalizes browser PNG, JPEG, and WebP previews to verified WebP bytes", async () => {
  for (const format of ["png", "jpeg", "webp"] as const) {
    const output = await normalizeStudioPreview(await dataUrl(format));
    assert.ok(output);
    assert.equal((await sharp(output).metadata()).format, "webp");
  }
});

test("rejects unsupported MIME types and corrupted image bytes", async () => {
  await assert.rejects(() => normalizeStudioPreview("data:image/gif;base64,R0lGODlhAQABAIAAAAUEBA=="), StudioPreviewError);
  await assert.rejects(() => normalizeStudioPreview("data:image/png;base64,bm90LWEtcG5n"), /invalid or corrupted/);
});

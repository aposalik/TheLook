import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import sharp from "sharp";
import { toInlineDataUrl } from "./inline-image";

const VERCEL_BODY_LIMIT = 4_500_000;

/** Random pixels do not compress, which makes this the worst case for its size. */
function noisePng(width: number, height: number): Promise<Buffer> {
  return sharp(crypto.randomBytes(width * height * 4), { raw: { width, height, channels: 4 } }).png().toBuffer();
}

function decode(dataUrl: string): Buffer {
  return Buffer.from(dataUrl.split(",")[1]!, "base64");
}

test("small images pass through unchanged", async () => {
  const png = await noisePng(40, 30);
  const dataUrl = await toInlineDataUrl(png, "image/png");
  assert.match(dataUrl, /^data:image\/png;base64,/);
  assert.deepEqual(decode(dataUrl), png);
});

test("large images are shrunk to fit a response and keep transparency", async () => {
  const png = await noisePng(1600, 1200);
  assert.ok(png.length > VERCEL_BODY_LIMIT);
  const dataUrl = await toInlineDataUrl(png, "image/png");
  assert.match(dataUrl, /^data:image\/webp;base64,/);
  assert.ok(dataUrl.length < VERCEL_BODY_LIMIT);
  const metadata = await sharp(decode(dataUrl)).metadata();
  assert.deepEqual([metadata.width, metadata.height, metadata.hasAlpha], [1440, 1080, true]);
});

test("large files that are not images are refused", async () => {
  await assert.rejects(toInlineDataUrl(Buffer.alloc(3_000_001, 1), "image/png"), /Could not read that image/);
});

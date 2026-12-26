/** Turns a downloaded image into a data URL that fits in one function response. */
import sharp from "sharp";

// Vercel rejects function responses over 4.5 MB, and base64 adds a third.
const MAX_INLINE_BYTES = 3_000_000;
const MAX_EDGE = 1440;
const MAX_INPUT_PIXELS = 50_000_000;

export async function toInlineDataUrl(bytes: Buffer, contentType: string): Promise<string> {
  if (bytes.length <= MAX_INLINE_BYTES) return `data:${contentType};base64,${bytes.toString("base64")}`;

  let webp: Buffer;
  try {
    // WebP keeps the transparency that product cutouts rely on.
    webp = await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer();
  } catch {
    throw new Error("Could not read that image. Try a smaller JPG, PNG, or WebP.");
  }
  if (webp.length > MAX_INLINE_BYTES) throw new Error("That image is too large. Try a smaller one.");
  return `data:image/webp;base64,${webp.toString("base64")}`;
}

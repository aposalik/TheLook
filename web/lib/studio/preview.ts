import sharp from "sharp";

const MAX_INPUT_BYTES = 10_000_000;
const MAX_OUTPUT_BYTES = 10_000_000;
const MAX_INPUT_PIXELS = 20_000_000;
const SUPPORTED_MIME_TYPES = new Set(["image/webp", "image/png", "image/jpeg"]);

export class StudioPreviewError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StudioPreviewError";
  }
}

export async function normalizeStudioPreview(value: unknown): Promise<Buffer | null> {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") {
    throw new StudioPreviewError("Preview must be a PNG, JPEG, or WebP data URL.");
  }

  const match = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(value);
  if (!match || !SUPPORTED_MIME_TYPES.has(match[1]!.toLowerCase())) {
    throw new StudioPreviewError("Preview must be a PNG, JPEG, or WebP data URL.");
  }

  const input = Buffer.from(match[2]!, "base64");
  if (!input.length || input.length > MAX_INPUT_BYTES) {
    throw new StudioPreviewError("Preview exceeds the 10 MB limit.");
  }

  try {
    const image = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" });
    const metadata = await image.metadata();
    if (!metadata.format || !["webp", "png", "jpeg"].includes(metadata.format)) {
      throw new StudioPreviewError("Preview contains an unsupported image format.");
    }
    const output = await image.rotate().webp({ quality: 92 }).toBuffer();
    if (!output.length || output.length > MAX_OUTPUT_BYTES) {
      throw new StudioPreviewError("Normalized preview exceeds the 10 MB limit.");
    }
    return output;
  } catch (error) {
    if (error instanceof StudioPreviewError) throw error;
    throw new StudioPreviewError("Preview image data is invalid or corrupted.");
  }
}

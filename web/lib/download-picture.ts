import { localToday } from "./planned-outfits";

/** Safari can't write WebP, so its exports are a PNG or a JPEG and the ending follows the file. */
const ENDINGS: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg" };

export function pictureFileName(name: string, type: string, now = new Date()): string {
  return `${name}-${localToday(now)}.${ENDINGS[type] ?? "webp"}`;
}

export function downloadPicture(picture: Blob, name: string): void {
  const url = URL.createObjectURL(picture);
  const link = document.createElement("a");
  link.href = url;
  link.download = pictureFileName(name, picture.type);
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

import { localToday } from "./planned-outfits";

/** Safari can't write WebP and makes a PNG instead, so the ending follows the file. */
export function pictureFileName(name: string, type: string, now = new Date()): string {
  return `${name}-${localToday(now)}.${type === "image/png" ? "png" : "webp"}`;
}

export function downloadPicture(picture: Blob, name: string): void {
  const url = URL.createObjectURL(picture);
  const link = document.createElement("a");
  link.href = url;
  link.download = pictureFileName(name, picture.type);
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

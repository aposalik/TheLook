export type Drawable = ImageBitmap | HTMLImageElement;

/** Loads an image so that a canvas can draw it and still be exported. */
export async function loadDrawable(source: string): Promise<Drawable> {
  try {
    const response = await fetch(source, { cache: "force-cache" });
    if (!response.ok) throw new Error(`Image request failed (${response.status})`);
    return await createImageBitmap(await response.blob());
  } catch (fetchError) {
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onload = () => resolve(image);
      image.onerror = () => reject(fetchError instanceof Error ? fetchError : new Error("Image could not be loaded"));
      image.src = source;
    });
  }
}

export function drawableSize(drawable: Drawable) {
  return drawable instanceof HTMLImageElement
    ? { width: drawable.naturalWidth, height: drawable.naturalHeight }
    : { width: drawable.width, height: drawable.height };
}

export function releaseDrawable(drawable: Drawable) {
  if (drawable instanceof ImageBitmap) drawable.close();
}

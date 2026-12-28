export type Drawable = ImageBitmap | HTMLImageElement;

/** A download that goes quiet reports no error, and an export would wait for it without end. */
const LOAD_LIMIT_MS = 30_000;

/** Loads an image so that a canvas can draw it and still be exported. */
export async function loadDrawable(source: string): Promise<Drawable> {
  const limit = AbortSignal.timeout(LOAD_LIMIT_MS);
  try {
    const response = await fetch(source, { cache: "force-cache", signal: limit });
    if (!response.ok) throw new Error(`Image request failed (${response.status})`);
    return await createImageBitmap(await response.blob());
  } catch (cause) {
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const fail = () => reject(new Error("A picture could not be loaded. Check your connection and try again.", { cause }));
      if (limit.aborted) return fail();
      limit.addEventListener("abort", fail);
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onload = () => resolve(image);
      image.onerror = fail;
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

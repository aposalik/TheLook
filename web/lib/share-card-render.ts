import { drawableSize, loadDrawable, releaseDrawable, type Drawable } from "./drawable";
import {
  composeShareCard, edgeColor, MAX_CARD_PIECES,
  type CardFont, type CardLayer, type CardLook, type MeasureText, type ShareCardDesign, type ShareCardFormat,
} from "./share-card";

const FAMILIES = { display: "TheLook Display", sans: "TheLook Sans" } as const;
const LATIN = "U+0000-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2212";
const LATIN_EXT = "U+0100-0130, U+0132-0151, U+0154-02BA, U+1E00-1EFF, U+20A0-20AB, U+20AD-20C0";
const FONT_FILES = [
  [FAMILIES.display, "bodoni-moda-latin-wght-normal", "400 900", LATIN],
  [FAMILIES.display, "bodoni-moda-latin-ext-wght-normal", "400 900", LATIN_EXT],
  [FAMILIES.sans, "jost-latin-wght-normal", "100 900", LATIN],
  [FAMILIES.sans, "jost-latin-ext-wght-normal", "100 900", LATIN_EXT],
] as const;

let fonts: Promise<void> | null = null;

/** A canvas never waits for web fonts, so they must be ready before anything is measured. */
function loadFonts(): Promise<void> {
  fonts ??= Promise.all(FONT_FILES.map(async ([family, file, weight, unicodeRange]) => {
    document.fonts.add(await new FontFace(family, `url(/fonts/${file}.woff2)`, { weight, unicodeRange }).load());
  })).then(() => undefined, (cause) => { fonts = null; throw cause; });
  return fonts;
}

export type ShareCardSource = {
  image: string;
  photo: boolean;
  pieces: Array<{ title: string; color?: string | null; image?: string | null }>;
};

export type ShareCardAssets = {
  look: Drawable;
  mark: Drawable;
  pieces: Array<Drawable | null>;
  backdrop: string | null;
  source: ShareCardSource;
};

function context2d(width: number, height: number, options?: CanvasRenderingContext2DSettings) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", options);
  if (!context) throw new Error("This browser can't create images.");
  return context;
}

function sampleBackdrop(image: Drawable) {
  const size = { width: 48, height: 48 };
  const context = context2d(size.width, size.height, { willReadFrequently: true });
  context.drawImage(image, 0, 0, size.width, size.height);
  return edgeColor(context.getImageData(0, 0, size.width, size.height).data, size);
}

/** Loads everything the designs need once, so switching design or editing the title redraws at once. */
export async function loadShareCardAssets(source: ShareCardSource): Promise<ShareCardAssets> {
  const [look, mark, pieces] = await Promise.all([
    loadDrawable(source.image),
    loadDrawable("/brand/thelook-mark-ink.png"),
    // A garment photo that can't be loaded becomes a colour tile instead of blocking the image.
    Promise.all(source.pieces.slice(0, MAX_CARD_PIECES).map((piece) => (piece.image ? loadDrawable(piece.image).catch(() => null) : null))),
    loadFonts(),
  ]);
  return { look, mark, pieces, backdrop: sampleBackdrop(look), source };
}

export function releaseShareCardAssets({ look, mark, pieces }: ShareCardAssets) {
  for (const drawable of [look, mark, ...pieces]) if (drawable) releaseDrawable(drawable);
}

const fontValue = ({ family, weight, size }: CardFont) => `${weight} ${size}px "${FAMILIES[family]}", ${family === "display" ? "Didot, Georgia, serif" : "Futura, system-ui, sans-serif"}`;

function drawLayer(context: CanvasRenderingContext2D, layer: CardLayer, assets: ShareCardAssets) {
  if (layer.kind === "text") {
    context.font = fontValue(layer.font);
    context.fillStyle = layer.color;
    if (!layer.tracking) { context.fillText(layer.text, layer.x, layer.y); return; }
    // Safari has no canvas letter-spacing, so spaced text is drawn one letter at a time.
    let x = layer.x;
    for (const letter of Array.from(layer.text)) {
      context.fillText(letter, x, layer.y);
      x += context.measureText(letter).width + layer.tracking;
    }
    return;
  }
  const { box } = layer;
  if (layer.kind === "mark") {
    const { width, height } = drawableSize(assets.mark);
    const tinted = context2d(width, height);
    tinted.drawImage(assets.mark, 0, 0);
    tinted.globalCompositeOperation = "source-in";
    tinted.fillStyle = layer.color;
    tinted.fillRect(0, 0, width, height);
    context.drawImage(tinted.canvas, box.x, box.y, box.width, box.height);
    return;
  }
  context.beginPath();
  context.roundRect(box.x, box.y, box.width, box.height, layer.radius);
  if (layer.kind === "fill") {
    context.fillStyle = layer.color;
    context.fill();
    if (layer.outline) {
      context.globalAlpha = 0.25;
      context.strokeStyle = layer.outline;
      context.lineWidth = 2;
      context.stroke();
      context.globalAlpha = 1;
    }
    return;
  }
  const drawable = layer.image === "look" ? assets.look : assets.pieces[layer.image];
  if (!drawable) return;
  const { source } = layer;
  context.save();
  context.clip();
  context.drawImage(drawable, source.x, source.y, source.width, source.height, box.x, box.y, box.width, box.height);
  context.restore();
}

export async function renderShareCard(assets: ShareCardAssets, options: { title: string; design: ShareCardDesign; format: ShareCardFormat }): Promise<Blob> {
  const look: CardLook = {
    title: options.title.trim(),
    image: drawableSize(assets.look),
    photo: assets.source.photo,
    backdrop: assets.backdrop,
    date: new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
    pieces: assets.source.pieces.map((piece, index) => {
      const drawable = assets.pieces[index];
      return { title: piece.title, color: piece.color ?? null, image: drawable ? drawableSize(drawable) : null };
    }),
  };
  const ruler = context2d(1, 1);
  const measure: MeasureText = (text, font) => {
    ruler.font = fontValue(font);
    return ruler.measureText(text).width;
  };
  const card = composeShareCard(look, options.design, options.format, measure);
  const context = context2d(card.width, card.height);
  context.imageSmoothingQuality = "high";
  context.fillStyle = card.background;
  context.fillRect(0, 0, card.width, card.height);
  for (const layer of card.layers) drawLayer(context, layer, assets);
  return new Promise((resolve, reject) => {
    // Social apps handle JPEG everywhere, while some still reject WebP.
    context.canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("This browser couldn't create the image."))), "image/jpeg", 0.92);
  });
}

/**
 * Layout for the images people post on social media. Everything here is pure: it turns a
 * look into an ordered list of layers, and `share-card-render.ts` draws them on a canvas.
 */

export type ShareCardDesign = "minimal" | "cover" | "breakdown";
export type ShareCardFormat = "story" | "post";

type Size = { width: number; height: number };
export type CardBox = Size & { x: number; y: number };
export type CardFont = { family: "display" | "sans"; weight: number; size: number };
export type MeasureText = (text: string, font: CardFont) => number;

export type CardPiece = { title: string; color: string | null; image: Size | null };
export type CardLook = {
  title: string;
  image: Size;
  /** A try-on photo of a person, rather than a Studio canvas with garments up to its edges. */
  photo: boolean;
  /** Set when the picture has one flat colour along its edges, so the page can continue it. */
  backdrop: string | null;
  pieces: CardPiece[];
  date: string;
};

export type CardLayer =
  | { kind: "fill"; box: CardBox; color: string; radius: number; outline?: string }
  | { kind: "image"; image: "look" | number; box: CardBox; source: CardBox; radius: number }
  | { kind: "text"; text: string; x: number; y: number; width: number; font: CardFont; color: string; tracking: number }
  | { kind: "mark"; box: CardBox; color: string };
export type ShareCard = Size & { background: string; layers: CardLayer[] };

/** Story apps cover the top and bottom of the screen, so text and the logo stay between `top` and `bottom`. */
export const CARD_FRAMES: Record<ShareCardFormat, Size & { top: number; bottom: number }> = {
  story: { width: 1080, height: 1920, top: 250, bottom: 1580 },
  post: { width: 1080, height: 1350, top: 72, bottom: 1278 },
};

export const MAX_CARD_PIECES = 6;

const INK = "#1A1A1A";
const PAPER = "#F7F5F0";
const MARGIN = 72;
/** People stand in the middle of a photo, so its sides may be trimmed. Heads and shoes never are. */
const SIDE_TRIM = 0.28;
const NARROW_SIDE_TRIM = 0.35;
const MARK: Size = { width: 339, height: 210 };
const CAP_HEIGHT = 0.7;
const DESCENT = 0.24;

const HEX_RE = /^#[0-9a-f]{6}$/i;
const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
const toHex = (rgb: number[]) => `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;

function luminance(hex: string) {
  const [r, g, b] = channels(hex).map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

export const inkOn = (background: string) => (contrast(INK, background) >= contrast(PAPER, background) ? INK : PAPER);

/** The shared colour of an image's outer pixels, or null when the edge shows a scene or is transparent. */
export function edgeColor(pixels: ArrayLike<number>, { width, height }: Size): string | null {
  const edge: number[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) edge.push((y * width + x) * 4);
    }
  }
  if (!edge.length || edge.some((at) => pixels[at + 3]! < 250)) return null;
  const mean = [0, 1, 2].map((channel) => edge.reduce((sum, at) => sum + pixels[at + channel]!, 0) / edge.length);
  return edge.every((at) => mean.every((value, channel) => Math.abs(pixels[at + channel]! - value) <= 8)) ? toHex(mean) : null;
}

/** A cover takes the colour of the outfit's first colourful garment, deepened so that text stays readable. */
export function coverColor(pieces: CardPiece[]): string {
  const color = pieces.map((piece) => piece.color).find((value) => {
    if (!value || !HEX_RE.test(value)) return false;
    const rgb = channels(value);
    return Math.max(...rgb) - Math.min(...rgb) >= 24;
  });
  if (!color) return INK;
  let rgb: number[] = channels(color);
  while (contrast(toHex(rgb), PAPER) < 7) rgb = rgb.map((value) => value * 0.94);
  return toHex(rgb);
}

/** Largest placement of an image in a box that trims no more than `sideTrim` of its width and none of its height. */
export function placeImage(image: Size, box: CardBox, sideTrim: number, align: { x: number; y: number } = { x: 0.5, y: 0.5 }): { box: CardBox; source: CardBox } {
  const visible = Math.min(1, Math.max(1 - sideTrim, (box.width / box.height) / (image.width / image.height)));
  const source = { x: (image.width * (1 - visible)) / 2, y: 0, width: image.width * visible, height: image.height };
  const scale = Math.min(box.width / source.width, box.height / source.height);
  const width = source.width * scale;
  const height = source.height * scale;
  return { source, box: { x: box.x + (box.width - width) * align.x, y: box.y + (box.height - height) * align.y, width, height } };
}

const letters = (text: string) => Array.from(text.normalize("NFC"));

/** Greedy wrapping. `clean` is false when a word had to be split or the text was cut short. */
export function wrapText(text: string, font: CardFont, maxWidth: number, maxLines: number, measure: MeasureText): { lines: string[]; clean: boolean } {
  const lines: string[] = [];
  let clean = true;
  let line = "";
  for (const word of text.normalize("NFC").split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (measure(joined, font) <= maxWidth) { line = joined; continue; }
    if (line) lines.push(line);
    line = "";
    for (const letter of letters(word)) {
      if (line && measure(line + letter, font) > maxWidth) { lines.push(line); line = ""; clean = false; }
      line += letter;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return { lines, clean };
  let last = letters(lines[maxLines - 1]!);
  while (last.length > 1 && measure(`${last.join("").trimEnd()}…`, font) > maxWidth) last = last.slice(0, -1);
  return { lines: [...lines.slice(0, maxLines - 1), `${last.join("").trimEnd()}…`], clean: false };
}

/** Narrows a wrapped text while its line count holds, so the last line isn't left with a single word. */
function balanceText(text: string, font: CardFont, maxWidth: number, maxLines: number, measure: MeasureText) {
  let best = wrapText(text, font, maxWidth, maxLines, measure);
  for (let width = maxWidth * 0.95; best.clean && best.lines.length > 1 && width > maxWidth * 0.4; width -= maxWidth * 0.05) {
    const next = wrapText(text, font, width, maxLines, measure);
    if (!next.clean || next.lines.length !== best.lines.length) break;
    best = next;
  }
  return best;
}

type TextStyle = { family: CardFont["family"]; weight: number; sizes: number[]; leading: number; maxLines: number };
type TextBlock = Size & { font: CardFont; lines: Array<{ text: string; width: number }>; leading: number };

const TITLE: TextStyle = { family: "display", weight: 500, sizes: [84, 76, 68, 60, 52], leading: 1.14, maxLines: 2 };

/** Sets text at the largest listed size that wraps cleanly, or at the smallest size when none does. */
function setText(text: string, style: TextStyle, maxWidth: number, measure: MeasureText): TextBlock {
  let block: TextBlock | null = null;
  for (const size of style.sizes) {
    const font = { family: style.family, weight: style.weight, size };
    const { lines, clean } = balanceText(text, font, maxWidth, style.maxLines, measure);
    const measured = lines.map((value) => ({ text: value, width: measure(value, font) }));
    block = {
      font, leading: style.leading, lines: measured,
      width: Math.max(0, ...measured.map(({ width }) => width)),
      height: lines.length ? size * (CAP_HEIGHT + DESCENT + (lines.length - 1) * style.leading) : 0,
    };
    if (clean) break;
  }
  return block!;
}

/** Places a block with its capitals starting at `y`. `align` 0 is left of `x`, 0.5 centred on it. */
function drawText(block: TextBlock, x: number, y: number, color: string, align = 0): CardLayer[] {
  return block.lines.map(({ text, width }, index) => ({
    kind: "text", text, width, color, font: block.font, tracking: 0,
    x: x - width * align,
    y: y + block.font.size * (CAP_HEIGHT + index * block.leading),
  }));
}

function trackedText(text: string, font: CardFont, tracking: number, x: number, baseline: number, color: string, measure: MeasureText, align = 0): Extract<CardLayer, { kind: "text" }> {
  const glyphs = letters(text);
  const width = glyphs.reduce((sum, glyph) => sum + measure(glyph, font), 0) + tracking * (glyphs.length - 1);
  return { kind: "text", text, width, color, font, tracking, x: x - width * align, y: baseline };
}

const SIGNATURE_HEIGHT = 72;
const STACKED_SIGNATURE_HEIGHT = 158;

/** The hanger mark with "Made with THELOOK" beside it, or below it in a narrow column. Every design carries it. */
function signature(x: number, y: number, color: string, measure: MeasureText, { align = 0, stacked = false } = {}): CardLayer[] {
  const markWidth = (SIGNATURE_HEIGHT * MARK.width) / MARK.height;
  const textX = stacked ? 0 : markWidth + 24;
  const textY = stacked ? y + STACKED_SIGNATURE_HEIGHT - SIGNATURE_HEIGHT : y;
  const made = trackedText("Made with", { family: "sans", weight: 400, size: 26 }, 0.5, 0, textY + 25, color, measure);
  const name = trackedText("THELOOK", { family: "sans", weight: 500, size: 36 }, 7, 0, textY + 64, color, measure);
  const left = x - (textX + Math.max(made.width, name.width)) * align;
  return [
    { kind: "mark", box: { x: left, y, width: markWidth, height: SIGNATURE_HEIGHT }, color },
    { ...made, x: left + textX },
    { ...name, x: left + textX },
  ];
}

export function composeShareCard(look: CardLook, design: ShareCardDesign, format: ShareCardFormat, measure: MeasureText): ShareCard {
  const compose = { minimal, cover, breakdown }[design];
  const { width, height } = CARD_FRAMES[format];
  return { width, height, ...compose(look, format, measure) };
}

type Composition = Pick<ShareCard, "background" | "layers">;

function minimal(look: CardLook, format: ShareCardFormat, measure: MeasureText): Composition {
  const frame = CARD_FRAMES[format];
  const background = look.backdrop ?? PAPER;
  const ink = inkOn(background);
  const side = look.backdrop ? 40 : 108;
  const trim = look.photo && !look.backdrop ? SIDE_TRIM : 0;
  const title = setText(look.title, TITLE, frame.width - MARGIN * 2, measure);
  const titleGap = look.backdrop ? 36 : 56;
  const text = (title.height ? titleGap + title.height : 0) + 48 + SIGNATURE_HEIGHT;
  const top = format === "story" ? 190 : look.backdrop ? 40 : 72;
  const photo = placeImage(look.image, { x: side, y: top, width: frame.width - side * 2, height: frame.bottom - top - text }, trim, { x: 0.5, y: 0 });
  // Short pictures would leave a hole above the logo, so the whole group moves to the middle.
  photo.box.y += (frame.bottom - top - text - photo.box.height) / 2;
  const titleTop = photo.box.y + photo.box.height + titleGap;
  return {
    background,
    layers: [
      { kind: "image", image: "look", ...photo, radius: 0 },
      ...drawText(title, frame.width / 2, titleTop, ink, 0.5),
      ...signature(frame.width / 2, photo.box.y + photo.box.height + text - SIGNATURE_HEIGHT, ink, measure, { align: 0.5 }),
    ],
  };
}

const LABEL: TextStyle = { family: "sans", weight: 400, sizes: [30], leading: 1.2, maxLines: 2 };

function cover(look: CardLook, format: ShareCardFormat, measure: MeasureText): Composition {
  const frame = CARD_FRAMES[format];
  const accent = coverColor(look.pieces);
  const background = look.backdrop ?? accent;
  const ink = inkOn(background);
  const right = frame.width - MARGIN;
  const kicker: CardFont = { family: "sans", weight: 400, size: 28 };
  const masthead: CardFont = { family: "display", weight: 500, size: 100 };
  masthead.size *= (right - MARGIN) / measure("THELOOK", masthead);
  const mastheadColor = look.backdrop && contrast(accent, background) >= 4.5 ? accent : ink;
  const baseline = frame.top + 60 + masthead.size * CAP_HEIGHT;
  const layers: CardLayer[] = [
    trackedText(look.date, kicker, 1, MARGIN, frame.top + 20, ink, measure),
    trackedText("The outfit issue", kicker, 1, right, frame.top + 20, ink, measure, 1),
    { kind: "text", text: "THELOOK", x: MARGIN, y: baseline, width: right - MARGIN, font: masthead, color: mastheadColor, tracking: 0 },
  ];
  const top = baseline + 44;

  if (look.backdrop || !look.photo) {
    // Nothing can be trimmed here, so the picture takes the full width and the cover lines sit below it.
    const title = setText(look.title, { ...TITLE, sizes: [72, 64, 56, 48] }, 560, measure);
    const lines = coverLines(look.pieces, 320, 216, measure);
    const footer = Math.max(title.height + 48 + SIGNATURE_HEIGHT, lines.height);
    const side = look.backdrop ? 0 : MARGIN;
    const photo = placeImage(look.image, { x: side, y: top, width: frame.width - side * 2, height: frame.bottom - footer - 40 - top }, 0);
    return {
      background,
      layers: [
        ...layers,
        { kind: "image", image: "look", ...photo, radius: 0 },
        ...drawText(title, MARGIN, frame.bottom - footer, ink),
        ...signature(MARGIN, frame.bottom - SIGNATURE_HEIGHT, ink, measure),
        ...lines.draw(right - 320, frame.bottom - footer, ink),
      ],
    };
  }

  const column = 262;
  const photoX = MARGIN + column + 36;
  const photo = placeImage(look.image, { x: photoX, y: top, width: frame.width - photoX, height: frame.height - top }, NARROW_SIDE_TRIM, { x: 1, y: 0 });
  const title = setText(look.title, { ...TITLE, sizes: [64, 56, 48, 42], maxLines: 5 }, column, measure);
  const signatureTop = frame.bottom - STACKED_SIGNATURE_HEIGHT;
  const lines = coverLines(look.pieces, column, signatureTop - 72 - top - title.height - 56, measure);
  return {
    background,
    layers: [
      ...layers,
      { kind: "image", image: "look", ...photo, radius: 0 },
      ...drawText(title, MARGIN, top, ink),
      ...lines.draw(MARGIN, signatureTop - 72 - lines.height, ink),
      ...signature(MARGIN, signatureTop, ink, measure, { stacked: true }),
    ],
  };
}

/** Garment names set one under another, as many as fit the height. */
function coverLines(pieces: CardPiece[], width: number, maxHeight: number, measure: MeasureText) {
  const gap = 24;
  const blocks: TextBlock[] = [];
  let height = 0;
  for (const piece of pieces) {
    const block = setText(piece.title, LABEL, width, measure);
    const next = height + (blocks.length ? gap : 0) + block.height;
    if (next > maxHeight) break;
    blocks.push(block);
    height = next;
  }
  const draw = (x: number, top: number, color: string) => {
    let y = top;
    return blocks.flatMap((block) => {
      const layers = drawText(block, x, y, color);
      y += block.height + gap;
      return layers;
    });
  };
  return { height, draw };
}

function breakdown(look: CardLook, format: ShareCardFormat, measure: MeasureText): Composition {
  if (!look.pieces.length) return minimal(look, format, measure);
  const frame = CARD_FRAMES[format];
  const background = look.backdrop ?? PAPER;
  const ink = inkOn(background);
  const title = setText(look.title, { ...TITLE, sizes: [76, 68, 60, 52] }, frame.width - MARGIN * 2, measure);
  const top = frame.top + (title.height ? title.height + 36 : 0);
  const available = frame.bottom - SIGNATURE_HEIGHT - 48 - top;
  const shown = look.pieces.slice(0, MAX_CARD_PIECES);
  const hidden = look.pieces.length - shown.length;
  const content = look.backdrop || !look.photo
    ? pieceList(look, shown, top, available, ink, measure)
    : pieceTiles(look, shown, top, available, ink, measure);
  const layers = [...drawText(title, MARGIN, frame.top, ink), ...content.layers, ...signature(MARGIN, content.bottom + 48, ink, measure)];
  if (hidden) layers.push(...drawText(setText(`+${hidden} more`, LABEL, 300, measure), frame.width - MARGIN, content.bottom + 48 + SIGNATURE_HEIGHT - 28, ink, 1));
  // Whatever height the photo leaves unused is shared between the top and the bottom.
  const shift = (top + available - content.bottom) / 2;
  return { background, layers: layers.map((layer) => ("box" in layer ? { ...layer, box: { ...layer.box, y: layer.box.y + shift } } : { ...layer, y: layer.y + shift })) };
}

type Content = { layers: CardLayer[]; bottom: number };

/** The photo beside a tile for each garment. */
function pieceTiles(look: CardLook, pieces: CardPiece[], top: number, available: number, ink: string, measure: MeasureText): Content {
  const columns = pieces.length > 3 ? 2 : 1;
  const rows = Math.ceil(pieces.length / columns);
  const width = columns === 2 ? 206 : 320;
  const gap = { x: 24, y: 28 };
  const label = 88;
  const gridX = CARD_FRAMES.post.width - MARGIN - width * columns - gap.x * (columns - 1);
  const photo = placeImage(look.image, { x: MARGIN, y: top, width: gridX - 36 - MARGIN, height: available }, NARROW_SIDE_TRIM, { x: 0.5, y: 0 });
  const height = Math.min(available, Math.max(photo.box.height, rows * 290));
  const rowHeight = (height - gap.y * (rows - 1)) / rows;
  const layers: CardLayer[] = [{ kind: "image", image: "look", ...photo, radius: 0 }];
  pieces.forEach((piece, index) => {
    const x = gridX + (index % columns) * (width + gap.x);
    const y = top + Math.floor(index / columns) * (rowHeight + gap.y);
    const tile = { x, y, width, height: rowHeight - label };
    layers.push({ kind: "fill", box: tile, color: piece.image ? "#FFFFFF" : piece.color ?? "#E8E3DB", radius: 20 });
    if (piece.image) {
      layers.push({ kind: "image", image: index, ...placeImage(piece.image, { x: x + 20, y: y + 20, width: width - 40, height: tile.height - 40 }, 0), radius: 0 });
      if (piece.color) layers.push(swatch(piece.color, x + 14, y + tile.height - 42, INK));
    }
    layers.push(...drawText(setText(piece.title, LABEL, width, measure), x, y + tile.height + 18, ink));
  });
  return { layers, bottom: top + height };
}

/** The picture already shows every garment, so they are only named below it, in two columns. */
function pieceList(look: CardLook, pieces: CardPiece[], top: number, available: number, ink: string, measure: MeasureText): Content {
  const frameWidth = CARD_FRAMES.post.width;
  const columnWidth = (frameWidth - MARGIN * 2 - 48) / 2;
  const names = pieces.map((piece) => setText(piece.title, LABEL, columnWidth - 48, measure));
  const rowHeights: number[] = [];
  names.forEach(({ height }, index) => { rowHeights[index >> 1] = Math.max(rowHeights[index >> 1] ?? 0, height); });
  const listHeight = rowHeights.reduce((sum, height) => sum + height, 0) + 26 * (rowHeights.length - 1);
  const side = look.backdrop ? 0 : MARGIN;
  const listTop = top + available - listHeight;
  const photo = placeImage(look.image, { x: side, y: top, width: frameWidth - side * 2, height: available - listHeight - 44 }, 0);
  const layers: CardLayer[] = [{ kind: "image", image: "look", ...photo, radius: 0 }];
  names.forEach((name, index) => {
    const x = MARGIN + (index % 2) * (columnWidth + 48);
    const y = listTop + rowHeights.slice(0, index >> 1).reduce((sum, height) => sum + height + 26, 0);
    const { color } = pieces[index]!;
    if (color) layers.push(swatch(color, x, y - 3, ink));
    layers.push(...drawText(name, x + 48, y, ink));
  });
  return { layers, bottom: top + available };
}

const swatch = (color: string, x: number, y: number, outline: string): CardLayer => ({ kind: "fill", box: { x, y, width: 28, height: 28 }, color, radius: 14, outline });

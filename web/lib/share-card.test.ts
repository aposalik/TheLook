import assert from "node:assert/strict";
import test from "node:test";
import {
  CARD_FRAMES, composeShareCard, contrast, coverColor, edgeColor, inkOn, placeImage, wrapText,
  type CardBox, type CardLayer, type CardLook, type MeasureText, type ShareCardDesign, type ShareCardFormat,
} from "./share-card";

const DESIGNS: ShareCardDesign[] = ["minimal", "cover", "breakdown"];
const FORMATS: ShareCardFormat[] = ["story", "post"];
const measure: MeasureText = (text, { size }) => Array.from(text).reduce((sum, letter) => sum + size * (/[A-ZÇĞİÖŞÜ]/.test(letter) ? 0.68 : 0.5), 0);

const NAMES = ["Navy merino crew neck sweater", "Jeans", "Kahverengi bol paça kumaş pantolon", "Supercalifragilisticexpialidocious", "Bag", "Red low-top sneakers", "Cap", "Watch"];
const pieces = (count: number) => Array.from({ length: count }, (_, index) => ({
  title: NAMES[index % NAMES.length]!,
  color: index % 3 ? "#1E2A44" : null,
  image: index % 2 ? { width: 300, height: 700 } : null,
}));
const look = (overrides: Partial<CardLook> = {}): CardLook => ({
  title: "Lakeside Sunday", image: { width: 900, height: 1200 }, photo: true, backdrop: null, pieces: pieces(3), date: "December 2026", ...overrides,
});

type TextLayer = Extract<CardLayer, { kind: "text" }>;
const texts = (layers: CardLayer[]) => layers.filter((layer): layer is TextLayer => layer.kind === "text");
const lookLayer = (layers: CardLayer[]) => layers.find((layer): layer is Extract<CardLayer, { kind: "image" }> => layer.kind === "image" && layer.image === "look")!;
const inkBox = (layer: TextLayer): CardBox => ({ x: layer.x, y: layer.y - layer.font.size * 0.7, width: layer.width, height: layer.font.size * 0.92 });
const overlaps = (a: CardBox, b: CardBox) => a.x + 1 < b.x + b.width && b.x + 1 < a.x + a.width && a.y + 1 < b.y + b.height && b.y + 1 < a.y + a.height;

function everyCard(visit: (look: CardLook, layers: CardLayer[], format: ShareCardFormat, label: string) => void) {
  const images = [{ width: 900, height: 1600 }, { width: 900, height: 1200 }, { width: 1600, height: 1600 }, { width: 1600, height: 900 }];
  const titles = ["", "Lakeside Sunday", "Göl kenarında uzun ve güneşli bir pazar günü için rahat kıyafet", "x".repeat(120)];
  const kinds = [{ photo: true, backdrop: null }, { photo: true, backdrop: "#f4f0e8" }, { photo: false, backdrop: "#22262e" }, { photo: false, backdrop: null }];
  for (const image of images) for (const title of titles) for (const kind of kinds) for (const count of [0, 1, 2, 3, 4, 5, 6, 12]) {
    const input = look({ image, title, pieces: pieces(count), ...kind });
    for (const design of DESIGNS) for (const format of FORMATS) {
      const label = `${design}/${format} ${image.width}x${image.height} "${title.slice(0, 12)}" ${JSON.stringify(kind)} ${count} pieces`;
      visit(input, composeShareCard(input, design, format, measure).layers, format, label);
    }
  }
}

test("every card keeps its text and logo inside the area that story apps leave uncovered", () => {
  everyCard((_, layers, format, label) => {
    const frame = CARD_FRAMES[format];
    for (const layer of layers) {
      if (layer.kind !== "text" && layer.kind !== "mark") continue;
      const box = layer.kind === "text" ? inkBox(layer) : layer.box;
      const name = `${label}: ${layer.kind === "text" ? layer.text : "mark"}`;
      assert.ok(box.x >= 71 && box.x + box.width <= frame.width - 71, `${name} leaves the side margins`);
      assert.ok(box.y >= frame.top - 1 && box.y + box.height <= frame.bottom + 1, `${name} leaves the safe area`);
    }
  });
});

test("no card draws text over the picture, a garment tile or other text", () => {
  everyCard((_, layers, _format, label) => {
    const lines = texts(layers);
    const blocks = layers.flatMap((layer) => (layer.kind === "text" ? [] : [layer.box]));
    lines.forEach((line, index) => {
      const box = inkBox(line);
      assert.ok(!blocks.some((block) => overlaps(box, block)), `${label}: "${line.text}" covers an image`);
      assert.ok(!lines.slice(index + 1).some((other) => overlaps(box, inkBox(other))), `${label}: "${line.text}" covers other text`);
    });
  });
});

test("every card says that it was made with TheLook", () => {
  everyCard((_, layers, _format, label) => {
    const words = texts(layers).map(({ text }) => text);
    assert.ok(words.includes("Made with") && words.includes("THELOOK"), label);
    assert.ok(layers.some(({ kind }) => kind === "mark"), label);
  });
});

test("the picture keeps its full height and proportions, and a Studio canvas keeps its full width", () => {
  everyCard((input, layers, _format, label) => {
    const { box, source } = lookLayer(layers);
    assert.ok(box.width > 150 && box.height > 150, `${label}: the picture is too small`);
    assert.equal(source.height, input.image.height, label);
    assert.ok(Math.abs(box.width / box.height - source.width / source.height) < 0.001, `${label}: the picture is stretched`);
    assert.ok(source.width >= input.image.width * (input.photo && !input.backdrop ? 0.64 : 1), `${label}: too much is trimmed`);
  });
});

test("a breakdown counts the garments it has no room for", () => {
  const words = (count: number) => texts(composeShareCard(look({ pieces: pieces(count) }), "breakdown", "post", measure).layers).map(({ text }) => text);
  assert.ok(words(8).includes("+2 more"));
  assert.ok(!words(6).some((text) => text.startsWith("+")));
});

test("placeImage trims only the sides, and only up to the limit", () => {
  const box = { x: 0, y: 0, width: 100, height: 200 };
  const wide = placeImage({ width: 200, height: 200 }, box, 0.25);
  assert.deepEqual(wide.source, { x: 25, y: 0, width: 150, height: 200 });
  assert.ok(wide.box.width === 100 && Math.abs(wide.box.height - 400 / 3) < 0.001 && Math.abs(wide.box.y - 100 / 3) < 0.001);
  const tall = placeImage({ width: 100, height: 400 }, box, 0.25);
  assert.deepEqual(tall.source, { x: 0, y: 0, width: 100, height: 400 });
  assert.deepEqual(tall.box, { x: 25, y: 0, width: 50, height: 200 });
});

test("wrapText keeps words whole when it can and marks text that was cut", () => {
  const font = { family: "sans", weight: 400, size: 10 } as const;
  assert.deepEqual(wrapText("one two three", font, 36, 3, measure), { lines: ["one two", "three"], clean: true });
  assert.deepEqual(wrapText("one two three", font, 36, 1, measure), { lines: ["one tw…"], clean: false });
  assert.deepEqual(wrapText("abcdefghij", font, 26, 3, measure), { lines: ["abcde", "fghij"], clean: false });
  assert.deepEqual(wrapText("  ", font, 36, 2, measure), { lines: [], clean: true });
});

test("edgeColor finds a flat border and rejects scenes and cut-outs", () => {
  const size = { width: 4, height: 4 };
  const pixels = (paint: (x: number, y: number) => number[]) => Array.from({ length: 16 }, (_, at) => paint(at % 4, at >> 2)).flat();
  const inside = (x: number, y: number) => x > 0 && x < 3 && y > 0 && y < 3;
  assert.equal(edgeColor(pixels((x, y) => (inside(x, y) ? [0, 0, 0, 255] : [244, 240, 232, 255])), size), "#f4f0e8");
  assert.equal(edgeColor(pixels((x) => [x * 60, 100, 100, 255]), size), null);
  assert.equal(edgeColor(pixels(() => [255, 255, 255, 0]), size), null);
});

test("page colours always leave the text readable", () => {
  const piece = (color: string | null) => ({ title: "Shirt", color, image: null });
  for (const color of ["#FFE600", "#9DB4CC", "#FF66CC", "#1E2A44", "#00FF00"]) assert.ok(contrast(coverColor([piece(color)]), "#F7F5F0") >= 7, color);
  assert.equal(coverColor([piece("#FFFFFF"), piece(null), piece("blue"), piece("#1E2A44")]), "#1e2a44");
  assert.equal(coverColor([piece("#808080")]), "#1A1A1A");
  for (const background of ["#ffffff", "#808080", "#000000", "#c4a882"]) assert.ok(contrast(inkOn(background), background) >= 4, background);
});

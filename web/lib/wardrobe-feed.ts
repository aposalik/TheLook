import {
  inferLegacyGarmentSemantics,
  inferSmartUpperSlots,
  isSubstantialLayerPiece,
  normalizeGarmentSemantics,
  type Item,
} from "./recommend";

export const WARDROBE_FEED_PAGE_SIZE = 36;
export const WARDROBE_FEED_MAX_PAGE_SIZE = 72;
export const WARDROBE_FEED_COLUMNS = [
  "id",
  "storage_path",
  "title",
  "category",
  "subcategory",
  "layer",
  "dominant_color",
  "palette",
  "color_role",
  "fit",
  "formality",
  "styles",
  "seasons",
  "material",
  "description",
  "semantics",
  "created_at",
].join(",");

export type WardrobeFeedRow = {
  id: string;
  storage_path: string;
  title: string;
  category: string;
  subcategory: string | null;
  layer: string | null;
  dominant_color: string | null;
  palette: string | null;
  color_role: string | null;
  fit: string | null;
  formality: number | null;
  styles: string[] | null;
  seasons: string[] | null;
  material: string | null;
  description: string | null;
  semantics: unknown;
  created_at: string;
};

export type WardrobeFeedPage = {
  items: Item[];
  offset: number;
  nextOffset: number | null;
  hasMore: boolean;
};

export type WardrobeFeedQuery = {
  offset: number;
  limit: number;
  category: string | null;
  search: string | null;
};

const CATEGORIES = new Set(["upper", "bottom", "dress", "shoe", "accessory"]);

function boundedInteger(value: string | null, fallback: number, minimum: number, maximum: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(maximum, Math.max(minimum, parsed));
}

export function parseWardrobeFeedQuery(params: URLSearchParams): WardrobeFeedQuery {
  const categoryValue = params.get("category")?.trim().toLowerCase() ?? "";
  const rawSearch = params.get("search")?.trim().replace(/[,%()]/g, " ").replace(/\s+/g, " ").trim() ?? "";
  return {
    offset: boundedInteger(params.get("offset"), 0, 0, 100_000),
    limit: boundedInteger(params.get("limit"), WARDROBE_FEED_PAGE_SIZE, 1, WARDROBE_FEED_MAX_PAGE_SIZE),
    category: CATEGORIES.has(categoryValue) ? categoryValue : null,
    search: rawSearch ? rawSearch.slice(0, 80) : null,
  };
}

function defaultSlot(category: string, layer: string | null): string {
  if (category === "bottom" || category === "shoe" || category === "accessory" || category === "dress") return category;
  return layer === "outer" ? "outerwear" : "top";
}

export function wardrobeFeedRowToItem(row: WardrobeFeedRow, signedUrl: string): Item {
  const styles = Array.isArray(row.styles) ? row.styles.filter((value): value is string => typeof value === "string") : [];
  const storedSlots = styles.filter((style) => style.startsWith("slot:")).map((style) => style.slice(5));
  let layer = row.layer;
  let slots = storedSlots.length ? storedSlots : [defaultSlot(row.category, layer)];

  const item: Item = {
    id: row.id,
    slot: slots[0]!,
    slots,
    title: row.title,
    color: row.dominant_color ?? "#8A8480",
    palette: row.palette ?? "neutral",
    image: signedUrl,
    category: row.category,
    layer,
    formality: row.formality ?? 2,
    fit: row.fit ?? "regular",
    color_role: row.color_role ?? "neutral",
    subcategory: row.subcategory ?? undefined,
    seasons: row.seasons ?? [],
    styles: styles.filter((style) => !style.startsWith("slot:")),
    material: row.material ?? undefined,
    description: row.description ?? undefined,
    source: "user",
    semantics: normalizeGarmentSemantics(row.semantics),
  };

  if (Object.keys(item.semantics ?? {}).length === 0) item.semantics = inferLegacyGarmentSemantics(item);
  if (item.category === "upper" && layer === "mid" && !isSubstantialLayerPiece(item)) {
    layer = "base";
    slots = slots.filter((value) => value !== "outerwear");
    if (!slots.length) slots = ["top"];
  }
  if (storedSlots.length === 0 && item.category === "upper") {
    slots = inferSmartUpperSlots({ ...item, layer, slots, slot: slots[0]! });
    if (slots.includes("outerwear") && slots.includes("top")) layer = "mid";
    else if (slots.includes("outerwear")) layer = "outer";
    else layer = "base";
  }
  return { ...item, layer, slots, slot: slots[0]! };
}

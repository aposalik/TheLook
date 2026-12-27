import { inferSmartUpperSlots, type Item } from "./recommend";

export type WardrobeGroup = "tops" | "outerwear" | "bottoms" | "dresses" | "shoes" | "accessories";

export const WARDROBE_GROUPS: { key: WardrobeGroup; label: string }[] = [
  { key: "tops", label: "Tops" },
  { key: "outerwear", label: "Outerwear" },
  { key: "bottoms", label: "Bottoms" },
  { key: "dresses", label: "Dresses" },
  { key: "shoes", label: "Shoes" },
  { key: "accessories", label: "Accessories" },
];

export function effectiveSlots(item: Item): string[] {
  if (item.slots && item.slots.length > 0) {
    if (item.slots.length === 1 && item.slots[0] === "top" && item.category === "upper") {
      return inferSmartUpperSlots(item);
    }
    return item.slots;
  }
  if (item.category === "upper" || item.slot === "top" || item.slot === "outerwear" || item.slot === "innerwear") {
    return inferSmartUpperSlots(item);
  }
  return [item.slot];
}

export function primaryCategory(item: Item): WardrobeGroup {
  const slots = effectiveSlots(item);
  if (item.category === "dress" || slots.includes("dress")) return "dresses";
  if (item.category === "bottom" || slots.includes("bottom")) return "bottoms";
  if (item.category === "shoe" || slots.includes("shoe")) return "shoes";
  if (item.category === "accessory" || slots.includes("accessory")) return "accessories";
  if (item.layer === "outer" || item.layer === "mid" || slots.includes("outerwear")) return "outerwear";
  return "tops";
}

export function primaryCategoryLabel(item: Item): string {
  const group = primaryCategory(item);
  return WARDROBE_GROUPS.find(({ key }) => key === group)!.label;
}

export function filterWardrobe(items: Item[], group: WardrobeGroup | "all", query: string): Item[] {
  const needle = query.trim().toLowerCase();
  return items.filter((item) => {
    if (group !== "all" && primaryCategory(item) !== group) return false;
    if (!needle) return true;
    return [item.title, item.color, item.material, item.subcategory, primaryCategoryLabel(item)]
      .some((value) => value?.toLowerCase().includes(needle));
  });
}

/** The previous or next garment in the same group as `current`, wrapping at the ends. */
export function adjacentGarment(
  items: Item[],
  current: Item,
  direction: -1 | 1,
  excludeIds: readonly string[] = [],
): Item | null {
  const group = primaryCategory(current);
  const candidates = items.filter((item) =>
    item.id === current.id || (primaryCategory(item) === group && !excludeIds.includes(item.id)));
  const index = candidates.findIndex((item) => item.id === current.id);
  // A piece that is no longer in the wardrobe still needs a neighbour to move to.
  if (index < 0) return candidates.at(direction === 1 ? 0 : -1) ?? null;
  if (candidates.length < 2) return null;
  return candidates[(index + direction + candidates.length) % candidates.length]!;
}

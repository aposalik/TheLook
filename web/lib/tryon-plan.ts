import type { Item } from "./recommend";
import { garmentPath } from "./storage-path";

const LAYER_RANK: Record<string, number> = { base: 0, mid: 1, outer: 2 };

export type TryOnItemPlan = {
  renderable: Item[];
  styleOnly: Item[];
  dress?: Item;
  bottom?: Item;
  uppers: Item[];
};

export function partitionTryOnItems(items: Item[]): TryOnItemPlan {
  const renderable = items.filter((item) => !["shoe", "accessory"].includes(item.category ?? item.slot));
  const styleOnly = items.filter((item) => ["shoe", "accessory"].includes(item.category ?? item.slot));
  const dress = renderable.find((item) => item.slot === "dress" || item.category === "dress");
  const bottom = renderable.find((item) => item.slot === "bottom" || item.category === "bottom");
  const uppers = renderable
    .filter((item) => item.slot === "innerwear" || item.slot === "top" || item.slot === "outerwear" || item.category === "upper")
    .sort((a, b) => (LAYER_RANK[a.layer ?? "base"] ?? 0) - (LAYER_RANK[b.layer ?? "base"] ?? 0));
  return { renderable, styleOnly, dress, bottom, uppers };
}

/**
 * Picture links end after an hour, so a page that stays open sends dead ones. A person's own
 * garments are therefore signed again by id. One without a file ends up without a picture;
 * one that is still uploading keeps the picture it came with.
 */
export async function withFreshPictures(
  items: Item[],
  userId: string,
  catalogIds: ReadonlySet<string>,
  sign: (paths: string[]) => Promise<Map<string, string>>,
): Promise<Item[]> {
  const isStored = (item: Item) => !catalogIds.has(item.id) && !item.image?.startsWith("data:image/");
  const links = await sign(items.filter(isStored).map((item) => garmentPath(userId, item.id)));
  return items.map((item) => isStored(item) ? { ...item, image: links.get(garmentPath(userId, item.id)) ?? "" } : item);
}

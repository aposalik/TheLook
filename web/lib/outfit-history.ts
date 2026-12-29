import type { Item } from "./recommend";

const MAX_HISTORY = 50;

export type OutfitHistory = {
  past: Item[][];
  present: Item[];
  future: Item[][];
};

export function createOutfitHistory(present: Item[] = []): OutfitHistory {
  return { past: [], present, future: [] };
}

export function sameOutfit(a: Item[], b: Item[]): boolean {
  return a.length === b.length && a.every((item, index) => item.id === b[index]!.id);
}

export function recordOutfit(state: OutfitHistory, next: Item[]): OutfitHistory {
  if (sameOutfit(state.present, next)) return state;
  return { past: [...state.past, state.present].slice(-MAX_HISTORY), present: next, future: [] };
}

export function undoOutfit(state: OutfitHistory): OutfitHistory {
  const previous = state.past.at(-1);
  if (!previous) return state;
  return { past: state.past.slice(0, -1), present: previous, future: [state.present, ...state.future] };
}

export function redoOutfit(state: OutfitHistory): OutfitHistory {
  const [next, ...future] = state.future;
  if (!next) return state;
  return { past: [...state.past, state.present], present: next, future };
}

/**
 * Apply a wardrobe edit (a deleted or re-tagged piece) to every step, without recording one.
 * Otherwise undo could bring back a garment that no longer exists.
 */
export function mapOutfitHistory(state: OutfitHistory, update: (outfit: Item[]) => Item[]): OutfitHistory {
  const present = update(state.present);
  const past = state.past.map(update).filter((outfit, index, all) => !sameOutfit(outfit, all[index + 1] ?? present));
  const future = state.future.map(update).filter((outfit, index, all) => !sameOutfit(outfit, all[index - 1] ?? present));
  return { past, present, future };
}

function isUpper(item: Item): boolean {
  return item.category === "upper"
    || ["innerwear", "top", "outerwear"].includes(item.slot)
    || Boolean(item.slots?.some((slot) => ["innerwear", "top", "outerwear"].includes(slot)));
}

function upperRole(item: Item): "base" | "mid" | "outer" {
  if (item.slot === "innerwear") return "base";
  if (item.slot === "outerwear" || item.layer === "outer") return "outer";
  if (item.layer === "mid") return "mid";
  return "base";
}

/** Pieces with the same key replace each other: one base, one mid, one outer, one bottom; accessories stack. */
function wearingKey(item: Item): string {
  if (isUpper(item)) return `upper:${upperRole(item)}`;
  const category = item.category ?? item.slot;
  return category === "accessory" ? `accessory:${item.id}` : category;
}

export function placeGarment(outfit: Item[], item: Item): Item[] {
  return [...outfit.filter((worn) => wearingKey(worn) !== wearingKey(item)), item];
}

/** Take a worn piece off, or put it on in place of whatever it conflicts with. */
export function toggleGarment(outfit: Item[], item: Item): Item[] {
  return outfit.some((worn) => worn.id === item.id) ? outfit.filter((worn) => worn.id !== item.id) : placeGarment(outfit, item);
}

/** Replace one worn piece, keeping its position. The two can sit in different layers, so both keys are cleared. */
export function swapGarment(outfit: Item[], currentId: string, item: Item): Item[] {
  if (!outfit.some((worn) => worn.id === currentId)) return placeGarment(outfit, item);
  return outfit.flatMap((worn) => {
    if (worn.id === currentId) return [item];
    return wearingKey(worn) === wearingKey(item) ? [] : [worn];
  });
}

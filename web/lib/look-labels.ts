import { isClosedOuterOrMid, type Item, type Look, type StylePreferences } from "./recommend";

/** Labels shared by the desktop panel and the phone sheet. */
export const STYLE_CHOICES: {
  key: "gender" | "occasion" | "goal";
  label: string;
  fallback: string;
  options: { value: string; label: string }[];
}[] = [
  {
    key: "gender",
    label: "Gender",
    fallback: "all",
    options: [{ value: "all", label: "All" }, { value: "men", label: "Men" }, { value: "women", label: "Women" }],
  },
  {
    key: "occasion",
    label: "Occasion",
    fallback: "any",
    options: [{ value: "any", label: "Any" }, { value: "casual", label: "Casual" }, { value: "work", label: "Work" }, { value: "evening", label: "Evening" }],
  },
  {
    key: "goal",
    label: "Styling goal",
    fallback: "balanced",
    options: [{ value: "balanced", label: "Balanced" }, { value: "define-waist", label: "Waist" }, { value: "vertical-line", label: "Vertical" }, { value: "shoulder-structure", label: "Shoulder" }],
  },
];

export function lookQualityBadge(look: Look): { label: string; tone: string } {
  if (look.stylistVerdict === "reject" || look.score < 0.58) {
    return { label: "Needs review", tone: "text-amber-700 bg-amber-50 border-amber-200" };
  }
  if (look.stylistVerdict === "strong") {
    return { label: "Strong match", tone: "text-emerald-700 bg-emerald-50 border-emerald-200" };
  }
  if (look.selectionMode === "safe") {
    return { label: "Safe choice", tone: "text-[#735F43] bg-[#FBF8F1] border-[#D9C6A8]" };
  }
  if (look.selectionMode === "expressive") {
    return { label: "Expressive", tone: "text-[#735F43] bg-[#FBF8F1] border-[#D9C6A8]" };
  }
  return { label: "Balanced", tone: "text-[#735F43] bg-[#FBF8F1] border-[#D9C6A8]" };
}

export function formatArchetype(archetype?: string): string {
  if (!archetype) return "";
  return archetype.replace(/-/g, " ");
}

export function lookTitle(look: Look): string {
  return look.stylistTitle ?? (formatArchetype(look.archetype) || look.formula);
}

export function stylistSourceLabel(source: "gemini" | "deterministic", warning?: string | null): string {
  return source === "gemini" ? "Gemini stylist" : warning ? "Deterministic fallback" : "Outfit engine";
}

export function weatherRange({ tempCurrent, tempMin, tempMax }: NonNullable<StylePreferences["weather"]>): string {
  return typeof tempCurrent === "number" ? `${tempCurrent}°C (${tempMin}–${tempMax}°C)` : `${tempMin}–${tempMax}°C`;
}

/** Shoes and accessories style the outfit but are never drawn onto the photo. */
export function isRenderable(item: Item): boolean {
  return !["shoe", "accessory"].includes(item.category ?? item.slot);
}

export function roleLabelFor(item: Item, currentLook: Look | null): string {
  const lookIdx = currentLook?.items.findIndex((it) => it.id === item.id) ?? -1;
  const role = lookIdx >= 0 ? currentLook?.roles[lookIdx] : undefined;
  if (role === "base") return "innerwear";
  if (role === "overshirt") return "mid-layer";
  if (role === "outer") return "outerwear";
  if (role === "top") return "top";
  if (item.category === "upper" || item.slot === "top" || item.slot === "innerwear" || item.slot === "outerwear") {
    if (item.layer === "mid") return "mid-layer";
    if (item.layer === "outer") return "outerwear";
    if (item.slot === "innerwear") return "innerwear";
  }
  return item.slot;
}

/** A closed jacket or overshirt that will hide part of the shirt under it, if the outfit has one. */
export function closedLayerIn(items: Item[]): Item | undefined {
  const uppers = items.filter((i) => i.category === "upper" || i.slot === "innerwear" || i.slot === "top" || i.slot === "outerwear");
  if (uppers.length < 2) return undefined;
  return uppers.find((u) => (u.layer === "outer" || u.layer === "mid" || u.slot === "outerwear") && isClosedOuterOrMid(u));
}

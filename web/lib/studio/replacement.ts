import {
  canBeBaseLayer,
  canBeMidLayer,
  canBeOuterLayer,
  canBeSoloTop,
  isLoudUnEchoedShoe,
  type Item,
  normalizeGarmentSemantics,
  validateOutfitCandidate,
} from "../recommend";
import { formalityScore, studioOutfitCandidate, violationMessages } from "./analysis";
import { STUDIO_WEARING_ROLES, type StudioWearingRole } from "./document";
import { inferWearingRole, MAX_STUDIO_NODES } from "./editor";

export const MAX_REPLACEMENT_CANDIDATES = 12;
const MAX_ID_LENGTH = 160;

export type ReplacementGarment = { id: string; item: Item; role: StudioWearingRole };
export type ReplacementCandidate = { item: Item; reasons: string[] };
export type ReplacementRanking = {
  candidates: ReplacementCandidate[];
  /** Garments that suit the role, before checking them against the rest of the outfit. */
  roleMatches: number;
  /** Garments that also keep the outfit valid; can exceed `candidates.length`. */
  compatibleCount: number;
  /** The issue that ruled out most role matches, when one did. */
  commonConflict: string | null;
};
export type ReplacementResponse = ReplacementRanking & { wardrobeCount: number; truncated: boolean };

export type ReplacementRequest = {
  targetId: string;
  /** `item` is the canvas's own copy of the garment, for one that has since left the wardrobe. */
  nodes: { id: string; item: Item; role: StudioWearingRole }[];
};

function isId(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= MAX_ID_LENGTH;
}

const text = (value: unknown, limit = 200) => typeof value === "string" ? value.slice(0, limit) : undefined;
const texts = (value: unknown) => Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string" && entry.length <= 80).slice(0, 24) : undefined;

/** Sent by the browser, so only fields the ranking reads are kept, each checked. */
function parseCanvasItem(value: unknown): Item | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const slot = text(raw.slot, 40);
  if (!isId(raw.id) || !slot) return null;
  return {
    id: raw.id,
    slot,
    slots: texts(raw.slots),
    title: text(raw.title) ?? "",
    color: text(raw.color, 20) ?? "",
    palette: text(raw.palette, 40) ?? "neutral",
    image: "",
    category: text(raw.category, 40),
    layer: text(raw.layer, 40) ?? null,
    formality: typeof raw.formality === "number" && Number.isFinite(raw.formality) ? raw.formality : undefined,
    fit: text(raw.fit, 40),
    color_role: text(raw.color_role, 40),
    subcategory: text(raw.subcategory),
    seasons: texts(raw.seasons),
    styles: texts(raw.styles),
    material: text(raw.material),
    description: text(raw.description, 1000),
    semantics: normalizeGarmentSemantics(raw.semantics),
  };
}

export function parseReplacementRequest(value: unknown): ReplacementRequest | null {
  if (!value || typeof value !== "object") return null;
  const { targetId, nodes } = value as Record<string, unknown>;
  if (!isId(targetId) || !Array.isArray(nodes) || !nodes.length || nodes.length > MAX_STUDIO_NODES) return null;
  const parsed: ReplacementRequest["nodes"] = [];
  for (const node of nodes) {
    if (!node || typeof node !== "object") return null;
    const { id, item: rawItem, role } = node as Record<string, unknown>;
    const item = parseCanvasItem(rawItem);
    if (!isId(id) || !item || !STUDIO_WEARING_ROLES.includes(role as StudioWearingRole)) return null;
    parsed.push({ id, item, role: role as StudioWearingRole });
  }
  const ids = new Set(parsed.map((node) => node.id));
  if (ids.size !== parsed.length || !ids.has(targetId)) return null;
  return { targetId, nodes: parsed };
}

const isDress = (item: Item) => item.category === "dress" || item.slot === "dress";

function suitsRole(item: Item, target: ReplacementGarment, formula: string): boolean {
  // The Studio files dresses under "base", but a dress and a top are not interchangeable.
  if (isDress(target.item) || isDress(item)) return isDress(target.item) && isDress(item);
  switch (target.role) {
    case "base":
      if (formula === "Simple") return canBeSoloTop(item);
      return canBeBaseLayer(item) || (formula === "With layer" && canBeMidLayer(item));
    case "mid": return canBeMidLayer(item);
    case "outer": return canBeOuterLayer(item);
    default: return inferWearingRole(item) === target.role;
  }
}

function countCodes(codes: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const code of codes) counts.set(code, (counts.get(code) ?? 0) + 1);
  return counts;
}

type Component = { score: number; weight: number; reason: string | null };

const isTonal = (item: Item) => item.palette === "warm" || item.palette === "cool";

function colourComponent(item: Item, rest: Item[], role: StudioWearingRole): Component {
  const tonal = rest.filter(isTonal);
  let score = 0.8;
  let reason: string | null = null;
  if (rest.length && item.palette === "neutral") {
    score = 0.9;
    reason = "Neutral colour that goes with the rest";
  } else if (isTonal(item) && tonal.length) {
    const share = tonal.filter((other) => other.palette === item.palette).length / tonal.length;
    score = 0.35 + 0.65 * share;
    if (share === 1) reason = `Keeps the outfit's ${item.palette} palette`;
  }
  const competingAccent = item.color_role === "accent"
    && rest.some((other) => other.color_role === "accent" && other.palette !== item.palette);
  if (competingAccent || (role === "shoe" && isLoudUnEchoedShoe(item, rest))) {
    score -= 0.3;
    reason = null;
  }
  return { score: Math.max(0, score), weight: 0.35, reason };
}

function formalityComponent(item: Item, rest: Item[]): Component {
  const levels = rest.flatMap((other) => typeof other.formality === "number" ? [other.formality] : []);
  const close = typeof item.formality === "number" && levels.length > 0
    && levels.every((level) => Math.abs(level - item.formality!) <= 1);
  return { score: formalityScore([...rest, item]), weight: 0.25, reason: close ? "Matches how dressy the outfit is" : null };
}

function seasonComponent(item: Item, rest: Item[]): Component {
  const others = rest.flatMap((other) => other.seasons?.length ? [other.seasons] : []);
  if (!item.seasons?.length || !others.length) return { score: 0.6, weight: 0.15, reason: null };
  const seasons = item.seasons;
  const allSeason = seasons.includes("all-season");
  const matches = others.filter((other) => allSeason || other.includes("all-season") || other.some((season) => seasons.includes(season)));
  const score = matches.length / others.length;
  const reason = allSeason ? "Works in every season" : score === 1 ? "Suits the same season as the rest" : null;
  return { score, weight: 0.15, reason };
}

function similarityComponent(item: Item, current: Item): Component {
  const type = item.semantics?.garmentType;
  const sameType = Boolean(type) && type !== "other" && type !== "accessory" && type === current.semantics?.garmentType;
  const sameSubcategory = Boolean(item.subcategory) && item.subcategory!.toLowerCase() === current.subcategory?.toLowerCase();
  const sharedStyle = item.styles?.some((style) => current.styles?.includes(style)) ?? false;
  const score = (sameType ? 0.4 : 0)
    + (sameSubcategory ? 0.2 : 0)
    + (item.palette === current.palette ? 0.15 : 0)
    + (item.fit !== undefined && item.fit === current.fit ? 0.1 : 0)
    + (item.formality !== undefined && item.formality === current.formality ? 0.1 : 0)
    + (sharedStyle ? 0.05 : 0);
  return {
    score,
    weight: 0.25,
    reason: sameType ? `Same kind of piece (${type === "t-shirt" ? type : type!.replaceAll("-", " ")})` : null,
  };
}

function resolvedReason(resolved: string[]): string | null {
  if (!resolved.length) return null;
  if (resolved.includes("extreme-formality-gap")) return "Closes the outfit's formality gap";
  if (resolved.includes("polished-shirt-with-lounge-bottom")) return "Ends the tailored and lounge mismatch";
  return "Fixes a clash in the current outfit";
}

/**
 * Rank the wardrobe garments that could take the target's place. An outfit in progress is often incomplete or already
 * unconventional, so a garment is ruled out only by problems it would add, never by ones the outfit already has.
 */
export function rankReplacements(garments: ReplacementGarment[], targetId: string, wardrobe: Item[]): ReplacementRanking {
  const target = garments.find((garment) => garment.id === targetId);
  if (!target) return { candidates: [], roleMatches: 0, compatibleCount: 0, commonConflict: null };

  const others = garments.filter((garment) => garment !== target);
  // The validator reads one garment per role and the last wins, so the target goes last to be the one it checks.
  const evaluate = (item: Item) => {
    const outfit = studioOutfitCandidate([...others, { item, role: target.role }]);
    return {
      item: outfit.items.at(-1)!,
      rest: outfit.items.slice(0, -1),
      formula: outfit.formula,
      violations: validateOutfitCandidate(outfit.formula, outfit.items, outfit.roles).violations,
    };
  };

  const current = evaluate(target.item);
  const currentCounts = countCodes(current.violations);
  const onCanvas = new Set(garments.map((garment) => garment.item.id));
  const conflicts: string[] = [];
  let roleMatches = 0;
  const ranked: (ReplacementCandidate & { remaining: number; score: number })[] = [];

  for (const item of wardrobe) {
    if (onCanvas.has(item.id)) continue;
    const next = evaluate(item);
    if (!suitsRole(next.item, target, next.formula)) continue;
    roleMatches += 1;

    const nextCounts = countCodes(next.violations);
    const added = [...nextCounts].filter(([code, count]) => count > (currentCounts.get(code) ?? 0)).map(([code]) => code);
    if (added.length) {
      conflicts.push(...added);
      continue;
    }

    const components = [
      colourComponent(next.item, next.rest, target.role),
      formalityComponent(next.item, next.rest),
      seasonComponent(next.item, next.rest),
      similarityComponent(next.item, current.item),
    ];
    const resolved = [...currentCounts].filter(([code, count]) => count > (nextCounts.get(code) ?? 0)).map(([code]) => code);
    const reasons = [
      resolvedReason(resolved),
      ...components.slice().sort((a, b) => b.score * b.weight - a.score * a.weight).map((component) => component.reason),
    ].filter((reason): reason is string => reason !== null).slice(0, 2);
    ranked.push({
      item,
      reasons,
      remaining: next.violations.length,
      score: components.reduce((total, component) => total + component.score * component.weight, 0),
    });
  }

  ranked.sort((a, b) => a.remaining - b.remaining || b.score - a.score || (a.item.id < b.item.id ? -1 : 1));
  const [topConflict] = [...countCodes(conflicts)].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  return {
    candidates: ranked.slice(0, MAX_REPLACEMENT_CANDIDATES).map(({ item, reasons }) => ({ item, reasons })),
    roleMatches,
    compatibleCount: ranked.length,
    commonConflict: topConflict ? violationMessages[topConflict[0]] ?? null : null,
  };
}

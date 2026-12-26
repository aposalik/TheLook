import { GAP_PIECES, type GapColor, type GapKind, type GapPiece } from "./wardrobe-gap-pieces";
import {
  canBeMidLayer,
  canBeOuterLayer,
  canBeSoloTop,
  groupByOutfitRole,
  inferLegacyGarmentSemantics,
  inferPattern,
  outfitTemplates,
  scoreOutfitCandidate,
  validateOutfitCandidate,
  withInferredUpperSlots,
  type GarmentSemantics,
  type Item,
  type RollingRack,
} from "./recommend";

export type EssentialRole = "top" | "bottom" | "shoes";
/** `itemId: null` is the suggested piece, which the user does not own. */
export type GapExamplePiece = { role: string; itemId: string | null };
export type GapSuggestion = {
  id: string;
  kind: GapKind;
  label: string;
  colors: GapColor[];
  newOutfits: number;
  /** True when only a sample of the wardrobe was combined, making `newOutfits` a lower bound. */
  estimated: boolean;
  reasons: string[];
  examples: GapExamplePiece[][];
};
export type WardrobeGaps =
  | { status: "essentials"; missing: EssentialRole[] }
  | { status: "ranked"; suggestions: GapSuggestion[] };

/** Response of `GET /api/wardrobe/gaps`. `image` is null when an owned garment's photo could not be signed. */
export type GapsResponse = { truncated: boolean } & (
  | { status: "essentials"; missing: EssentialRole[] }
  | {
      status: "ranked";
      suggestions: Array<Omit<GapSuggestion, "examples"> & {
        examples: Array<Array<{ role: string; owned: { id: string; title: string; image: string | null } | null }>>;
      }>;
    }
);

const MAX_SUGGESTIONS = 5;
const MAX_PER_KIND = 2;
/** Upper bound on validated combinations per analysis, across all hypothetical pieces. */
export const GAP_EVALUATION_BUDGET = 120_000;
/** Of the existing score's inputs this rejects a two-step formality spread, or a one-step spread with an unechoed loud shoe. */
const MIN_SCORE = 0.86;
/** A layer restyles an outfit that already worked without it; a core piece makes one that did not exist. */
const LAYER_WEIGHT = 0.25;
const COVERAGE_BONUS = 1.25;
const NEAR_IDENTICAL = 0.92;

const SEASONS = ["spring", "summer", "autumn", "winter"] as const;
const ANY_SEASON = 0b1111;

/** Untagged garments count as all-season: missing data must not invent a gap. */
function seasonMask(item: Item): number {
  let mask = 0;
  for (const season of item.seasons ?? []) {
    const index = SEASONS.indexOf((season === "fall" ? "autumn" : season) as (typeof SEASONS)[number]);
    if (index >= 0) mask |= 1 << index;
  }
  return mask || ANY_SEASON;
}

type Traits = {
  kind: GapKind | null;
  /** Also worn on its own, as a sweater is: it still counts as a top in anything said about the wardrobe. */
  soloTop: boolean;
  type: GarmentSemantics["garmentType"];
  rgb: [number, number, number];
  formality: number;
  weight: GarmentSemantics["fabricWeight"];
  pattern: GarmentSemantics["pattern"];
  seasons: number;
};

function parseRgb(hex: string): [number, number, number] {
  const value = /^#[0-9a-f]{6}$/i.test(hex) ? Number.parseInt(hex.slice(1), 16) : 0x8a8480;
  return [value >> 16, (value >> 8) & 255, value & 255];
}

function kindOf(item: Item): GapKind | null {
  if (item.category === "bottom") return "bottom";
  if (item.category === "shoe") return "shoes";
  if (item.category !== "upper") return null;
  return canBeMidLayer(item) || canBeOuterLayer(item) ? "layer" : "top";
}

function traitsOf(item: Item): Traits {
  const type = item.semantics?.garmentType;
  const inferred = !type || type === "other" || !item.semantics?.fabricWeight ? inferLegacyGarmentSemantics(item) : null;
  return {
    kind: kindOf(item),
    soloTop: canBeSoloTop(item),
    type: type && type !== "other" ? type : inferred?.garmentType,
    rgb: parseRgb(item.color),
    formality: item.formality ?? 2,
    weight: item.semantics?.fabricWeight ?? inferred?.fabricWeight,
    pattern: inferPattern(item),
    seasons: seasonMask(item),
  };
}

const fills = (item: Traits, kind: GapKind) => item.kind === kind || (kind === "top" && item.soloTop);

/** 0 = does a different job, 1 = the same garment. */
function similarity(a: Traits, b: Traits): number {
  const sameJob = a.type === b.type && a.type !== "other" ? 1 : a.kind !== null && a.kind === b.kind ? 0.35 : 0;
  if (!sameJob) return 0;
  const color = Math.max(0, 1 - Math.hypot(a.rgb[0] - b.rgb[0], a.rgb[1] - b.rgb[1], a.rgb[2] - b.rgb[2]) / 120);
  const formality = Math.max(0, 1 - Math.abs(a.formality - b.formality) / 3);
  return sameJob * (0.55 + 0.25 * color + 0.1 * formality + 0.1 * Number(a.weight === b.weight)) * (a.pattern === b.pattern ? 1 : 0.7);
}

/**
 * Most common garment sorts first, then one from each remaining sort in turn, so
 * a prefix of any length is both typical of the wardrobe and varied.
 */
function representativeOrder(pool: Item[], traits: Map<string, Traits>): Item[] {
  const buckets = new Map<string, Item[]>();
  for (const item of pool) {
    const { type, formality } = traits.get(item.id)!;
    const key = `${type}|${formality}|${item.palette}`;
    const bucket = buckets.get(key);
    if (bucket) bucket.push(item);
    else buckets.set(key, [item]);
  }
  const ordered = [...buckets].sort(([aKey, a], [bKey, b]) => b.length - a.length || (aKey < bKey ? -1 : 1)).map(([, items]) => items);
  const result: Item[] = [];
  for (let round = 0; result.length < pool.length; round++) {
    for (const items of ordered) if (items[round]) result.push(items[round]!);
  }
  return result;
}

type Roles = RollingRack["byRole"];
type RoleName = keyof Roles;
type Plan = { formula: string; roles: string[]; pools: Item[][]; layered: boolean };
/** `scale` = full size / sampled size: 1 when every combination is checked. */
type SampledPlan = Plan & { scale: number };

/** Every way to wear `piece` with owned garments. Outfits without shoes are not counted as complete. */
function plansFor(piece: Item, own: Roles): Plan[] {
  const hypothetical = groupByOutfitRole([piece]);
  const combined = Object.fromEntries((Object.keys(own) as RoleName[]).map((role) => [role, [...hypothetical[role], ...own[role]]])) as Roles;
  return outfitTemplates(combined).flatMap(({ name, roles, pools }) => {
    if (!roles.includes("shoes")) return [];
    return pools.flatMap((pool, index) => {
      if (!pool.includes(piece)) return [];
      return [{
        formula: name,
        roles,
        layered: roles[index] === "overshirt" || roles[index] === "outer",
        pools: pools.map((other, i) => i === index ? [piece] : other.filter((item): item is Item => item !== null && item !== piece)),
      }];
    });
  });
}

const sizeOf = (lengths: number[]) => lengths.reduce((size, length) => size * length, 1);

/**
 * Share the budget between plans, smallest first, so two- and three-piece outfits are checked
 * in full and only the large layered products are sampled, by trimming their longest pools.
 */
function fitToBudget(plans: Plan[], budget: number): Map<Plan, SampledPlan> {
  const sized = plans.map((plan) => ({ plan, full: sizeOf(plan.pools.map((pool) => pool.length)) })).sort((a, b) => a.full - b.full);
  let remaining = budget;
  return new Map(sized.map(({ plan, full }, index) => {
    const allowance = remaining / (sized.length - index);
    const lengths = plan.pools.map((pool) => pool.length);
    while (sizeOf(lengths) > allowance && Math.max(...lengths) > 1) lengths[lengths.indexOf(Math.max(...lengths))]! -= 1;
    const size = sizeOf(lengths);
    remaining -= size;
    return [plan, { ...plan, pools: plan.pools.map((pool, i) => pool.slice(0, lengths[i])), scale: size ? full / size : 1 }];
  }));
}

type Outfit = { items: Item[]; roles: string[]; score: number };
/** `reach` weights layers down and scales sampled plans up; it only ranks and is never shown. */
type Unlocked = { outfits: Outfit[]; reach: number };

function unlockedOutfits(plans: SampledPlan[], traits: Map<string, Traits>): Unlocked {
  const seen = new Set<string>();
  const outfits: Outfit[] = [];
  let reach = 0;
  for (const plan of plans) {
    const combine = (items: Item[], seasons: number) => {
      if (items.length < plan.pools.length) {
        for (const next of plan.pools[items.length]!) {
          const shared = seasons & traits.get(next.id)!.seasons;
          if (shared && !items.includes(next)) combine([...items, next], shared);
        }
        return;
      }
      const score = scoreOutfitCandidate(plan.formula, items).total;
      if (score < MIN_SCORE || !validateOutfitCandidate(plan.formula, items, plan.roles).valid) return;
      const key = items.map((item) => item.id).sort().join("|");
      if (seen.has(key)) return;
      seen.add(key);
      outfits.push({ items, roles: plan.roles, score });
      reach += plan.scale * (plan.layered ? LAYER_WEIGHT : 1);
    };
    combine([], ANY_SEASON);
  }
  return { outfits, reach };
}

/** Best-scoring outfits, avoiding garments already shown so the examples do not repeat one pair of shoes. */
function pickExamples(outfits: Outfit[], shown: Map<string, number>): GapExamplePiece[][] {
  const examples: GapExamplePiece[][] = [];
  const remaining = [...outfits];
  while (examples.length < 2 && remaining.length) {
    const repeats = (outfit: Outfit) => outfit.items.reduce((sum, item) => sum + (shown.get(item.id) ?? 0), 0) / outfit.items.length;
    let best = 0;
    let bestRank = -Infinity;
    remaining.forEach((outfit, index) => {
      const rank = outfit.score - 0.05 * repeats(outfit);
      if (rank > bestRank) { best = index; bestRank = rank; }
    });
    const [picked] = remaining.splice(best, 1);
    examples.push(picked!.items.map((item, index) => {
      const suggested = item.id.startsWith("gap:");
      if (!suggested) shown.set(item.id, (shown.get(item.id) ?? 0) + 1);
      return { role: picked!.roles[index]!, itemId: suggested ? null : item.id };
    }));
  }
  return examples;
}

const PLURAL: Record<GapKind, string> = { top: "tops", layer: "layers", bottom: "bottoms", shoes: "shoes" };
const KIND_NOUN: Record<GapKind | "dress", [one: string, many: string]> = {
  top: ["top", "tops"],
  layer: ["layer", "layers"],
  bottom: ["pair of bottoms", "pairs of bottoms"],
  dress: ["dress", "dresses"],
  shoes: ["pair of shoes", "pairs of shoes"],
};
const count = (n: number, kind: keyof typeof KIND_NOUN) => `${n} ${KIND_NOUN[kind][n === 1 ? 0 : 1]}`;

const list = (values: string[], word: string) => values.join(", ").replace(/, ([^,]*)$/, ` ${word} $1`);

type Coverage = { peers: number; seasons: string[]; dressier: boolean };

function coverageGap(piece: GapPiece, own: Traits[]): Coverage {
  const peers = own.filter((item) => fills(item, piece.kind));
  const covered = peers.reduce((mask, item) => mask | item.seasons, 0);
  const added = seasonMask(piece.item) & ~covered;
  const formality = piece.item.formality ?? 2;
  return {
    peers: peers.length,
    seasons: peers.length ? SEASONS.filter((_, index) => added & (1 << index)) : [],
    dressier: peers.length > 0 && formality >= 3 && peers.every((item) => item.formality < 3),
  };
}

function explain(piece: GapPiece, coverage: Coverage, outfits: Outfit[], own: Traits[], traits: Map<string, Traits>, estimated: boolean): string[] {
  const { kind } = piece;
  const owned = (other: GapKind) => own.filter((item) => fills(item, other)).length;
  const reasons: string[] = [];
  if (coverage.peers === 0) {
    reasons.push(`You have no ${PLURAL[kind]} in your wardrobe yet.`);
  } else if (coverage.seasons.length) {
    reasons.push(`None of your ${PLURAL[kind]} are tagged for ${list(coverage.seasons, "or")}.`);
  } else if (coverage.dressier) {
    reasons.push(`Your ${PLURAL[kind]} are all casual; this also works dressed up.`);
  } else if (kind === "bottom" && owned("top") >= coverage.peers * 4) {
    reasons.push(`Your ${count(owned("top"), "top")} share just ${count(coverage.peers, "bottom")}.`);
  }
  const partners = { top: new Set<string>(), bottom: new Set<string>(), dress: new Set<string>(), shoes: new Set<string>() };
  for (const { items, roles } of outfits) items.forEach((item, index) => {
    const role = roles[index]!;
    const partner = role === "top" || role === "base" ? "top" : role === "bottom" || role === "dress" || role === "shoes" ? role : null;
    if (partner && partner !== kind && !item.id.startsWith("gap:")) partners[partner].add(item.id);
  });
  const pairs = (["top", "bottom", "dress", "shoes"] as const).flatMap((partner) => partners[partner].size ? [count(partners[partner].size, partner)] : []);
  if (pairs.length) reasons.push(`Goes with ${estimated ? "at least " : ""}${list(pairs, "and")} you own.`);
  return reasons.slice(0, 2);
}

/**
 * Ranks the single garment type that would add most to a wardrobe.
 *
 *   value = reach × (1 − closest) / (1 + Σ similarity) × (1.25 if it fills a season or dressiness gap)
 *
 * `reach` counts distinct outfits made of the piece plus owned garments that pass the
 * recommender's validator, reach MIN_SCORE and share a season; outfits where the piece is an
 * added layer weigh 0.25. The similarity terms discount what the wardrobe already covers: one
 * near-twin (`closest`), or many loosely alike.
 * Each pick then counts as owned when ranking the next, which keeps the list varied.
 * `newOutfits` is always the plain, undiscounted count.
 */
export function findWardrobeGaps(wardrobe: Item[], options: { budget?: number } = {}): WardrobeGaps {
  const owned = [...new Map(wardrobe.map((item) => [item.id, item])).values()]
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map(withInferredUpperSlots);
  const traits = new Map([...owned, ...GAP_PIECES.map((piece) => piece.item)].map((item) => [item.id, traitsOf(item)]));
  const own = owned.map((item) => traits.get(item.id)!);
  const roles = groupByOutfitRole(owned);
  const ordered = Object.fromEntries((Object.keys(roles) as RoleName[]).map((role) => [role, representativeOrder(roles[role], traits)])) as Roles;
  const planned = GAP_PIECES.map((piece) => ({ piece, plans: plansFor(piece.item, ordered) }));
  const sampled = fitToBudget(planned.flatMap(({ plans }) => plans), options.budget ?? GAP_EVALUATION_BUDGET);

  const candidates = planned.flatMap(({ piece, plans }) => {
    const checked = plans.map((plan) => sampled.get(plan)!);
    const unlocked = unlockedOutfits(checked, traits);
    if (!unlocked.outfits.length) return [];
    const coverage = coverageGap(piece, own);
    const base = traits.get(piece.item.id)!;
    return [{
      piece,
      outfits: unlocked.outfits,
      estimated: checked.some((plan) => plan.scale > 1),
      coverage,
      weight: unlocked.reach * (coverage.seasons.length || coverage.dressier ? COVERAGE_BONUS : 1),
      variants: piece.colors.map((color) => ({ color, traits: { ...base, rgb: parseRgb(color.hex) } })),
    }];
  });

  if (!candidates.length) {
    const missing: EssentialRole[] = [];
    if (!roles.solo.length && !roles.dresses.length) missing.push("top");
    if (!roles.bottoms.length && !roles.dresses.length) missing.push("bottom");
    if (!roles.shoes.length) missing.push("shoes");
    return missing.length ? { status: "essentials", missing } : { status: "ranked", suggestions: [] };
  }

  const suggestions: GapSuggestion[] = [];
  const picked: Traits[] = [];
  const shown = new Map<string, number>();
  while (suggestions.length < MAX_SUGGESTIONS) {
    let best: { value: number; colors: GapColor[]; traits: Traits; candidate: (typeof candidates)[number] } | null = null;
    for (const candidate of candidates) {
      if (suggestions.some((entry) => entry.id === candidate.piece.item.id)) continue;
      if (suggestions.filter((entry) => entry.kind === candidate.piece.kind).length >= MAX_PER_KIND) continue;
      const variants = candidate.variants.flatMap((variant) => {
        const alike = [...own, ...picked].map((item) => similarity(variant.traits, item));
        const closest = alike.reduce((max, value) => Math.max(max, value), 0);
        if (closest >= NEAR_IDENTICAL) return [];
        return [{ ...variant, novelty: (1 - closest) / (1 + alike.reduce((sum, value) => sum + value, 0)) }];
      }).sort((a, b) => b.novelty - a.novelty);
      if (!variants.length) continue;
      const value = candidate.weight * variants[0]!.novelty;
      if (!best || value > best.value) best = { value, colors: variants.map((variant) => variant.color), traits: variants[0]!.traits, candidate };
    }
    if (!best) break;
    const { piece, outfits, estimated, coverage } = best.candidate;
    picked.push(best.traits);
    suggestions.push({
      id: piece.item.id,
      kind: piece.kind,
      label: piece.label,
      colors: best.colors,
      newOutfits: outfits.length,
      estimated,
      reasons: explain(piece, coverage, outfits, own, traits, estimated),
      examples: pickExamples(outfits, shown),
    });
  }
  return { status: "ranked", suggestions };
}

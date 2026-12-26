export const LEARNING_EVENT_TYPES = [
  "manual_saved",
  "warning_accepted",
  "worn",
  "not_my_style",
  "deleted_early",
] as const;

export type LearningEventType = (typeof LEARNING_EVENT_TYPES)[number];

export type LearningEvent = {
  id: string;
  itemIds: string[];
  roles: string[];
  type: LearningEventType;
  createdAt: number;
  hardValid: boolean;
};

export const LEARNING_WEIGHTS: Record<LearningEventType, number> = {
  manual_saved: 0.6,
  warning_accepted: 0.2,
  worn: 1,
  not_my_style: -1,
  deleted_early: -0.25,
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function normalizedStrings(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is string => typeof entry === "string" && Boolean(entry.trim()))
    .map((entry) => entry.trim())
    .slice(0, limit);
}

export function normalizeLearningEvents(raw: unknown, limit = 200): LearningEvent[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>();
  const events: LearningEvent[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const value = entry as Record<string, unknown>;
    if (typeof value.id !== "string" || !value.id.trim() || ids.has(value.id)) continue;
    if (!LEARNING_EVENT_TYPES.includes(value.type as LearningEventType)) continue;
    if (!Number.isFinite(value.createdAt) || typeof value.hardValid !== "boolean") continue;

    const itemIds = normalizedStrings(value.itemIds, 12);
    const roles = normalizedStrings(value.roles, 12);
    if (!itemIds.length || itemIds.length !== roles.length || new Set(itemIds).size !== itemIds.length) continue;

    ids.add(value.id);
    events.push({
      id: value.id,
      itemIds,
      roles,
      type: value.type as LearningEventType,
      createdAt: value.createdAt as number,
      hardValid: value.hardValid,
    });
  }

  return events
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(-Math.max(1, limit));
}

function structuredSimilarity(itemIds: string[], roles: string[], event: LearningEvent): number {
  const candidateById = new Map(itemIds.map((id, index) => [id, roles[index]!]));
  let itemOverlap = 0;
  let roleMatches = 0;
  for (let index = 0; index < event.itemIds.length; index++) {
    const candidateRole = candidateById.get(event.itemIds[index]!);
    if (candidateRole === undefined) continue;
    itemOverlap += 1;
    if (candidateRole === event.roles[index]) roleMatches += 1;
  }
  if (!itemOverlap) return 0;

  const unionSize = new Set([...itemIds, ...event.itemIds]).size;
  const itemSimilarity = itemOverlap / unionSize;
  const structureSimilarity = roleMatches / itemOverlap;
  return itemSimilarity * (0.7 + 0.3 * structureSimilarity);
}

/**
 * Returns a bounded score delta for a candidate that has already passed all
 * deterministic physical constraints. This function never creates or repairs
 * candidates; callers may only use it as a final reranking signal.
 */
export function personalizedAdjustment(
  itemIds: string[],
  roles: string[],
  events: LearningEvent[],
  now = Date.now(),
): number {
  if (!itemIds.length || itemIds.length !== roles.length || !events.length) return 0;

  let weighted = 0;
  for (const event of events) {
    const similarity = structuredSimilarity(itemIds, roles, event);
    if (!similarity) continue;
    const ageDays = Math.max(0, now - event.createdAt) / 86_400_000;
    const recency = Math.exp(-0.01 * ageDays);
    // Invalid creative looks can express taste, but cannot teach the physical model.
    const physicalConfidence = event.hardValid ? 1 : 0.35;
    weighted += LEARNING_WEIGHTS[event.type] * similarity * recency * physicalConfidence;
  }

  return clamp(weighted * 0.08, -0.15, 0.15);
}

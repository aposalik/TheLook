import type { SavedLookFeedItem } from "./saved-looks-feed";
import { MAX_STUDIO_NOTES_LENGTH, MAX_STUDIO_OCCASION_LENGTH } from "./studio/document";

export const MAX_PLAN_RANGE_DAYS = 62;
export const MAX_PLAN_DATES = 31;
export const MAX_PLAN_LOCATION_LENGTH = 160;
export const MAX_PACKING_TAGS = 20;
export const MAX_PACKING_TAG_LENGTH = 40;

export type PlannedOutfit = {
  id: string;
  date: string;
  occasion: string | null;
  notes: string | null;
  locationLabel: string | null;
  hasCoordinates: boolean;
  packingTags: string[];
  look: SavedLookFeedItem;
};

export type PlanFields = {
  occasion: string | null;
  notes: string | null;
  location: string | null;
  packingTags: string[];
};
export type PlanCreate = PlanFields & { lookId: string; dates: string[] };
export type PlanPatch = Partial<PlanFields & { lookId: string; date: string }>;
export type DateRange = { from: string; to: string };

/** Messages are written for the user and safe to return from the API. */
export class PlanInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlanInputError";
  }
}

const DAY_MS = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pad = (value: number) => String(value).padStart(2, "0");

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function isCalendarDate(value: unknown): value is string {
  const match = typeof value === "string" ? DATE_RE.exec(value) : null;
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 2000 || year > 2100) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** The day on the user's own clock. toISOString() would give yesterday in Istanbul until 03:00. */
export function localToday(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// UTC is only a day counter in the helpers below: it has no DST, so every day is exactly 24 hours.
const toDayMs = (date: string) => Date.parse(`${date}T00:00:00Z`);
const fromDayMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
  return fromDayMs(toDayMs(date) + days * DAY_MS);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toDayMs(to) - toDayMs(from)) / DAY_MS);
}

export function daysInRange({ from, to }: DateRange): string[] {
  return Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => addDays(from, index));
}

function mondayOffset(date: string): number {
  return (new Date(toDayMs(date)).getUTCDay() + 6) % 7;
}

export function weekRange(date: string): DateRange {
  const from = addDays(date, -mondayOffset(date));
  return { from, to: addDays(from, 6) };
}

export function monthRange(date: string): DateRange {
  const [year, month] = date.split("-").map(Number) as [number, number];
  return { from: `${date.slice(0, 7)}-01`, to: fromDayMs(Date.UTC(year, month, 0)) };
}

/** Same day in another month, clamped to its last day: 31 January + 1 is 28 February. */
export function addMonths(date: string, months: number): string {
  const [year, month] = date.split("-").map(Number) as [number, number];
  const { from, to } = monthRange(fromDayMs(Date.UTC(year, month - 1 + months, 1)));
  const sameDay = `${from.slice(0, 8)}${date.slice(8)}`;
  return sameDay > to ? to : sameDay;
}

/** Monday-first weeks. Cells outside the month are null, so the grid shows exactly the exported range. */
export function monthGrid(date: string): Array<Array<string | null>> {
  const range = monthRange(date);
  const cells: Array<string | null> = [...Array<null>(mondayOffset(range.from)).fill(null), ...daysInRange(range)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

export function formatDate(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(toDayMs(date));
}

export function planLookTitle(look: { stylistTitle?: string | null; origin?: string }): string {
  return look.stylistTitle?.trim() || (look.origin === "manual" ? "Manual outfit" : "Fitting Room look");
}

type PackingEntry = { key: string; label: string; count: number };

/** Counts are the number of planned outfits that use the garment or carry the tag. */
export function buildPackingList(plans: PlannedOutfit[]): { garments: PackingEntry[]; tags: PackingEntry[] } {
  const garments = new Map<string, PackingEntry>();
  const tags = new Map<string, PackingEntry>();
  const add = (map: Map<string, PackingEntry>, key: string, label: string) => {
    const entry = map.get(key);
    if (entry) entry.count += 1;
    else map.set(key, { key, label, count: 1 });
  };
  for (const plan of plans) {
    // Older snapshots can lack a title.
    for (const [id, title] of new Map(plan.look.items.map((item) => [item.id, item.title]))) add(garments, id, title || "Untitled garment");
    for (const tag of plan.packingTags) add(tags, tag.toLowerCase(), tag);
  }
  const sorted = (map: Map<string, PackingEntry>) => [...map.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  return { garments: sorted(garments), tags: sorted(tags) };
}

export function parsePlanRange(params: URLSearchParams): DateRange {
  const from = params.get("from");
  const to = params.get("to");
  if (!isCalendarDate(from) || !isCalendarDate(to)) throw new PlanInputError("Choose a valid start and end date.");
  if (to < from) throw new PlanInputError("The end date is before the start date.");
  if (daysBetween(from, to) + 1 > MAX_PLAN_RANGE_DAYS) throw new PlanInputError(`Choose a range of at most ${MAX_PLAN_RANGE_DAYS} days.`);
  return { from, to };
}

function parseText(value: unknown, label: string, maximum: number, multiline = false): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new PlanInputError(`${label} must be text.`);
  const text = (multiline ? value.replace(/\r\n?/g, "\n").replace(/\t/g, " ") : value.replace(/\s+/g, " "))
    // PostgreSQL text rejects NUL; no other control character belongs in a note either.
    .replace(/[^\P{Cc}\n]/gu, "")
    .trim();
  if (text.length > maximum) throw new PlanInputError(`${label} can be at most ${maximum} characters.`);
  return text || null;
}

const parseOccasion = (value: unknown) => parseText(value, "Occasion", MAX_STUDIO_OCCASION_LENGTH);
const parseNotes = (value: unknown) => parseText(value, "Notes", MAX_STUDIO_NOTES_LENGTH, true);
const parseLocation = (value: unknown) => parseText(value, "Location", MAX_PLAN_LOCATION_LENGTH);

function parsePackingTags(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_PACKING_TAGS) {
    throw new PlanInputError(`Add at most ${MAX_PACKING_TAGS} packing tags.`);
  }
  const tags = new Map<string, string>();
  for (const entry of value) {
    const tag = parseText(entry, "A packing tag", MAX_PACKING_TAG_LENGTH);
    if (tag && !tags.has(tag.toLowerCase())) tags.set(tag.toLowerCase(), tag);
  }
  return [...tags.values()];
}

function parseLookId(value: unknown): string {
  if (!isUuid(value)) throw new PlanInputError("Choose a saved look.");
  return value;
}

function parseDate(value: unknown): string {
  if (!isCalendarDate(value)) throw new PlanInputError("Choose a valid date.");
  return value;
}

function asRecord(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new PlanInputError("Invalid request.");
  return body as Record<string, unknown>;
}

export function parsePlanCreate(body: unknown): PlanCreate {
  const raw = asRecord(body);
  if (!Array.isArray(raw.dates) || !raw.dates.length) throw new PlanInputError("Choose at least one date.");
  if (raw.dates.length > MAX_PLAN_DATES) throw new PlanInputError(`Plan at most ${MAX_PLAN_DATES} dates at once.`);
  return {
    lookId: parseLookId(raw.lookId),
    dates: [...new Set(raw.dates.map(parseDate))].sort(),
    occasion: parseOccasion(raw.occasion),
    notes: parseNotes(raw.notes),
    location: parseLocation(raw.location),
    packingTags: parsePackingTags(raw.packingTags),
  };
}

/** Omitted fields stay unchanged; null or an empty value clears them. */
export function parsePlanPatch(body: unknown): PlanPatch {
  const raw = asRecord(body);
  const patch: PlanPatch = {};
  if ("lookId" in raw) patch.lookId = parseLookId(raw.lookId);
  if ("date" in raw) patch.date = parseDate(raw.date);
  if ("occasion" in raw) patch.occasion = parseOccasion(raw.occasion);
  if ("notes" in raw) patch.notes = parseNotes(raw.notes);
  if ("location" in raw) patch.location = parseLocation(raw.location);
  if ("packingTags" in raw) patch.packingTags = parsePackingTags(raw.packingTags);
  if (!Object.keys(patch).length) throw new PlanInputError("Nothing to update.");
  return patch;
}

import { validateOutfitCandidate, type Item } from "./recommend";

export const SAVED_LOOKS_FEED_PAGE_SIZE = 24;
export const SAVED_LOOKS_FEED_MAX_PAGE_SIZE = 48;
export const SAVED_LOOKS_FEED_COLUMNS = [
  "id",
  "render_path",
  "preview_path",
  "outfit_document_id",
  "origin",
  "formula",
  "stylist_title",
  "cohesion",
  "created_at",
  "saved_look_items(item_snapshot,position,role)",
].join(",");

export type SavedLookOrigin = "generated" | "manual" | "assistant";

export type SavedLookFeedItem = {
  id: string;
  image: string;
  renderPath: string | null;
  previewPath: string | null;
  outfitDocumentId: string | null;
  origin: SavedLookOrigin;
  formula: string;
  stylistTitle: string | null;
  cohesion: number | null;
  items: Item[];
  roles: string[];
  hardValid: boolean;
  createdAt: number;
};

export type SavedLookFeedPage = {
  looks: SavedLookFeedItem[];
  offset: number;
  nextOffset: number | null;
  hasMore: boolean;
};

export type SavedLookFeedQuery = {
  offset: number;
  limit: number;
};

export type SavedLookItemRow = {
  item_snapshot: Item;
  position: number;
  role: string;
};

export type SavedLookFeedRow = {
  id: string;
  render_path: string | null;
  preview_path: string | null;
  outfit_document_id: string | null;
  origin: SavedLookOrigin;
  formula: string;
  stylist_title: string | null;
  cohesion: number | null;
  created_at: string;
  saved_look_items: SavedLookItemRow[] | null;
};

export type CompletedRenderJob = {
  result_path: string | null;
  selected_items: Array<{ id?: string }> | null;
};

function boundedInteger(value: string | null, fallback: number, minimum: number, maximum: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(maximum, Math.max(minimum, parsed));
}

export function parseSavedLooksFeedQuery(params: URLSearchParams): SavedLookFeedQuery {
  return {
    offset: boundedInteger(params.get("offset"), 0, 0, 100_000),
    limit: boundedInteger(params.get("limit"), SAVED_LOOKS_FEED_PAGE_SIZE, 1, SAVED_LOOKS_FEED_MAX_PAGE_SIZE),
  };
}

export function orderedSavedLookEntries(row: SavedLookFeedRow): SavedLookItemRow[] {
  return [...(row.saved_look_items ?? [])].sort((a, b) => a.position - b.position);
}

export function savedLookRoles(origin: SavedLookOrigin, storedRoles: string[]): string[] {
  if (origin !== "manual") return storedRoles;
  const layered = storedRoles.some((role) => role === "mid" || role === "outer");
  return storedRoles.map((role) => {
    if (role === "base") return layered ? "base" : "top";
    if (role === "mid") return "overshirt";
    if (role === "shoe") return "shoes";
    return role;
  });
}

/** Only exact item-set matches are safe for attaching a completed render. */
export function findExactRenderPath(itemIdsInput: string[], jobs: CompletedRenderJob[]): string | null {
  const itemIds = [...itemIdsInput].filter(Boolean).sort();
  if (!itemIds.length) return null;
  for (const job of jobs) {
    if (!job.result_path) continue;
    const jobIds = (job.selected_items ?? []).map((item) => item.id).filter((id): id is string => Boolean(id)).sort();
    if (jobIds.length === itemIds.length && jobIds.every((id, index) => id === itemIds[index])) return job.result_path;
  }
  return null;
}

export function findMatchingRenderPath(row: SavedLookFeedRow, jobs: CompletedRenderJob[]): string | null {
  if (row.origin === "manual" || row.render_path) return null;
  return findExactRenderPath(
    orderedSavedLookEntries(row).map((entry) => entry.item_snapshot?.id).filter(Boolean),
    jobs,
  );
}

export function savedLookFeedRowToItem(
  row: SavedLookFeedRow,
  image: string,
  healedRenderPath: string | null = null,
): SavedLookFeedItem {
  const entries = orderedSavedLookEntries(row);
  const items = entries.map((entry) => entry.item_snapshot);
  const roles = savedLookRoles(row.origin, entries.map((entry) => entry.role));
  return {
    id: row.id,
    image,
    renderPath: healedRenderPath ?? row.render_path,
    previewPath: row.preview_path,
    outfitDocumentId: row.outfit_document_id,
    origin: row.origin,
    formula: row.formula,
    stylistTitle: row.stylist_title,
    cohesion: row.cohesion,
    items,
    roles,
    hardValid: items.length > 0 && validateOutfitCandidate(row.formula, items, roles).valid,
    createdAt: new Date(row.created_at).getTime(),
  };
}

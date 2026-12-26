import type { SavedLookItemRow } from "./saved-looks-feed";

/**
 * A frozen, allowlisted copy of a Look that may be shown outside the owner's account
 * (public links and boards). Fields are copied one by one so a new private field on
 * Item can never leak: no ids, notes, dates, source URLs, storage paths or image URLs.
 */
export type LookSnapshot = {
  version: 1;
  title: string;
  items: Array<{ title: string; category: string; role: string; color: string | null }>;
};

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
const text = (value: unknown, fallback: string, max: number) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : fallback);

export function buildLookSnapshot(look: { stylist_title: string | null; saved_look_items: SavedLookItemRow[] | null }): LookSnapshot {
  return {
    version: 1,
    title: text(look.stylist_title, "Untitled outfit", 120),
    items: [...(look.saved_look_items ?? [])]
      .sort((a, b) => a.position - b.position)
      .slice(0, 12)
      .map(({ item_snapshot: item, role }) => ({
        title: text(item?.title, "Garment", 120),
        category: text(item?.category ?? item?.slot, "garment", 40),
        role: text(role, "garment", 40),
        color: typeof item?.color === "string" && HEX_COLOR_RE.test(item.color) ? item.color : null,
      })),
  };
}

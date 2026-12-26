import type { Item } from "../recommend";
import type { SavedLookFeedItem } from "../saved-looks-feed";
import { analyzeManualLook } from "./analysis";
import type { OutfitStudioDocument } from "./document";

export function manualLookCacheItem({
  document,
  items,
  look,
  previous,
  now = Date.now(),
}: {
  document: OutfitStudioDocument;
  items: Item[];
  look: { id: string; image: string; previewPath: string | null };
  previous?: SavedLookFeedItem;
  now?: number;
}): SavedLookFeedItem {
  const roles = document.nodes.slice().sort((a, b) => a.zIndex - b.zIndex).map((node) => node.wearingRole);
  return {
    id: look.id,
    image: look.image,
    renderPath: null,
    previewPath: look.previewPath,
    outfitDocumentId: document.id,
    origin: "manual",
    formula: "manual",
    stylistTitle: document.title,
    cohesion: null,
    items,
    roles,
    hardValid: analyzeManualLook(document).hardValid,
    createdAt: previous?.createdAt ?? now,
  };
}

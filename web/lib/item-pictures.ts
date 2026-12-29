import type { Item } from "./recommend";
import type { StudioEditorState } from "./studio/editor";

type ItemsById = ReadonlyMap<string, Item>;

/** Gives back the same array when nothing changed, so nothing renders or saves again. */
function mapChanged<T>(entries: T[], update: (entry: T) => T): T[] {
  const next = entries.map(update);
  return next.some((entry, index) => entry !== entries[index]) ? next : entries;
}

/**
 * Worn outfits, looks and the Studio canvas hold copies of a garment. The link in a copy ends after
 * an hour and a picture that is still uploading is not stored, so the picture in the list comes first.
 */
export function withListPicture(item: Item, list: ItemsById): Item {
  const image = list.get(item.id)?.image;
  return image && image !== item.image ? { ...item, image } : item;
}

export function withListPictures(items: Item[], list: ItemsById): Item[] {
  return mapChanged(items, (item) => withListPicture(item, list));
}

export function lookWithListPictures<T extends { items: Item[] }>(look: T, list: ItemsById): T {
  const items = withListPictures(look.items, list);
  return items === look.items ? look : { ...look, items };
}

export function canvasWithListPictures(editor: StudioEditorState, list: ItemsById): StudioEditorState {
  const nodes = mapChanged(editor.present.nodes, (node) => {
    const item = withListPicture(node.item, list);
    return item === node.item ? node : { ...node, item };
  });
  return nodes === editor.present.nodes ? editor : { ...editor, present: { ...editor.present, nodes } };
}

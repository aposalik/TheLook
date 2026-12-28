import assert from "node:assert/strict";
import test from "node:test";
import { createStudioDocument, editorStateToDocument } from "./document";
import { createDraftRecord, mergeStudioDocuments, studioContentKey, studioDraftKey } from "./drafts";
import { addGarment, createEditorState } from "./editor";
import { rowsToStudioDocument } from "./persistence";

const ownerId = "00000000-0000-0000-0000-000000000001";
const documentId = "20000000-0000-0000-0000-000000000001";

test("builds owner-scoped IndexedDB keys", () => {
  assert.equal(studioDraftKey(ownerId, documentId), `${ownerId}:${documentId}`);
});

test("creates validated draft records with stable timestamps", () => {
  const document = createStudioDocument({ id: documentId, ownerId, now: "2026-11-26T14:00:00.000Z" });
  const record = createDraftRecord(document, "2026-11-26T14:01:00.000Z");

  assert.equal(record.key, studioDraftKey(ownerId, documentId));
  assert.equal(record.ownerId, ownerId);
  assert.equal(record.document.id, documentId);
  assert.equal(record.savedAt, "2026-11-26T14:01:00.000Z");
});

test("an outfit has the same content key after a round trip through the database", () => {
  const shirt = { id: "linen-shirt", slot: "top", title: "Linen shirt", color: "#ddd0bf", palette: "neutral" as const, image: "/cutouts/shirt.png" };
  const base = createStudioDocument({ id: documentId, ownerId, title: "Weekend ", now: "2026-11-26T14:00:00.000Z" });
  const sent = editorStateToDocument(addGarment(createEditorState(), shirt), base, "2026-11-26T14:01:00.000Z");
  const { id, x, y, width, height, rotation, opacity, flipX, locked, wearingRole, zIndex } = sent.nodes[0]!;
  const returned = rowsToStudioDocument({
    id: documentId,
    user_id: ownerId,
    title: "Weekend",
    schema_version: 2,
    aspect_ratio: "4:5",
    background: { type: "solid", value: "#f4f0e8" },
    template_id: "blank",
    planning: { date: null, notes: "", occasion: "" },
    revision: 1,
    status: "draft",
    created_at: "2026-11-26T14:02:00.000Z",
    updated_at: "2026-11-26T14:02:00.000Z",
    outfit_document_nodes: [{
      id,
      wardrobe_item_id: null,
      catalog_item_id: shirt.id,
      wearing_role: wearingRole,
      transform: { x, y, flipX, width, height, locked, opacity, rotation },
      z_index: zIndex,
      item_snapshot: { id: shirt.id, slot: "top", color: "#ddd0bf", title: "Linen shirt", palette: "neutral" },
    }],
  });
  const key = studioContentKey(sent);
  const node = sent.nodes[0]!;

  assert.equal(studioContentKey(returned), key);
  assert.notEqual(studioContentKey({ ...sent, title: "Weekday" }), key);
  assert.notEqual(studioContentKey({ ...sent, planning: { ...sent.planning, notes: "Bring a coat." } }), key);
  assert.notEqual(studioContentKey({ ...sent, nodes: [] }), key);
  assert.notEqual(studioContentKey({ ...sent, nodes: [{ ...node, x: node.x + 0.01 }] }), key);
  assert.notEqual(studioContentKey({ ...sent, nodes: [{ ...node, itemId: "wool-coat" }] }), key);
});

const at = (minute: number) => `2026-11-26T14:${String(minute).padStart(2, "0")}:00.000Z`;
const copy = (last: number, title: string, revision: number, minute: number, status: "draft" | "saved" | "archived" = "draft") => ({
  ...createStudioDocument({ id: `20000000-0000-0000-0000-00000000000${last}`, ownerId, title, now: at(minute) }), revision, status,
});

test("keeps the newest copy of every outfit", () => {
  const merged = mergeStudioDocuments(
    [copy(1, "edited on this version", 2, 1), copy(2, "older version", 2, 2), copy(3, "edited later", 2, 9), copy(4, "only here", 0, 4), copy(5, "archived", 1, 5, "archived")]
      .map((document) => ({ document })),
    [copy(1, "saved", 2, 6), copy(2, "newer version", 3, 7), copy(3, "newer version", 3, 8), copy(6, "only in the cloud", 1, 3)],
  );

  assert.deepEqual(merged.map((document) => document.title), ["edited later", "newer version", "only here", "only in the cloud", "edited on this version"]);
});

test("an edit made while a save was on its way builds on that save", () => {
  const sentKey = studioContentKey(copy(1, "sent", 1, 1));
  const version = (drafts: Parameters<typeof mergeStudioDocuments>[0], cloud: Parameters<typeof mergeStudioDocuments>[1]) =>
    mergeStudioDocuments(drafts, cloud).map(({ title, revision, status }) => [title, revision, status]);

  // The save arrived, and its answer never did.
  assert.deepEqual(version([{ document: copy(1, "edited since", 1, 2), sentKey }], [copy(1, "sent", 2, 3, "saved")]), [["edited since", 2, "saved"]]);
  // Another device saved after it.
  assert.deepEqual(version([{ document: copy(1, "edited since", 1, 2), sentKey }], [copy(1, "from elsewhere", 3, 3)]), [["from elsewhere", 3, "draft"]]);
  // Nothing was edited since, and this device's clock runs ahead.
  assert.deepEqual(version([{ document: copy(1, "sent", 1, 9) }], [copy(1, "sent", 2, 3)]), [["sent", 2, "draft"]]);
});

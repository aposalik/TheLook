import assert from "node:assert/strict";
import test from "node:test";
import {
  findMatchingRenderPath,
  parseSavedLooksFeedQuery,
  savedLookRoles,
  SAVED_LOOKS_FEED_COLUMNS,
  SAVED_LOOKS_FEED_MAX_PAGE_SIZE,
  SAVED_LOOKS_FEED_PAGE_SIZE,
  type SavedLookFeedRow,
} from "./saved-looks-feed";
import type { Item } from "./recommend";

function item(id: string): Item {
  return {
    id,
    slot: "top",
    title: id,
    color: "#000000",
    palette: "neutral",
    image: "",
    category: "upper",
    layer: "base",
    formality: 2,
    fit: "regular",
    color_role: "neutral",
    source: "user",
  };
}

function row(overrides: Partial<SavedLookFeedRow> = {}): SavedLookFeedRow {
  return {
    id: "10000000-0000-0000-0000-000000000001",
    render_path: null,
    preview_path: null,
    outfit_document_id: null,
    origin: "generated",
    formula: "custom",
    stylist_title: null,
    cohesion: null,
    created_at: "2026-11-29T12:00:00.000Z",
    saved_look_items: [
      { item_snapshot: item("b"), position: 1, role: "bottom" },
      { item_snapshot: item("a"), position: 0, role: "top" },
    ],
    ...overrides,
  };
}

test("bounds saved Looks pagination and keeps a selective feed projection", () => {
  assert.deepEqual(parseSavedLooksFeedQuery(new URLSearchParams({ offset: "24", limit: "999" })), {
    offset: 24,
    limit: SAVED_LOOKS_FEED_MAX_PAGE_SIZE,
  });
  assert.deepEqual(parseSavedLooksFeedQuery(new URLSearchParams({ offset: "-1", limit: "0" })), { offset: 0, limit: 1 });
  assert.equal(parseSavedLooksFeedQuery(new URLSearchParams()).limit, SAVED_LOOKS_FEED_PAGE_SIZE);
  assert.equal(SAVED_LOOKS_FEED_COLUMNS.includes("reason"), false);
  assert.equal(SAVED_LOOKS_FEED_COLUMNS.includes("saved_look_items(item_snapshot,position,role)"), true);
});

test("preserves generated roles and translates manual Studio roles", () => {
  assert.deepEqual(savedLookRoles("generated", ["base", "mid", "shoe"]), ["base", "mid", "shoe"]);
  assert.deepEqual(savedLookRoles("manual", ["base", "shoe"]), ["top", "shoes"]);
  assert.deepEqual(savedLookRoles("manual", ["base", "mid", "outer", "shoe"]), ["base", "overshirt", "outer", "shoes"]);
});

test("auto-heals only exact render item sets and never falls back to an unrelated job", () => {
  const jobs = [
    { result_path: "owner/unrelated.jpg", selected_items: [{ id: "a" }] },
    { result_path: "owner/exact.jpg", selected_items: [{ id: "b" }, { id: "a" }] },
  ];
  assert.equal(findMatchingRenderPath(row(), jobs), "owner/exact.jpg");
  assert.equal(findMatchingRenderPath(row(), jobs.slice(0, 1)), null);
  assert.equal(findMatchingRenderPath(row({ origin: "manual" }), jobs), null);
  assert.equal(findMatchingRenderPath(row({ render_path: "owner/already.jpg" }), jobs), null);
});

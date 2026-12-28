import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadLearningEvents, noteLearningEvent, recordLearningEvent } from "./server-learning";

test("loads the newest events, oldest first, once history exceeds the limit", async () => {
  const rows = Array.from({ length: 250 }, (_, index) => ({
    id: `event-${index}`,
    event_type: "worn",
    item_ids: ["shirt", "jeans"],
    roles: ["top", "bottom"],
    hard_valid: true,
    created_at: new Date(Date.UTC(2026, 0, 1) + index * 60_000).toISOString(),
  }));
  // Applies order and limit the way Postgres would.
  let result = rows;
  const query = {
    select: () => query,
    eq: () => query,
    order: (_column: string, { ascending }: { ascending: boolean }) => {
      result = ascending ? [...rows] : [...rows].reverse();
      return query;
    },
    limit: async (count: number) => ({ data: result.slice(0, count), error: null }),
  };
  const client = { from: () => query } as unknown as SupabaseClient;

  const events = await loadLearningEvents(client, "user");
  assert.equal(events.length, 200);
  assert.equal(events[0]!.id, "event-50");
  assert.equal(events.at(-1)!.id, "event-249");
});

test("a garment that is on the canvas twice counts once, in its first role", async () => {
  const rows: Array<{ item_ids: string[]; roles: string[] }> = [];
  const client = {
    from: () => ({ upsert: async (row: (typeof rows)[number]) => { rows.push(row); return { error: null }; } }),
  } as unknown as SupabaseClient;
  const event = { type: "manual_saved", itemIds: ["tee", "jeans", "tee"], roles: ["base", "bottom", "overshirt"], hardValid: false } as const;

  await recordLearningEvent(client, "user", { ...event, itemIds: [...event.itemIds], roles: [...event.roles] });
  assert.deepEqual(rows.map(({ item_ids, roles }) => [item_ids, roles]), [[["tee", "jeans"], ["base", "bottom"]]]);

  await assert.rejects(recordLearningEvent(client, "user", { ...event, itemIds: ["tee", "jeans"], roles: [...event.roles] }), /Invalid/);
  assert.equal(rows.length, 1);
});

test("an event that can't be stored doesn't fail the save it belongs to", async (t) => {
  t.mock.method(console, "error", () => {});
  let message: string | null = "database is down";
  const client = { from: () => ({ upsert: async () => ({ error: message ? { message } : null }) }) } as unknown as SupabaseClient;
  const note = () => noteLearningEvent(client, "user", { type: "worn", itemIds: ["tee"], roles: ["top"], hardValid: true });

  assert.equal(await note(), false);
  message = null;
  assert.equal(await note(), true);
});

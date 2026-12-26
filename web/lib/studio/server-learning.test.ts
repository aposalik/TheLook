import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadLearningEvents } from "./server-learning";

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

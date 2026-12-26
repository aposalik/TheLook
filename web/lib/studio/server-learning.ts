import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  normalizeLearningEvents,
  type LearningEvent,
  type LearningEventType,
} from "./learning";

export async function loadLearningEvents(
  supabase: SupabaseClient,
  userId: string,
  limit = 200,
): Promise<LearningEvent[]> {
  const { data, error } = await supabase
    .from("outfit_learning_events")
    .select("id, event_type, item_ids, roles, hard_valid, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(Math.max(1, Math.min(limit, 200)));
  if (error) throw new Error(`loadLearningEvents: ${error.message}`);

  return normalizeLearningEvents((data ?? []).map((row) => ({
    id: row.id,
    type: row.event_type,
    itemIds: row.item_ids,
    roles: row.roles,
    hardValid: row.hard_valid,
    createdAt: new Date(row.created_at).getTime(),
  })), limit);
}

export async function recordLearningEvent(
  supabase: SupabaseClient,
  userId: string,
  input: {
    id?: string;
    type: LearningEventType;
    itemIds: string[];
    roles: string[];
    hardValid: boolean;
    createdAt?: number;
  },
): Promise<LearningEvent> {
  const [event] = normalizeLearningEvents([{
    ...input,
    id: input.id ?? randomUUID(),
    createdAt: input.createdAt ?? Date.now(),
  }]);
  if (!event) throw new Error("Invalid learning event.");

  const { error } = await supabase.from("outfit_learning_events").upsert({
    id: event.id,
    user_id: userId,
    event_type: event.type,
    item_ids: event.itemIds,
    roles: event.roles,
    hard_valid: event.hardValid,
    created_at: new Date(event.createdAt).toISOString(),
  }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw new Error(`recordLearningEvent: ${error.message}`);
  return event;
}

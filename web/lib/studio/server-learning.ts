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
  // A garment can be on the canvas twice. It counts once, in the role it has first.
  const isFirst = (_: string, index: number) => !input.itemIds.slice(0, index).includes(input.itemIds[index]!);
  const [event] = normalizeLearningEvents([{
    ...input,
    itemIds: input.itemIds.filter(isFirst),
    roles: input.roles.filter(isFirst),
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

/** For events on the side: a finished save or delete must not answer with an error because its event was refused. */
export async function noteLearningEvent(...input: Parameters<typeof recordLearningEvent>): Promise<boolean> {
  try {
    await recordLearningEvent(...input);
    return true;
  } catch (error) {
    console.error("[learning] event not stored:", error instanceof Error ? error.message : String(error));
    return false;
  }
}

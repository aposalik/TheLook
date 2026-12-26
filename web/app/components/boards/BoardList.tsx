"use client";

import { useState } from "react";
import { ChevronRight, Plus, UsersRound } from "lucide-react";
import { BOARD_LIMITS, canAddLooks, type BoardSummary } from "@/lib/boards";
import type { SavedLook } from "../Lookbook";
import { OutfitThumbnail } from "./AddOutfit";
import { AudienceNotice, boardRequest, ErrorNote, fieldClass, labelClass, LoadState, primaryButton, ROLE_LABELS, secondaryButton, useAction, useBoardData } from "./shared";

export default function BoardList({ lookToAdd, onCancelAdd, onOpen }: { lookToAdd: SavedLook | null; onCancelAdd: () => void; onOpen: (boardId: string) => void }) {
  const { data, error, status, reload } = useBoardData<{ boards: BoardSummary[] }>("");
  const [creating, setCreating] = useState(false);
  const adding = useAction();

  if (!data) return <LoadState error={error} status={status} onRetry={reload} />;
  const boards = lookToAdd ? data.boards.filter((board) => canAddLooks(board.role)) : data.boards;

  function choose(board: BoardSummary) {
    if (!lookToAdd) return onOpen(board.id);
    void adding.run(async () => {
      await boardRequest(`/${board.id}/looks`, "POST", { lookId: lookToAdd.id });
      onOpen(board.id);
    });
  }

  return (
    <div>
      {lookToAdd && (
        <div className="mb-5">
          <div className="flex items-center gap-3">
            <div className="w-16 shrink-0"><OutfitThumbnail look={lookToAdd} /></div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold">Add to which board?</h3>
              <p className="truncate text-xs text-[#8A8480]">{lookToAdd.stylistTitle ?? "Untitled outfit"}</p>
              <button type="button" onClick={onCancelAdd} className="mt-1 text-xs font-semibold text-[#5F4C34] underline underline-offset-2">Do not add</button>
            </div>
          </div>
          <div className="mt-3"><AudienceNotice /></div>
        </div>
      )}
      {boards.length > 0 ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {boards.map((board) => (
            <li key={board.id}>
              <button type="button" disabled={adding.busy} onClick={() => choose(board)} className="flex w-full items-center gap-3 rounded-xl border border-[#E8E3DB] bg-white p-4 text-left transition hover:border-[#C4A882] disabled:opacity-50">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{board.title}</span>
                  <span className="mt-0.5 block text-xs text-[#8A8480]">{ROLE_LABELS[board.role]} · {board.memberCount} {board.memberCount === 1 ? "person" : "people"} · {board.lookCount} {board.lookCount === 1 ? "outfit" : "outfits"}</span>
                </span>
                {lookToAdd ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#5F4C34]"><Plus aria-hidden="true" className="h-3.5 w-3.5" />Add</span> : <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[#8A8480]" />}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-xl border border-dashed border-[#D9C6A8] bg-[#FBF8F1] p-5 text-center">
          <UsersRound aria-hidden="true" className="mx-auto h-5 w-5 text-[#C4A882]" />
          <p className="mt-2 text-sm font-semibold">{lookToAdd ? "No board you can add to yet" : "No boards yet"}</p>
          <p className="mt-1 text-xs leading-5 text-[#8A8480]">Create a board, invite people by link, and collect Manual Outfits to talk about.</p>
        </div>
      )}
      <ErrorNote>{adding.error}</ErrorNote>
      <div className="mt-5">
        {creating
          ? <CreateBoard displayName={data.boards[0]?.displayName ?? ""} onCancel={() => setCreating(false)} onCreated={(id) => { if (lookToAdd) { setCreating(false); reload(); } else onOpen(id); }} />
          : <button type="button" onClick={() => setCreating(true)} className={primaryButton}><Plus aria-hidden="true" className="h-3.5 w-3.5" />New board</button>}
      </div>
    </div>
  );
}

function CreateBoard({ displayName, onCancel, onCreated }: { displayName: string; onCancel: () => void; onCreated: (id: string) => void }) {
  const [form, setForm] = useState({ title: "", description: "", displayName });
  const { busy, error, run } = useAction();

  return (
    <form
      onSubmit={(event) => { event.preventDefault(); void run(async () => onCreated((await boardRequest<{ id: string }>("", "POST", form)).id)); }}
      className="space-y-3 rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] p-4"
    >
      <h3 className="text-sm font-semibold">New board</h3>
      <label className={labelClass}>Board name
        <input autoFocus required maxLength={BOARD_LIMITS.title} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className={fieldClass} />
      </label>
      <label className={labelClass}>Description (optional)
        <textarea rows={2} maxLength={BOARD_LIMITS.description} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className={fieldClass} />
      </label>
      <label className={labelClass}>Your name on this board
        <input required maxLength={BOARD_LIMITS.displayName} value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} className={fieldClass} />
        <span className="mt-1 block font-normal text-[#8A8480]">Shown to members and to people who open an invite link. Your email is never shown.</span>
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={primaryButton}>{busy ? "Creating…" : "Create board"}</button>
        <button type="button" disabled={busy} onClick={onCancel} className={secondaryButton}>Cancel</button>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}

"use client";
/* eslint-disable @next/next/no-img-element -- membership-checked images must not go through the shared optimizer cache */

import { useState } from "react";
import { ArrowLeft, LogOut, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { BOARD_LIMITS, canAddLooks, type BoardDetail } from "@/lib/boards";
import type { SavedLook } from "../Lookbook";
import AddOutfit from "./AddOutfit";
import BoardOutfit from "./BoardOutfit";
import BoardPeople from "./BoardPeople";
import { boardRequest, ConfirmButton, ErrorNote, fieldClass, labelClass, LoadState, primaryButton, ROLE_LABELS, secondaryButton, useAction, useBoardData } from "./shared";

type Tab = "outfits" | "people";

export default function BoardView({ boardId, manualOutfits, onBack }: { boardId: string; manualOutfits: SavedLook[]; onBack: () => void }) {
  const { data, error, status, reload } = useBoardData<{ board: BoardDetail }>(`/${encodeURIComponent(boardId)}`);
  const [tab, setTab] = useState<Tab>("outfits");
  const [openLookId, setOpenLookId] = useState<string | null>(null);
  const [mode, setMode] = useState<"view" | "add" | "edit">("view");

  const back = (label: string, onClick: () => void) => <button type="button" onClick={onClick} className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#5F4C34] hover:text-[#1A1A1A]"><ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />{label}</button>;

  if (!data) return <div>{back("All boards", onBack)}<LoadState error={error} status={status} onRetry={reload} /></div>;
  const { board } = data;
  const isOwner = board.role === "owner";
  const names = new Map(board.members.map((member) => [member.userId, member.displayName]));
  const nameOf = (userId: string) => names.get(userId) ?? "Former member";
  const openLook = board.looks.find((look) => look.id === openLookId);

  if (openLook) {
    return (
      <div>
        {back(board.title, () => setOpenLookId(null))}
        <BoardOutfit key={openLook.id} board={board} look={openLook} nameOf={nameOf} onRemoved={() => { setOpenLookId(null); reload(); }} />
      </div>
    );
  }

  return (
    <div>
      {back("All boards", onBack)}
      {mode === "edit" ? (
        <EditBoard board={board} onDone={() => { setMode("view"); reload(); }} onCancel={() => setMode("view")} />
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-lg font-semibold">{board.title}</h3>
            {board.description && <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-[#5F4C34]">{board.description}</p>}
            <p className="mt-1 text-xs text-[#8A8480]">You are {board.role === "viewer" ? "a" : "an"} {ROLE_LABELS[board.role].toLowerCase()} on this board.</p>
          </div>
          <div className="flex gap-2">
            {isOwner && <button type="button" onClick={() => setMode("edit")} className={secondaryButton}><Pencil aria-hidden="true" className="h-3.5 w-3.5" />Edit</button>}
            <button type="button" onClick={reload} className={secondaryButton}><RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />Refresh</button>
          </div>
        </div>
      )}

      <div role="group" aria-label="Board sections" className="my-5 grid grid-cols-2 rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] p-1">
        {(["outfits", "people"] as const).map((value) => (
          <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)} className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${tab === value ? "bg-white shadow-sm" : "text-[#8A8480]"}`}>
            {value === "outfits" ? `Outfits (${board.looks.length})` : `People (${board.members.length})`}
          </button>
        ))}
      </div>

      {tab === "people" ? <BoardPeople board={board} onChanged={reload} /> : (
        <>
          {canAddLooks(board.role) && (mode === "add"
            ? <AddOutfit boardId={board.id} manualOutfits={manualOutfits} onAdded={() => { setMode("view"); reload(); }} onCancel={() => setMode("view")} />
            : <button type="button" onClick={() => setMode("add")} className={primaryButton}><Plus aria-hidden="true" className="h-3.5 w-3.5" />Add outfit</button>)}
          {board.looks.length === 0 ? <p className="mt-4 text-sm text-[#8A8480]">No outfits on this board yet.</p> : (
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {board.looks.map((look) => (
                <li key={look.id}>
                  <button type="button" onClick={() => setOpenLookId(look.id)} className="block w-full text-left">
                    <img src={`/api/boards/${board.id}/looks/${look.id}/image`} alt="" loading="lazy" className="aspect-[4/5] w-full rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] object-cover transition hover:border-[#C4A882]" />
                    <span className="mt-1.5 block truncate text-xs font-semibold">{look.snapshot.title}</span>
                    <span className="block truncate text-[11px] text-[#8A8480]">Added by {nameOf(look.addedBy)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <div className="mt-8 border-t border-[#E8E3DB] pt-4">
        {isOwner
          ? <ConfirmButton label="Delete board" icon={<Trash2 aria-hidden="true" className="h-3.5 w-3.5" />} question="Delete this board with all its outfits and comments, for everyone? This cannot be undone. Original outfits in people's Looks are not affected." confirmLabel="Delete board" onConfirm={async () => { await boardRequest(`/${board.id}`, "DELETE"); onBack(); }} />
          : <ConfirmButton label="Leave board" icon={<LogOut aria-hidden="true" className="h-3.5 w-3.5" />} question="Leave this board? You lose access straight away. Outfits and comments you added stay, so remove them first if you do not want to leave them behind." confirmLabel="Leave board" onConfirm={async () => { await boardRequest(`/${board.id}/members/${board.userId}`, "DELETE"); onBack(); }} />}
      </div>
    </div>
  );
}

function EditBoard({ board, onDone, onCancel }: { board: BoardDetail; onDone: () => void; onCancel: () => void }) {
  const [form, setForm] = useState({ title: board.title, description: board.description });
  const { busy, error, run } = useAction();
  return (
    <form onSubmit={(event) => { event.preventDefault(); void run(async () => { await boardRequest(`/${board.id}`, "PATCH", form); onDone(); }); }} className="space-y-3 rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] p-4">
      <label className={labelClass}>Board name
        <input autoFocus required maxLength={BOARD_LIMITS.title} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className={fieldClass} />
      </label>
      <label className={labelClass}>Description (optional)
        <textarea rows={2} maxLength={BOARD_LIMITS.description} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className={fieldClass} />
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={primaryButton}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" disabled={busy} onClick={onCancel} className={secondaryButton}>Cancel</button>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}

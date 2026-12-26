"use client";
/* eslint-disable @next/next/no-img-element -- private signed previews use runtime URLs */

import { useState } from "react";
import type { SavedLook } from "../Lookbook";
import { AudienceNotice, boardRequest, ErrorNote, primaryButton, secondaryButton, useAction } from "./shared";

export function OutfitThumbnail({ look }: { look: SavedLook }) {
  return (
    <span className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] text-center text-[10px] text-[#8A8480]">
      {look.image ? <img src={look.image} alt="" loading="lazy" className="h-full w-full object-cover" /> : `${look.items.length} pieces`}
    </span>
  );
}

export default function AddOutfit({ boardId, manualOutfits, onAdded, onCancel }: { boardId: string; manualOutfits: SavedLook[]; onAdded: () => void; onCancel: () => void }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  return (
    <section className="rounded-xl border border-[#E8E3DB] p-4">
      <h4 className="text-sm font-semibold">Add a Manual Outfit</h4>
      <p className="mb-3 mt-0.5 text-xs leading-5 text-[#8A8480]">Fitting Room Looks are photos of you, so they cannot be added. Missing an older outfit? Load it in Looks first.</p>
      <AudienceNotice />
      {manualOutfits.length > 0 ? (
        <div role="group" aria-label="Manual Outfits" className="mt-3 grid max-h-80 grid-cols-3 gap-2 overflow-y-auto p-1 sm:grid-cols-5">
          {manualOutfits.map((look) => {
            const title = look.stylistTitle ?? "Untitled outfit";
            return (
              <button key={look.id} type="button" aria-pressed={selectedId === look.id} onClick={() => setSelectedId(look.id)} className={`rounded-xl p-1 text-left ${selectedId === look.id ? "ring-2 ring-[#1A1A1A]" : "hover:bg-[#F7F5F0]"}`}>
                <OutfitThumbnail look={look} />
                <span className="mt-1 block truncate text-[11px] font-medium">{title}</span>
              </button>
            );
          })}
        </div>
      ) : <p className="mt-3 text-sm text-[#8A8480]">No Manual Outfits yet. Build one in Outfit Studio and choose Save to Looks.</p>}
      <div className="mt-4 flex gap-2">
        <button type="button" disabled={!selectedId || busy} onClick={() => void run(async () => { await boardRequest(`/${boardId}/looks`, "POST", { lookId: selectedId }); onAdded(); })} className={primaryButton}>{busy ? "Adding…" : "Add to board"}</button>
        <button type="button" disabled={busy} onClick={onCancel} className={secondaryButton}>Cancel</button>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}

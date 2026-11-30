"use client";
/* eslint-disable @next/next/no-img-element -- private signed previews use runtime URLs */

import { useMemo, useState } from "react";
import type { Item } from "@/lib/recommend";

export type SavedLook = {
  id: string;
  image: string;
  renderPath?: string | null;
  previewPath?: string | null;
  outfitDocumentId?: string | null;
  origin?: "generated" | "manual" | "assistant";
  items: Item[];
  roles?: string[];
  hardValid?: boolean;
  createdAt: number;
  formula?: string;
  stylistTitle?: string | null;
  cohesion?: number | null;
};

type Collection = "fitting" | "manual";

export default function Lookbook({
  open, looks, onClose, onOpen, onWear, onRemove, onEdit, hasMore, loadingMore, onLoadMore,
}: {
  open: boolean; looks: SavedLook[]; onClose: () => void;
  onOpen: (look: SavedLook) => void; onWear: (look: SavedLook) => void; onRemove: (id: string) => void;
  onEdit?: (look: SavedLook) => void;
  hasMore: boolean; loadingMore: boolean; onLoadMore: () => void | Promise<void>;
}) {
  const [collection, setCollection] = useState<Collection>("fitting");
  const fittingLooks = useMemo(() => looks.filter((look) => look.origin !== "manual"), [looks]);
  const manualOutfits = useMemo(() => looks.filter((look) => look.origin === "manual"), [looks]);
  const visibleLooks = collection === "manual" ? manualOutfits : fittingLooks;

  return (
    <>
      {open && <button type="button" aria-label="Close Looks" className="fixed inset-0 z-40 bg-black/40" onClick={onClose} />}
      <aside aria-hidden={!open} className={`fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col bg-white shadow-xl transition-transform ${open ? "translate-x-0" : "translate-x-full"}`}>
        <div className="border-b border-[#E8E3DB] px-6 pb-3 pt-4">
          <div className="flex items-center justify-between">
            <div><h2 className="text-base font-semibold text-[#1A1A1A]">Your collections</h2><p className="mt-0.5 text-[11px] text-[#8A8480]">Fitting Room renders and Studio outfits stay separate.</p></div>
            <button type="button" onClick={onClose} aria-label="Close" className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F7F5F0] text-lg text-[#8A8480] hover:text-[#1A1A1A]">×</button>
          </div>
          <div className="mt-4 grid grid-cols-2 rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] p-1" role="tablist" aria-label="Saved outfit collections">
            <button type="button" role="tab" aria-selected={collection === "fitting"} onClick={() => setCollection("fitting")} className={`rounded-lg px-3 py-2 text-[11px] font-bold transition ${collection === "fitting" ? "bg-white text-[#1A1A1A] shadow-sm" : "text-[#81786d]"}`}>Fitting Room Looks <span className="ml-1 text-[10px] text-[#9a9185]">{fittingLooks.length}</span></button>
            <button type="button" role="tab" aria-selected={collection === "manual"} onClick={() => setCollection("manual")} className={`rounded-lg px-3 py-2 text-[11px] font-bold transition ${collection === "manual" ? "bg-white text-[#1A1A1A] shadow-sm" : "text-[#81786d]"}`}>Manual Outfits <span className="ml-1 text-[10px] text-[#9a9185]">{manualOutfits.length}</span></button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {visibleLooks.length === 0 ? (
            <div className="p-6 text-sm text-[#8A8480]">
              {collection === "manual" ? "No manual outfits yet. Build one in Outfit Studio and choose Save to Looks." : "No Fitting Room Looks yet. Render an outfit, then save it here."}
              {hasMore && <button type="button" onClick={() => void onLoadMore()} disabled={loadingMore} className="mt-4 block rounded-xl border border-[#D9C6A8] px-4 py-2 text-xs font-semibold text-[#5F4C34] disabled:opacity-60">{loadingMore ? "Checking…" : "Load older items"}</button>}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 p-4">
              {visibleLooks.map((look) => (
                <article key={look.id} className="relative">
                  <button type="button" onClick={() => onOpen(look)} className="block w-full overflow-hidden rounded-2xl border border-[#E8E3DB] bg-[#F7F5F0]" style={{ aspectRatio: look.origin === "manual" ? "4 / 5" : "9 / 16" }}>
                    {look.image ? <img src={look.image} alt={look.origin === "manual" ? "manual outfit" : "saved fitting room look"} className="h-full w-full object-cover" /> : (
                      <div className="flex h-full w-full flex-col items-center justify-between bg-[#F7F5F0] p-3.5 text-[#8A8480]">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#C4A882]">{look.origin === "manual" ? "Manual Outfit" : "Fitting Look"}</span>
                        <div className="my-auto grid w-full grid-cols-2 gap-1.5">{look.items.slice(0, 4).map((item) => <div key={item.id} className="flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-[#E8E3DB] bg-white p-1">{item.image ? <img src={item.image} alt="" className="h-full w-full object-contain" /> : <span className="text-xs">👕</span>}</div>)}</div>
                        <p className="w-full truncate text-center text-[10px] font-medium text-[#1A1A1A]">{look.stylistTitle ?? `${look.items.length} pieces`}</p>
                      </div>
                    )}
                  </button>
                  <button type="button" onClick={() => onRemove(look.id)} aria-label="Remove" className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-xs text-white">×</button>
                  {onEdit && <button type="button" onClick={() => onEdit(look)} className="absolute bottom-10 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#1f6b55] px-3 py-1.5 text-[9px] font-bold text-white shadow-md">Edit in Studio</button>}
                  <button type="button" onClick={() => onWear(look)} className="mt-1.5 w-full rounded-xl border border-[#D9C6A8] bg-[#FBF8F1] px-2 py-1.5 text-[9px] font-bold text-[#5F4C34] hover:border-[#B99B70]">Wear this {look.origin === "manual" ? "outfit" : "look"}</button>
                </article>
              ))}
              {hasMore && <button type="button" onClick={() => void onLoadMore()} disabled={loadingMore} className="col-span-2 rounded-2xl border border-[#D9C6A8] bg-[#FBF8F1] px-4 py-3 text-xs font-semibold text-[#5F4C34] transition hover:border-[#B99B70] disabled:cursor-wait disabled:opacity-60">{loadingMore ? "Loading more…" : `Load more ${collection === "manual" ? "Manual Outfits" : "Fitting Room Looks"}`}</button>}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

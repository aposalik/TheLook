"use client";
/* eslint-disable @next/next/no-img-element -- private signed previews use runtime URLs */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CalendarPlus, Pencil, Share2, Shirt, Trash2, X, type LucideIcon } from "lucide-react";
import type { Item } from "@/lib/recommend";
import { useBackDismiss } from "../hooks/useBackDismiss";
import { useIsPhone } from "../hooks/useIsPhone";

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
  open, looks, onClose, onOpen, onWear, onRemove, onEdit, onShare, onPlan, hasMore, loadingMore, onLoadMore,
}: {
  open: boolean; looks: SavedLook[]; onClose: () => void;
  onOpen: (look: SavedLook) => void; onWear: (look: SavedLook) => void; onRemove: (id: string) => void;
  onEdit?: (look: SavedLook) => void;
  onShare?: (look: SavedLook) => void; onPlan?: (look: SavedLook) => void;
  hasMore: boolean; loadingMore: boolean; onLoadMore: () => void | Promise<void>;
}) {
  const isPhone = useIsPhone();
  const [collection, setCollection] = useState<Collection>("fitting");
  const [pendingRemoval, setPendingRemoval] = useState<SavedLook | null>(null);
  const removeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const deleteButtonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const fittingLooks = useMemo(() => looks.filter((look) => look.origin !== "manual"), [looks]);
  const manualOutfits = useMemo(() => looks.filter((look) => look.origin === "manual"), [looks]);
  const visibleLooks = collection === "manual" ? manualOutfits : fittingLooks;

  const closeRemovalDialog = useCallback(() => {
    setPendingRemoval(null);
    window.requestAnimationFrame(() => removeTriggerRef.current?.focus());
  }, []);

  useBackDismiss(isPhone && pendingRemoval !== null, closeRemovalDialog);

  useEffect(() => {
    if (open) panelRef.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open || pendingRemoval) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, open, pendingRemoval]);

  useEffect(() => {
    if (!pendingRemoval) return;
    cancelButtonRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRemovalDialog();
        return;
      }
      if (event.key !== "Tab") return;
      const first = cancelButtonRef.current;
      const last = deleteButtonRef.current;
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [closeRemovalDialog, pendingRemoval]);

  return (
    <>
      {open && <button type="button" aria-label="Close Looks" className="fixed inset-0 z-[75] bg-black/40" onClick={onClose} />}
      <aside ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Your collections" inert={!open} className={`touch-targets fixed right-0 top-0 z-[80] flex h-full w-full max-w-md flex-col bg-white pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)] outline-none transition-transform ${open ? "translate-x-0 shadow-xl" : "translate-x-full"}`}>
        <div className="border-b border-[#E8E3DB] px-6 pb-3 pt-4 max-md:px-4">
          <div className="flex items-center justify-between gap-3">
            <div><h2 className="text-base font-semibold text-[#1A1A1A]">Your collections</h2><p className="mt-0.5 text-[11px] text-[#8A8480]">Fitting Room renders and Studio outfits stay separate.</p></div>
            <button type="button" onClick={onClose} aria-label="Close collections" title="Close collections" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F7F5F0] text-[#8A8480] hover:text-[#1A1A1A]"><X aria-hidden="true" className="h-4 w-4" /></button>
          </div>
          <div className="mt-4 grid grid-cols-2 rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] p-1" role="tablist" aria-label="Saved outfit collections">
            <button type="button" role="tab" aria-selected={collection === "fitting"} onClick={() => setCollection("fitting")} className={`rounded-lg px-3 py-2 text-[11px] font-bold transition ${collection === "fitting" ? "bg-white text-[#1A1A1A] shadow-sm" : "text-[#81786d]"}`}>Fitting Room Looks <span className="ml-1 text-[10px] text-[#9a9185]">{fittingLooks.length}</span></button>
            <button type="button" role="tab" aria-selected={collection === "manual"} onClick={() => setCollection("manual")} className={`rounded-lg px-3 py-2 text-[11px] font-bold transition ${collection === "manual" ? "bg-white text-[#1A1A1A] shadow-sm" : "text-[#81786d]"}`}>Manual Outfits <span className="ml-1 text-[10px] text-[#9a9185]">{manualOutfits.length}</span></button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
          {visibleLooks.length === 0 ? (
            <div className="p-6 text-sm text-[#8A8480]">
              {collection === "manual" ? "No manual outfits yet. Build one in Outfit Studio and choose Save to Looks." : "No Fitting Room Looks yet. Render an outfit, then save it here."}
              {hasMore && <button type="button" onClick={() => void onLoadMore()} disabled={loadingMore} className="mt-4 block rounded-xl border border-[#D9C6A8] px-4 py-2 text-xs font-semibold text-[#5F4C34] disabled:opacity-60">{loadingMore ? "Checking…" : "Load older items"}</button>}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 p-4">
              {visibleLooks.map((look) => (
                <article key={look.id}>
                  <div className="relative">
                    <button type="button" onClick={() => onOpen(look)} className="block w-full overflow-hidden rounded-2xl border border-[#E8E3DB] bg-[#F7F5F0]" style={{ aspectRatio: look.origin === "manual" ? "4 / 5" : "9 / 16" }}>
                      {look.image ? <img src={look.image} alt={look.origin === "manual" ? "manual outfit" : "saved fitting room look"} className={`h-full w-full ${look.origin === "manual" ? "object-contain" : "object-cover"}`} /> : (
                        <div className="flex h-full w-full flex-col items-center justify-between bg-[#F7F5F0] p-3.5 text-[#8A8480]">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#C4A882] max-md:self-start max-md:pr-9">{look.origin === "manual" ? "Manual Outfit" : "Fitting Look"}</span>
                          <div className="my-auto grid w-full grid-cols-2 gap-1.5">{look.items.slice(0, 4).map((item) => <div key={item.id} className="flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-[#E8E3DB] bg-white p-1">{item.image ? <img src={item.image} alt="" className="h-full w-full object-contain" /> : <span className="text-xs">👕</span>}</div>)}</div>
                          <p className="w-full truncate text-center text-[10px] font-medium text-[#1A1A1A]">{look.stylistTitle ?? `${look.items.length} pieces`}</p>
                        </div>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(event) => {
                        removeTriggerRef.current = event.currentTarget;
                        setPendingRemoval(look);
                      }}
                      aria-label={`Delete ${look.stylistTitle ?? "saved look"}`}
                      title="Delete look"
                      className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white transition hover:bg-rose-700"
                    ><Trash2 aria-hidden="true" className="h-3.5 w-3.5" /></button>
                    {onEdit && <button type="button" onClick={() => onEdit(look)} className="absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-[#1f6b55] px-3 py-1.5 text-[9px] max-md:text-xs font-bold text-white shadow-md"><Pencil aria-hidden="true" className="h-3 w-3" />Edit in Studio</button>}
                  </div>
                  <button type="button" onClick={() => onWear(look)} className="mt-1.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#D9C6A8] bg-[#FBF8F1] px-2 py-1.5 text-[9px] max-md:text-xs font-bold text-[#5F4C34] hover:border-[#B99B70]"><Shirt aria-hidden="true" className="h-3 w-3" />Wear this {look.origin === "manual" ? "outfit" : "look"}</button>
                  <div className="mt-1.5 flex gap-1.5">
                    {onPlan && <LookAction label="Plan" icon={CalendarPlus} onClick={() => onPlan(look)} />}
                    {onShare && <LookAction label="Share" icon={Share2} onClick={() => onShare(look)} />}
                  </div>
                </article>
              ))}
              {hasMore && <button type="button" onClick={() => void onLoadMore()} disabled={loadingMore} className="col-span-2 rounded-2xl border border-[#D9C6A8] bg-[#FBF8F1] px-4 py-3 text-xs font-semibold text-[#5F4C34] transition hover:border-[#B99B70] disabled:cursor-wait disabled:opacity-60">{loadingMore ? "Loading more…" : `Load more ${collection === "manual" ? "Manual Outfits" : "Fitting Room Looks"}`}</button>}
            </div>
          )}
        </div>
      </aside>
      {pendingRemoval && (
        <div
          className="touch-targets fixed inset-0 z-[90] grid place-items-center bg-black/55 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeRemovalDialog();
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="delete-look-title" aria-describedby="delete-look-description" className="w-full max-w-sm rounded-2xl border border-[#E8E3DB] bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-rose-50 text-rose-700"><AlertTriangle aria-hidden="true" className="h-5 w-5" /></span>
              <div>
                <h2 id="delete-look-title" className="text-base font-semibold text-[#1A1A1A]">Delete this outfit?</h2>
                <p id="delete-look-description" className="mt-1 text-sm leading-5 text-[#6F6861]">Are you sure you want to delete this outfit? This action cannot be undone.</p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button ref={cancelButtonRef} type="button" onClick={closeRemovalDialog} className="rounded-xl border border-[#D9D2C7] bg-white px-4 py-2 text-sm font-semibold text-[#3F3932] hover:bg-[#F7F5F0]">Cancel</button>
              <button
                ref={deleteButtonRef}
                type="button"
                onClick={() => {
                  const lookId = pendingRemoval.id;
                  setPendingRemoval(null);
                  onRemove(lookId);
                  window.requestAnimationFrame(() => panelRef.current?.focus());
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800"
              ><Trash2 aria-hidden="true" className="h-4 w-4" />Delete</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function LookAction({ label, icon: Icon, onClick }: { label: string; icon: LucideIcon; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-[#E8E3DB] bg-white px-1 py-1.5 text-[9px] max-md:text-xs font-bold text-[#5F4C34] hover:border-[#B99B70]">
      <Icon aria-hidden="true" className="h-3 w-3" />{label}
    </button>
  );
}

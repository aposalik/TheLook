"use client";
/* eslint-disable @next/next/no-img-element -- wardrobe thumbnails include runtime-signed private URLs */

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Images, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import type { Item } from "@/lib/recommend";
import type { SheetSnap } from "@/lib/sheet";
import { WARDROBE_GROUPS, filterWardrobe, type WardrobeGroup } from "@/lib/wardrobe-groups";

type Filter = WardrobeGroup | "all";

const FILTERS: { key: Filter; label: string }[] = [{ key: "all", label: "All" }, ...WARDROBE_GROUPS];

/** One filter shared by the chips in the sheet header and the strip in its body. */
export function useWardrobeBrowser(items: Item[]) {
  const [group, setGroup] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const visible = useMemo(() => filterWardrobe(items, group, query), [group, items, query]);
  return { group, setGroup, query, setQuery, visible };
}

export type WardrobeBrowser = ReturnType<typeof useWardrobeBrowser>;

export function CategoryChips({ browser }: { browser: WardrobeBrowser }) {
  return (
    <div role="group" aria-label="Filter wardrobe" className="flex overflow-x-auto overscroll-x-contain pl-3 [scrollbar-width:none]">
      {FILTERS.map(({ key, label }) => {
        const selected = browser.group === key;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={selected}
            onClick={(event) => {
              browser.setGroup(key);
              event.currentTarget.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
            }}
            className="flex h-11 min-w-11 shrink-0 touch-manipulation items-center justify-center px-1"
          >
            {/* The pill looks compact; the button around it keeps the full 44px target. */}
            <span className={`flex h-8.5 items-center rounded-full border px-3 text-xs font-semibold transition-colors ${selected ? "border-[#1A1A1A] bg-[#1A1A1A] text-white" : "border-[#E8E3DB] bg-white text-[#5F574D]"}`}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

type Props = {
  browser: WardrobeBrowser;
  snap: SheetSnap;
  onSnapChange: (snap: SheetSnap) => void;
  selectedIds: ReadonlySet<string>;
  /** Fitting Room taps toggle a piece on and off; Studio taps always add one. */
  toggles?: boolean;
  disabled?: boolean;
  loading: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => Promise<void>;
  onPick: (item: Item) => void;
  onAddPiece?: () => void;
  onAddBulk?: () => void;
  onManage?: () => void;
};

/** One snap-scrolling row at peek and half, a browsable grid once the sheet is full. */
export default function WardrobeStrip({
  browser, snap, onSnapChange, selectedIds, toggles = false, disabled = false,
  loading, hasMore, loadingMore, onLoadMore, onPick, onAddPiece, onAddBulk, onManage,
}: Props) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef<HTMLButtonElement>(null);
  const { group, query, setQuery, visible } = browser;
  const grid = snap === "full";
  const roomy = grid || snap === "half";

  useEffect(() => { scrollerRef.current?.scrollTo({ left: 0, top: 0 }); }, [group, grid]);

  useEffect(() => {
    const root = scrollerRef.current;
    const target = loadMoreRef.current;
    if (!root || !target || !hasMore) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void onLoadMore();
    }, { root, rootMargin: "240px" });
    observer.observe(target);
    return () => observer.disconnect();
    // A new page or filter re-arms the observer; a failed page does not, so it cannot retry in a loop.
  }, [grid, hasMore, onLoadMore, visible]);

  const tile = grid
    ? "h-36"
    : roomy
      ? "h-full max-h-52 min-w-[104px] max-w-[136px] basis-[30%] shrink-0 snap-start"
      : "h-24 min-w-16 max-w-[88px] basis-[20.5%] shrink-0 snap-start";

  return (
    <div className="flex h-full flex-col">
      {roomy && (
        <div className="flex shrink-0 items-center gap-2 px-3 pb-1 pt-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search wardrobe</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#8A8480]" />
            {/* 16px text: iOS Safari zooms the page into anything smaller. */}
            <input
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              value={query}
              onMouseDown={(event) => {
                if (grid) return;
                // Focusing raises the sheet. iOS would still scroll to where the field was, off the screen.
                event.preventDefault();
                event.currentTarget.focus({ preventScroll: true });
              }}
              onFocus={() => onSnapChange("full")}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
              placeholder="Search pieces"
              className="h-11 w-full rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] pl-10 pr-11 text-base outline-none focus:border-[#A78F6D]"
            />
            {query && (
              <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="absolute right-0 top-0 grid h-11 w-11 place-items-center text-[#5F574D]"><X aria-hidden="true" className="h-4 w-4" /></button>
            )}
          </label>
          {onAddBulk && (
            <button type="button" aria-label="Add several pieces" onClick={onAddBulk} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[#E8E3DB] text-[#1A1A1A] active:bg-[#F7F5F0]"><Images aria-hidden="true" className="h-4.5 w-4.5" /></button>
          )}
          {onManage && (
            <button type="button" aria-label="Manage wardrobe" onClick={onManage} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[#E8E3DB] text-[#1A1A1A] active:bg-[#F7F5F0]"><SlidersHorizontal aria-hidden="true" className="h-4.5 w-4.5" /></button>
          )}
        </div>
      )}
      <div
        ref={scrollerRef}
        role="group"
        aria-label="Wardrobe pieces"
        className={grid
          ? "grid min-h-0 flex-1 auto-rows-min grid-cols-3 gap-2 overflow-y-auto overscroll-contain px-3 pb-4 pt-2"
          : "flex min-h-0 flex-1 snap-x items-start gap-2 overflow-x-auto overscroll-x-contain scroll-px-3 px-3 py-2 [scrollbar-width:none]"}
      >
        {onAddPiece && !query && (
          <button type="button" onClick={onAddPiece} className={`${tile} flex touch-manipulation flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-[#BCA98B] bg-[#F7F5F0] text-xs font-semibold text-[#5F4E36] active:scale-95`}>
            <Plus aria-hidden="true" className="h-5 w-5" />Add
          </button>
        )}
        {loading && Array.from({ length: 6 }, (_, index) => (
          <span key={index} aria-hidden="true" className={`${tile} animate-pulse rounded-2xl bg-[#F1ECE4] motion-reduce:animate-none`} />
        ))}
        {!loading && visible.map((item) => {
          const selected = selectedIds.has(item.id);
          return (
            <button
              key={`${item.source ?? "catalog"}-${item.id}`}
              type="button"
              disabled={disabled}
              aria-pressed={toggles ? selected : undefined}
              aria-label={toggles ? item.title : `Add ${item.title}${selected ? ", already on the canvas" : ""}`}
              onClick={() => onPick(item)}
              className={`${tile} relative flex touch-manipulation flex-col overflow-hidden rounded-2xl border-2 bg-[#FBFAF7] p-1.5 transition-transform active:scale-95 disabled:opacity-50 motion-reduce:transition-none ${selected ? "border-[#1A1A1A]" : "border-[#EFEAE2]"}`}
            >
              <img src={item.image} alt="" crossOrigin="anonymous" loading="lazy" decoding="async" draggable={false} className="min-h-0 w-full flex-1 object-contain" />
              {roomy && <span className="mt-1 block w-full truncate text-center text-[11px] font-semibold text-[#3F3932]">{item.title}</span>}
              {selected && <span aria-hidden="true" className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-[#1A1A1A] text-white"><Check className="h-3 w-3" /></span>}
            </button>
          );
        })}
        {!loading && !visible.length && (
          <p className={`${grid ? "col-span-3 py-10" : "h-24 flex-1"} grid place-items-center text-center text-xs text-[#6B645C]`}>{hasMore ? "Looking through your wardrobe…" : "No matching pieces."}</p>
        )}
        {hasMore && !loading && (
          <button ref={loadMoreRef} type="button" onClick={() => void onLoadMore()} disabled={loadingMore} className={`${tile} grid place-items-center rounded-2xl border border-dashed border-[#BCA98B] text-center text-[11px] font-semibold text-[#5F4E36] disabled:opacity-60`}>
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        )}
      </div>
    </div>
  );
}

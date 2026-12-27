"use client";
/* eslint-disable @next/next/no-img-element -- wardrobe thumbnails include runtime-signed private URLs */

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ChevronDown, ChevronUp, Lock, LockOpen } from "lucide-react";
import { reorderIndex, type Point } from "@/lib/studio/gestures";
import type { StudioNode } from "@/lib/studio/editor";

/** 56px row plus the 4px gap below it. */
const ROW_HEIGHT = 60;
const LONG_PRESS_MS = 400;
/** A finger that travels further than this before the hold completes is scrolling the list. */
const HOLD_SLOP = 8;
const EDGE = 40;

type Drag = { id: string; from: number; offset: number };

/** Front-most garment first. Hold a row to drag it, or use the arrows, which do the same with single taps. */
export default function StudioLayers({ layers, selectedId, reorderable, onSelect, onMove, onToggleLock }: {
  layers: StudioNode[];
  selectedId: string | null;
  reorderable: boolean;
  onSelect: (id: string) => void;
  /** `row` is the new position in this list, 0 being the front. */
  onMove: (id: string, row: number) => void;
  onToggleLock: (id: string) => void;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const holdRef = useRef<{ timer: number; pointerId: number; start: Point; scrollTop: number } | null>(null);
  const draggingRef = useRef(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const empty = !layers.length;
  const target = drag ? reorderIndex(drag.from, drag.offset, ROW_HEIGHT, layers.length) : -1;

  useEffect(() => () => window.clearTimeout(holdRef.current?.timer), []);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    // React listens to touchmove passively, and only a non-passive listener can keep the sheet from scrolling.
    // Attached up front: Safari ignores one added after the finger is already down.
    const stopScroll = (event: TouchEvent) => { if (draggingRef.current) event.preventDefault(); };
    list.addEventListener("touchmove", stopScroll, { passive: false });
    return () => list.removeEventListener("touchmove", stopScroll);
  }, [empty]);

  const scroller = () => listRef.current?.closest<HTMLElement>("[data-sheet-body]") ?? null;

  function begin(event: ReactPointerEvent<HTMLElement>, id: string, from: number) {
    if (!reorderable || layers.length < 2 || holdRef.current || !event.isPrimary || event.button !== 0) return;
    const row = event.currentTarget;
    const { pointerId } = event;
    holdRef.current = {
      pointerId,
      start: { x: event.clientX, y: event.clientY },
      scrollTop: scroller()?.scrollTop ?? 0,
      timer: window.setTimeout(() => {
        row.setPointerCapture(pointerId);
        navigator.vibrate?.(10);
        draggingRef.current = true;
        setDrag({ id, from, offset: 0 });
      }, LONG_PRESS_MS),
    };
  }

  function move(event: ReactPointerEvent<HTMLElement>) {
    const hold = holdRef.current;
    if (!hold || hold.pointerId !== event.pointerId) return;
    if (!drag) {
      if (Math.hypot(event.clientX - hold.start.x, event.clientY - hold.start.y) > HOLD_SLOP) cancel();
      return;
    }
    const view = scroller();
    if (view) {
      const { top, bottom } = view.getBoundingClientRect();
      if (event.clientY < top + EDGE) view.scrollTop -= 8;
      else if (event.clientY > bottom - EDGE) view.scrollTop += 8;
    }
    setDrag({ ...drag, offset: event.clientY - hold.start.y + (view?.scrollTop ?? 0) - hold.scrollTop });
  }

  function cancel() {
    window.clearTimeout(holdRef.current?.timer);
    holdRef.current = null;
    draggingRef.current = false;
    setDrag(null);
  }

  function drop(event: ReactPointerEvent<HTMLElement>) {
    if (holdRef.current?.pointerId !== event.pointerId) return;
    if (drag && target !== drag.from) onMove(drag.id, target);
    cancel();
  }

  if (empty) {
    return <p className="px-6 py-10 text-center text-sm leading-6 text-[#6B645C]">Pieces you add appear here, front one first.</p>;
  }

  return (
    <div className="px-3 pb-4 pt-1">
      {layers.length > 1 && <p className="px-1 pb-2 text-xs text-[#6B645C]">Hold and drag to reorder. The top row is in front.</p>}
      <ul ref={listRef} className="select-none [-webkit-touch-callout:none]" onContextMenu={(event) => event.preventDefault()}>
        {layers.map((node, index) => {
          const held = drag?.id === node.id;
          // Rows between the start and the target step aside by one place.
          const shift = !drag || held ? 0
            : index > drag.from && index <= target ? -ROW_HEIGHT
              : index < drag.from && index >= target ? ROW_HEIGHT : 0;
          const selected = node.id === selectedId;
          return (
            <li
              key={node.id}
              className={`relative mb-1 flex h-14 items-center rounded-2xl border ${held ? "z-10 border-[#A88D67] bg-white shadow-lg" : selected ? "border-[#A88D67] bg-[#F4EDE3]" : "border-[#EFEAE2] bg-white"} ${drag && !held ? "transition-transform motion-reduce:transition-none" : ""}`}
              style={{ transform: `translateY(${held ? drag.offset : shift}px)` }}
            >
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(node.id)}
                onPointerDown={(event) => begin(event, node.id, index)}
                onPointerMove={move}
                onPointerUp={drop}
                onPointerCancel={cancel}
                className="flex h-full min-w-0 flex-1 items-center gap-3 pl-2 text-left"
              >
                <img src={node.item.image} alt="" crossOrigin="anonymous" draggable={false} className="h-11 w-11 shrink-0 rounded-xl bg-[#F7F5F0] object-contain p-0.5" />
                <span className="truncate text-xs font-semibold text-[#28241F]">{node.item.title}</span>
              </button>
              <button type="button" aria-label={`Bring ${node.item.title} forward`} disabled={index === 0} onClick={() => onMove(node.id, index - 1)} className="grid h-11 w-11 shrink-0 place-items-center text-[#3F3932] disabled:opacity-25"><ChevronUp aria-hidden="true" className="h-5 w-5" /></button>
              <button type="button" aria-label={`Send ${node.item.title} backward`} disabled={index === layers.length - 1} onClick={() => onMove(node.id, index + 1)} className="grid h-11 w-11 shrink-0 place-items-center text-[#3F3932] disabled:opacity-25"><ChevronDown aria-hidden="true" className="h-5 w-5" /></button>
              <button type="button" aria-label={`Lock ${node.item.title}`} aria-pressed={node.locked} onClick={() => onToggleLock(node.id)} className={`grid h-11 w-11 shrink-0 place-items-center ${node.locked ? "text-[#1F6B55]" : "text-[#8A8480]"}`}>{node.locked ? <Lock aria-hidden="true" className="h-4.5 w-4.5" /> : <LockOpen aria-hidden="true" className="h-4.5 w-4.5" />}</button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

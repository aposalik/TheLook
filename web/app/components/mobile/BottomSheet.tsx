"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { settleSnap, sheetHeights, type SheetSnap } from "@/lib/sheet";

/** 56px header + one 96px strip row with its padding. */
export const SHEET_PEEK = 168;
export const SHEET_MOTION_MS = 300;

const DRAG_SLOP = 8;
/** A finger resting this long before release is placing the sheet, not flicking it. */
const REST_MS = 80;

type Drag = {
  pointerId: number;
  startX: number;
  startY: number;
  startHeight: number;
  height: number;
  lastY: number;
  lastTime: number;
  velocity: number;
  active: boolean;
};

type Props = {
  id: string;
  label: string;
  snap: SheetSnap;
  onSnapChange: (snap: SheetSnap) => void;
  /** Height of the area the sheet may cover when fully open. */
  container: number;
  header: ReactNode;
  children: ReactNode;
};

/**
 * Non-modal sheet with peek / half / full stops. Dragging writes the transform directly, so a
 * swipe does not re-render the sheet's content; React only hears about the stop it settles on.
 */
export default function BottomSheet({ id, label, snap, onSnapChange, container, header, children }: Props) {
  const sheetRef = useRef<HTMLElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const suppressClickRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const heights = sheetHeights(container, SHEET_PEEK);

  // Content grows at once but shrinks only after the slide, so no blank panel shows on the way down.
  const [contentSnap, setContentSnap] = useState<SheetSnap>(snap);
  if (heights[snap] > heights[contentSnap]) setContentSnap(snap);
  useEffect(() => {
    if (snap === "closed") return;
    const timer = setTimeout(() => setContentSnap(snap), SHEET_MOTION_MS);
    return () => clearTimeout(timer);
  }, [snap]);

  const expanded = snap === "full";
  const scrolls = contentSnap === "half" || contentSnap === "full";
  const offset = (height: number) => `translateY(${heights.full - height}px)`;

  function startDrag(event: PointerEvent<HTMLElement>) {
    suppressClickRef.current = false;
    dragRef.current = null;
    if (!event.isPrimary || event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest("input, select, textarea, [data-sheet-ignore]")) return;
    // Once the body scrolls, only the header moves the sheet.
    if (snap !== "peek" && !target.closest("[data-sheet-header]")) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startHeight: heights[snap],
      height: heights[snap],
      lastY: event.clientY,
      lastTime: event.timeStamp,
      velocity: 0,
      active: false,
    };
  }

  function moveDrag(event: PointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    const sheet = sheetRef.current;
    if (!drag || !sheet || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.active) {
      if (Math.abs(dx) > DRAG_SLOP && Math.abs(dx) > Math.abs(dy)) {
        dragRef.current = null;
        return;
      }
      if (Math.abs(dy) < DRAG_SLOP) return;
      drag.active = true;
      suppressClickRef.current = true;
      sheet.setPointerCapture(event.pointerId);
      sheet.style.transition = "none";
      setDragging(true);
    }
    const elapsed = event.timeStamp - drag.lastTime;
    if (elapsed > 0) {
      const instant = (drag.lastY - event.clientY) / elapsed;
      drag.velocity = drag.velocity * 0.4 + instant * 0.6;
      drag.lastY = event.clientY;
      drag.lastTime = event.timeStamp;
    }
    drag.height = Math.min(heights.full, Math.max(0, drag.startHeight - dy));
    sheet.style.transform = offset(drag.height);
  }

  function endDrag(event: PointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    const sheet = sheetRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.active || !sheet) return;
    const rested = event.timeStamp - drag.lastTime > REST_MS;
    const next = event.type === "pointercancel"
      ? snap
      : settleSnap({ height: drag.height, velocity: rested ? 0 : drag.velocity, heights });
    sheet.style.transition = "";
    // React skips the write when it lands on the stop it started from.
    sheet.style.transform = offset(heights[next]);
    setDragging(false);
    if (next !== snap) onSnapChange(next);
  }

  return (
    <section
      ref={sheetRef}
      id={id}
      aria-label={label}
      inert={snap === "closed"}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClickCapture={(event) => {
        // `detail` is 0 for keyboard and assistive-technology clicks, which never follow a drag.
        if (!suppressClickRef.current || event.detail === 0) return;
        event.preventDefault();
        event.stopPropagation();
      }}
      className="absolute inset-x-0 bottom-0 z-20 rounded-t-3xl border-t border-[#E8E3DB] bg-white shadow-[0_-10px_30px_rgba(26,26,26,0.12)] transition-transform duration-300 ease-out will-change-transform motion-reduce:transition-none"
      style={{ height: heights.full, transform: offset(heights[snap]) }}
    >
      <div className="flex flex-col" style={{ height: dragging ? heights.full : heights[contentSnap] }}>
        <div data-sheet-header className="shrink-0 touch-pan-x select-none [&_*]:touch-pan-x">
          <div className="grid h-3 place-items-center" aria-hidden="true"><span className="h-1 w-9 rounded-full bg-[#CFC5B7]" /></div>
          <div className="flex h-11 items-center gap-1 pr-1">
            <div className="min-w-0 flex-1">{header}</div>
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={id}
              aria-label={expanded ? `Collapse ${label}` : `Expand ${label}`}
              onClick={() => onSnapChange(expanded ? "peek" : snap === "peek" ? "half" : "full")}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#5F574D] active:bg-[#F7F5F0]"
            >
              {expanded ? <ChevronDown aria-hidden="true" className="h-5 w-5" /> : <ChevronUp aria-hidden="true" className="h-5 w-5" />}
            </button>
            <button
              type="button"
              aria-label={`Close ${label}`}
              onClick={() => onSnapChange("closed")}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#5F574D] active:bg-[#F7F5F0]"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div data-sheet-body className={`min-h-0 flex-1 ${scrolls ? "overflow-y-auto overscroll-contain" : "touch-pan-x overflow-hidden [&_*]:touch-pan-x"}`}>
          {children}
        </div>
      </div>
    </section>
  );
}

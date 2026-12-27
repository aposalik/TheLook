"use client";
/* eslint-disable @next/next/no-img-element -- photos, renders and thumbnails are runtime-signed private URLs */

import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import { Camera, Share2, Shirt, UserRound } from "lucide-react";
import type { Item } from "@/lib/recommend";
import { swipeDirection } from "@/lib/studio/gestures";
import type { Render } from "./FittingRoom";

const LONG_WAIT_SECONDS = 15;

function subscribeToZoom(onChange: () => void) {
  const viewport = window.visualViewport;
  viewport?.addEventListener("resize", onChange);
  return () => viewport?.removeEventListener("resize", onChange);
}

/** True while the page itself is pinch-zoomed; a sideways drag then has to pan, not change clothes. */
function usePageZoomed(): boolean {
  return useSyncExternalStore(subscribeToZoom, () => (window.visualViewport?.scale ?? 1) > 1.01, () => false);
}

/** Has its own clock, so counting seconds does not re-render the whole room. */
function TryOnWait({ pieces }: { pieces: number }) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);

  const long = seconds >= LONG_WAIT_SECONDS;
  return (
    <>
      <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-[#C4A882] border-t-transparent motion-reduce:animate-none" />
      <span className="min-w-0 truncate">
        <span className="font-semibold text-[#1A1A1A]">{long ? "Still working" : `Fitting ${pieces} piece${pieces === 1 ? "" : "s"}`}</span>
        {long ? " · complex outfits take longer" : " · keep browsing meanwhile"}
      </span>
      {/* Ticks every second, so screen readers get the two announcements in the stage instead. */}
      <span aria-hidden="true" className="ml-auto shrink-0 tabular-nums">{seconds}s</span>
    </>
  );
}

function ResultImage({ render, onExpired }: { render: Render; onExpired: () => void }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <img
      src={render.image}
      alt={`Try-on result: ${render.items.map((item) => item.title).join(", ")}`}
      draggable={false}
      onLoad={() => setLoaded(true)}
      onError={onExpired}
      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 motion-reduce:transition-none ${loaded ? "opacity-100" : "opacity-0"}`}
    />
  );
}

export default function FittingStageMobile({
  photo,
  photoLoading,
  isCutout,
  render,
  equipped,
  target,
  raised,
  isTryOnLoading,
  tryOnError,
  onSelect,
  onSwipe,
  onOpenLook,
  onRenderExpired,
  onOpenAvatars,
  onUploadPhoto,
  onShareLook,
}: {
  photo: string | null;
  photoLoading: boolean;
  isCutout: boolean;
  render: Render | null;
  equipped: Item[];
  /** The worn piece a swipe replaces. */
  target: Item | null;
  /** The sheet is at half or full: give the photo the caption's room too. */
  raised: boolean;
  isTryOnLoading: boolean;
  tryOnError: string | null;
  onSelect: (item: Item) => void;
  onSwipe: (direction: -1 | 1) => void;
  onOpenLook: () => void;
  onRenderExpired: () => void;
  onOpenAvatars: () => void;
  onUploadPhoto: () => void;
  onShareLook?: () => void;
}) {
  const swipeRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const [longWait, setLongWait] = useState(false);
  const zoomed = usePageZoomed();

  useEffect(() => {
    if (!isTryOnLoading) return;
    const timer = setTimeout(() => setLongWait(true), LONG_WAIT_SECONDS * 1000);
    return () => {
      clearTimeout(timer);
      setLongWait(false);
    };
  }, [isTryOnLoading]);

  function startSwipe(event: PointerEvent) {
    // A second finger is the browser's pinch zoom, never a swipe.
    swipeRef.current = event.isPrimary && event.pointerType !== "mouse" && !zoomed
      ? { id: event.pointerId, x: event.clientX, y: event.clientY }
      : null;
  }

  function endSwipe(event: PointerEvent) {
    const start = swipeRef.current;
    swipeRef.current = null;
    if (!start || start.id !== event.pointerId) return;
    const direction = swipeDirection(event.clientX - start.x, event.clientY - start.y);
    if (direction) onSwipe(direction);
  }

  const photoClass = isCutout ? "object-contain p-2" : "object-cover";

  return (
    <div className="flex h-full flex-col">
      <div className={`flex shrink-0 items-center gap-2 overflow-hidden px-4 text-xs text-[#6B645C] transition-[height] duration-300 motion-reduce:transition-none ${raised ? "h-0" : "h-9"}`}>
        {isTryOnLoading ? (
          <TryOnWait pieces={equipped.length} />
        ) : tryOnError ? (
          <p role="alert" className="line-clamp-2 leading-4 text-[#9B4B40]">{tryOnError}</p>
        ) : !photo ? (
          <p className="truncate">{photoLoading ? "Loading your photo…" : "Add a full-length photo to try pieces on"}</p>
        ) : target ? (
          <>
            <span className="min-w-0 truncate font-semibold text-[#1A1A1A]">{target.title}</span>
            <span className="shrink-0">{render ? "swipe to change · tap for pieces" : "swipe the photo to change"}</span>
          </>
        ) : (
          <p className="truncate">Tap a piece below to start an outfit</p>
        )}
      </div>
      <p role="status" className="sr-only">
        {isTryOnLoading ? (longWait ? "Still working on your look." : "Putting your look on the photo.") : ""}
      </p>

      <div className="grid min-h-0 flex-1 pt-1 grid-cols-[3.5rem_minmax(0,1fr)_3.5rem]">
        <ul aria-label="Pieces you are wearing" className="flex flex-col items-center gap-2 overflow-y-auto overscroll-contain pb-1">
          {equipped.map((item) => {
            const active = item.id === target?.id;
            return (
              <li key={item.id} className="shrink-0">
                <button
                  type="button"
                  aria-pressed={active}
                  aria-label={`${item.title}: change this piece`}
                  onClick={() => onSelect(item)}
                  className={`grid h-11 w-11 touch-manipulation place-items-center overflow-hidden rounded-xl border bg-white p-1 ${active ? "border-[#1A1A1A] ring-1 ring-[#1A1A1A]" : "border-[#E8E3DB]"}`}
                >
                  {item.image
                    ? <img src={item.image} alt="" draggable={false} className="h-full w-full object-contain" />
                    : <Shirt aria-hidden="true" className="h-5 w-5 text-[#A88D67]" />}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="grid min-h-0 place-items-center [container-type:size]">
          <div
            onPointerDown={startSwipe}
            onPointerUp={endSwipe}
            onPointerCancel={() => { swipeRef.current = null; }}
            style={{ width: "min(100cqw, calc(100cqh * 9 / 16))", touchAction: zoomed ? "auto" : "pan-y pinch-zoom" }}
            className="relative aspect-[9/16] select-none overflow-hidden rounded-2xl border border-[#E8E3DB] bg-white [-webkit-touch-callout:none]"
          >
            {photo ? (
              <>
                <img src={photo} alt="Your photo" draggable={false} className={`absolute inset-0 h-full w-full ${photoClass}`} />
                {render && (
                  <button type="button" onClick={onOpenLook} aria-label="See the pieces in this look" className="absolute inset-0 h-full w-full">
                    <ResultImage key={render.image} render={render} onExpired={onRenderExpired} />
                    {render.mock && <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white">Mock</span>}
                  </button>
                )}
                {isTryOnLoading && <span aria-hidden="true" className="tryon-sweep" />}
              </>
            ) : photoLoading ? (
              <span aria-hidden="true" className="absolute inset-0 animate-pulse bg-[#EDE5D8] motion-reduce:animate-none" />
            ) : (
              <button type="button" onClick={onUploadPhoto} className="absolute inset-0 flex h-full w-full flex-col items-center justify-center gap-2 px-3 text-center text-xs font-semibold text-[#3F3932] active:bg-[#F7F5F0]">
                <Camera aria-hidden="true" className="h-7 w-7 text-[#A88D67]" />
                Add your photo
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center gap-2 pb-1">
          <button
            type="button"
            onClick={onOpenAvatars}
            disabled={isTryOnLoading}
            aria-label="Your photos"
            className="grid h-11 w-11 touch-manipulation place-items-center overflow-hidden rounded-full border border-[#E8E3DB] bg-white active:bg-[#F7F5F0] disabled:opacity-40"
          >
            {photo ? <img src={photo} alt="" draggable={false} className="h-full w-full object-cover object-top" /> : <UserRound aria-hidden="true" className="h-5 w-5" />}
          </button>
          {render && onShareLook && (
            <button
              type="button"
              onClick={onShareLook}
              aria-label="Share look"
              className="grid h-11 w-11 touch-manipulation place-items-center rounded-full border border-[#E8E3DB] bg-white active:bg-[#F7F5F0]"
            >
              <Share2 aria-hidden="true" className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

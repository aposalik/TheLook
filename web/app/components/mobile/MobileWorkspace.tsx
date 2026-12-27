"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { useBackDismiss } from "@/app/hooks/useBackDismiss";
import { sheetHeights, type SheetSnap } from "@/lib/sheet";
import BottomSheet, { SHEET_PEEK } from "./BottomSheet";
import MobileTabBar, { type PrimaryAction } from "./MobileTabBar";

/** Sliver of stage left above a full sheet, so it still reads as a layer over the canvas. */
const FULL_GAP = 8;
/** Below this (a small phone on its side) even a peeking sheet leaves no room for the canvas. */
const SHORT_AREA = 320;

export type MobileView = {
  id: string;
  label: string;
  /** Views with an icon get a tab; the others open from a button elsewhere. */
  icon?: LucideIcon;
  header?: ReactNode;
  content: ReactNode;
};

export type MobileSheet = {
  view: string;
  snap: SheetSnap;
  show: (view: string, snap?: SheetSnap) => void;
  setSnap: (snap: SheetSnap) => void;
};

/** Which view the sheet shows and how far it is open. Everything but the wardrobe opens at half. */
export function useMobileSheet(): MobileSheet {
  const [state, setState] = useState<{ view: string; snap: SheetSnap }>({ view: "wardrobe", snap: "peek" });
  const show = useCallback((view: string, snap?: SheetSnap) => {
    setState({ view, snap: snap ?? (view === "wardrobe" ? "peek" : "half") });
  }, []);
  const setSnap = useCallback((snap: SheetSnap) => setState((current) => ({ ...current, snap })), []);
  return { ...state, show, setSnap };
}

/** Phone layout shared by both rooms: stage on top, one sheet over it, tabs in the thumb zone. */
export default function MobileWorkspace({ label, sheet, views, stage, toolbar, primary }: {
  label: string;
  sheet: MobileSheet;
  views: MobileView[];
  stage: ReactNode;
  toolbar: ReactNode;
  primary: PrimaryAction;
}) {
  // Generated, because "Edit in Studio" puts a second Studio on a page that already has one.
  const id = useId();
  const areaRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const { view: viewId, snap, show, setSnap } = sheet;
  const view = views.find((entry) => entry.id === viewId) ?? views[0]!;
  const sheetId = `${id}-sheet`;
  const container = Math.max(0, height - FULL_GAP);
  const raised = snap === "half" || snap === "full";
  // The stage stops shrinking at half: a full sheet covers it instead of squeezing it to nothing.
  const covered = sheetHeights(container, SHEET_PEEK)[snap === "full" ? "half" : snap];

  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    let measured = false;
    const observer = new ResizeObserver(([entry]) => {
      // The inactive room is display:none and reports 0; keep its last size.
      const next = Math.round(entry!.contentRect.height);
      if (next <= 0) return;
      // Only on arrival: later the area also shrinks when the keyboard opens for a field in the sheet.
      if (!measured && next < SHORT_AREA) setSnap("closed");
      measured = true;
      setHeight(next);
    });
    observer.observe(area);
    return () => observer.disconnect();
  }, [setSnap]);

  useBackDismiss(raised, () => setSnap("peek"));

  useEffect(() => {
    if (!raised) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const area = areaRef.current;
      if (event.key !== "Escape" || !area?.getClientRects().length) return;
      const covering = [...document.querySelectorAll('dialog[open], [role="dialog"]:not([inert])')].some((dialog) => !dialog.contains(area));
      if (covering) return;
      // Capture phase: collapse the sheet before the surrounding "Edit in Studio" dialog closes itself.
      event.preventDefault();
      event.stopPropagation();
      setSnap("peek");
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [raised, setSnap]);

  function changeSnap(next: SheetSnap) {
    setSnap(next);
    // A closed sheet is inert, so hand focus to the tab that reopens it.
    if (next === "closed") document.getElementById(`${id}-tab-${view.id}`)?.focus({ preventScroll: true });
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={areaRef} className="relative isolate min-h-0 flex-1 overflow-hidden">
        <div
          inert={snap === "full"}
          className="absolute inset-x-0 top-0 flex flex-col transition-[bottom] duration-300 ease-out motion-reduce:transition-none"
          style={{ bottom: covered }}
        >
          <div className="relative min-h-0 flex-1">{stage}</div>
          <div className="flex h-14 shrink-0 items-center justify-center px-2">{toolbar}</div>
        </div>
        {height > 0 && (
          <BottomSheet
            id={sheetId}
            label={view.label}
            snap={snap}
            onSnapChange={changeSnap}
            container={container}
            header={view.header ?? <h2 className="truncate pl-4 text-sm font-semibold text-[#1A1A1A]">{view.label}</h2>}
          >
            {view.content}
          </BottomSheet>
        )}
      </div>
      <MobileTabBar
        id={id}
        label={label}
        sheetId={sheetId}
        tabs={views.flatMap(({ id: tabId, label: tabLabel, icon }) => icon ? [{ id: tabId, label: tabLabel, icon }] : [])}
        activeTab={snap === "closed" ? null : view.id}
        onSelect={(tabId) => {
          if (tabId === view.id && snap !== "closed") setSnap("closed");
          else show(tabId);
        }}
        primary={primary}
      />
    </div>
  );
}

"use client";
/* eslint-disable @next/next/no-img-element -- wardrobe thumbnails include runtime-signed private URLs */

import { useRef, useState, type ComponentProps, type Dispatch, type ReactNode, type SetStateAction } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Columns2,
  Copy,
  Download,
  Ellipsis,
  Eraser,
  FilePlus2,
  Layers,
  LayoutTemplate,
  Lock,
  LockOpen,
  Maximize,
  Redo2,
  Replace,
  Save,
  ScanSearch,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { useStudioPersistence } from "@/app/hooks/useStudioPersistence";
import type { useWardrobeFeed } from "@/app/hooks/useWardrobeFeed";
import type { Item } from "@/lib/recommend";
import type { OutfitStudioDocument } from "@/lib/studio/document";
import {
  clearCanvas,
  deleteSelected,
  moveNodeToIndex,
  redo,
  toggleNodeLock,
  undo,
  type NodeTransform,
  type StudioEditorState,
  type StudioNode,
} from "@/lib/studio/editor";
import { DEFAULT_CANVAS_VIEW, MAX_CANVAS_SCALE, dragGarment, scaleGarment, stepZoom } from "@/lib/studio/gestures";
import { adjacentGarment, primaryCategoryLabel } from "@/lib/wardrobe-groups";
import ActionPill, { PillButton, PillDivider } from "../mobile/ActionPill";
import ActionTile from "../mobile/ActionTile";
import MobileWorkspace, { useMobileSheet } from "../mobile/MobileWorkspace";
import WardrobeStrip, { CategoryChips, useWardrobeBrowser } from "../mobile/WardrobeStrip";
import StudioArtboard from "./StudioArtboard";
import { StudioPlanningPanel } from "./StudioExpansionPanels";
import StudioLayers from "./StudioLayers";
import type { GarmentDraft } from "./useCanvasTouch";

/** One tap moves a garment by this fraction of the canvas. */
const NUDGE = 0.04;
const NUDGES = [
  { label: "left", icon: ArrowLeft, dx: -NUDGE, dy: 0 },
  { label: "up", icon: ArrowUp, dx: 0, dy: -NUDGE },
  { label: "down", icon: ArrowDown, dx: 0, dy: NUDGE },
  { label: "right", icon: ArrowRight, dx: NUDGE, dy: 0 },
];

type Props = {
  editor: StudioEditorState;
  setEditor: Dispatch<SetStateAction<StudioEditorState>>;
  selected: StudioNode | null;
  /** Front-most first. */
  layers: StudioNode[];
  persistence: ReturnType<typeof useStudioPersistence>;
  canvasStyle: Pick<OutfitStudioDocument, "aspectRatio" | "background">;
  wardrobe: Item[];
  feed: ReturnType<typeof useWardrobeFeed>;
  splitInspection: ComponentProps<typeof StudioArtboard>["splitInspection"];
  results: ReactNode;
  verified: boolean;
  savingLook: boolean;
  exporting: boolean;
  critiquing: boolean;
  onSelect: (id: string | null) => void;
  onTransform: (id: string, transform: Partial<NodeTransform>) => void;
  onAdd: (item: Item, position?: { x: number; y: number }) => void;
  onSwap: (item: Item) => void;
  onFindReplacement: () => void;
  onToggleSplit: () => void;
  onAnalyze: () => void;
  onCritique: () => Promise<void>;
  onSaveLook: () => void;
  onSaveDraft: () => void;
  onExport: () => void;
  onOpenTemplates: () => void;
  onDelete: () => void;
  onReload: () => void;
  onNotice: (message: string) => void;
};

/** Shows the change live but commits it once, on release, so one adjustment is one Undo step. */
function AdjustSlider({ label, valueText, min, max, value, disabled, onPreview, onCommit }: {
  label: string;
  valueText: string;
  min: number;
  max: number;
  value: number;
  disabled: boolean;
  onPreview: (value: number) => void;
  onCommit: () => void;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-xs font-semibold text-[#3F3932]"><span>{label}</span><span className="tabular-nums text-[#6B645C]">{valueText}</span></span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        aria-valuetext={valueText}
        // React's onChange is the input event; the native change event is the one that fires on release.
        ref={(input) => {
          input?.addEventListener("change", onCommit);
          return () => input?.removeEventListener("change", onCommit);
        }}
        onChange={(event) => onPreview(Number(event.target.value))}
        className="h-11 w-full accent-[#1F6B55] disabled:opacity-40"
      />
    </label>
  );
}

export default function StudioMobile({
  editor, setEditor, selected, layers, persistence, canvasStyle, wardrobe, feed, splitInspection, results,
  verified, savingLook, exporting, critiquing, onSelect, onTransform, onAdd, onSwap, onFindReplacement,
  onToggleSplit, onAnalyze, onCritique, onSaveLook, onSaveDraft, onExport, onOpenTemplates, onDelete, onReload, onNotice,
}: Props) {
  const sheet = useMobileSheet();
  const browser = useWardrobeBrowser(wardrobe);
  const [view, setView] = useState(DEFAULT_CANVAS_VIEW);
  const [preview, setPreview] = useState<GarmentDraft | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const { nodes } = editor.present;
  const { document } = persistence;
  const raised = sheet.snap === "half" || sheet.snap === "full";
  const zoomed = view.scale > 1;

  function swap(direction: -1 | 1) {
    if (!selected) return;
    const others = nodes.flatMap((node) => node.id === selected.id ? [] : [node.item.id]);
    const next = adjacentGarment(wardrobe, selected.item, direction, others);
    if (next) onSwap(next);
    else onNotice(`No other ${primaryCategoryLabel(selected.item).toLowerCase()} to switch to.`);
  }

  function moveLayer(id: string, row: number) {
    setEditor((current) => moveNodeToIndex(current, id, current.present.nodes.length - 1 - row));
  }

  function nudge(dx: number, dy: number) {
    if (!selected) return;
    const { x, y } = dragGarment(selected, dx, dy);
    onTransform(selected.id, { x, y });
  }

  function commitPreview() {
    if (!preview) return;
    onTransform(preview.id, preview.transform);
    setPreview(null);
  }

  /** Leave the menu first, or the sheet would still cover the canvas the action changed. */
  function fromMenu(action: () => void) {
    return () => { sheet.show("wardrobe"); action(); };
  }

  /** The results land below the fold of a half-open sheet, so bring them up once they have rendered. */
  function revealResults(card: "first" | "last") {
    requestAnimationFrame(() => {
      const result = card === "first" ? resultsRef.current?.firstElementChild : resultsRef.current?.lastElementChild;
      const body = result?.closest("[data-sheet-body]");
      if (!result || !body) return;
      body.scrollBy({ top: result.getBoundingClientRect().top - body.getBoundingClientRect().top, behavior: "smooth" });
    });
  }

  const adjusted = selected && (preview?.id === selected.id ? preview.transform : selected);
  const conflict = persistence.syncState === "conflict";

  const stage = (
    <div className="flex h-full flex-col">
      <div className={`flex shrink-0 items-center gap-2 overflow-hidden px-4 transition-[height] duration-300 motion-reduce:transition-none ${raised ? "h-0" : "h-9"}`}>
        <p className="min-w-0 flex-1 truncate text-xs font-semibold">{document?.title || "Untitled outfit"}</p>
        <p className="shrink-0 truncate text-[11px] text-[#6B645C]">{persistence.message}</p>
      </div>
      {conflict && (
        <div role="alert" className="mx-2 mb-2 flex shrink-0 items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 pl-3 text-xs font-semibold text-amber-900">
          <span className="min-w-0 flex-1">Newer cloud version</span>
          <button type="button" onClick={onReload} className="h-11 px-3 underline underline-offset-2">Reload</button>
          <button type="button" onClick={persistence.saveAsCopy} className="h-11 px-3 underline underline-offset-2">Save copy</button>
        </div>
      )}
      <div className="min-h-0 flex-1 pt-1">
        <StudioArtboard
          nodes={nodes}
          aspectRatio={canvasStyle.aspectRatio}
          background={canvasStyle.background}
          selectedNodeId={editor.present.selectedNodeId}
          onSelect={onSelect}
          onTransform={onTransform}
          onDropItem={(itemId, position) => {
            const item = wardrobe.find((candidate) => candidate.id === itemId);
            if (item) onAdd(item, position);
          }}
          splitInspection={splitInspection}
          touch={{ view, onViewChange: setView, onSwipe: swap, preview }}
        />
      </div>
    </div>
  );

  const toolbar = (
    <ActionPill label="Canvas actions">
      <PillButton label="Undo" icon={Undo2} disabled={!editor.past.length} onClick={() => setEditor(undo)} />
      <PillButton label="Redo" icon={Redo2} disabled={!editor.future.length} onClick={() => setEditor(redo)} />
      <PillDivider />
      {selected ? (
        <>
          <PillButton label={`Replace ${selected.item.title}`} icon={Replace} onClick={onFindReplacement} />
          <PillButton label={`Lock ${selected.item.title}`} icon={selected.locked ? Lock : LockOpen} pressed={selected.locked} onClick={() => setEditor((current) => toggleNodeLock(current, selected.id))} />
          <PillButton label={`Delete ${selected.item.title}`} icon={Trash2} danger onClick={() => setEditor(deleteSelected)} />
        </>
      ) : (
        <>
          <PillButton label="Zoom out" icon={ZoomOut} disabled={!zoomed} onClick={() => setView((current) => stepZoom(current, -1))} />
          <PillButton label="Reset zoom" icon={Maximize} disabled={!zoomed} onClick={() => setView(DEFAULT_CANVAS_VIEW)} />
          <PillButton label="Zoom in" icon={ZoomIn} disabled={view.scale >= MAX_CANVAS_SCALE} onClick={() => setView((current) => stepZoom(current, 1))} />
        </>
      )}
      <PillDivider />
      <PillButton
        label="Outfit menu"
        icon={Ellipsis}
        expanded={sheet.view === "outfit" && sheet.snap !== "closed"}
        onClick={() => sheet.view === "outfit" && raised ? sheet.show("wardrobe") : sheet.show("outfit")}
      />
    </ActionPill>
  );

  const styleView = (
    <div className="space-y-4 px-4 pb-6 pt-1">
      {selected && adjusted ? (
        <>
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Previous piece" onClick={() => swap(-1)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#E8E3DB] active:bg-[#F7F5F0]"><ArrowLeft aria-hidden="true" className="h-4.5 w-4.5" /></button>
            <div className="flex min-w-0 flex-1 items-center justify-center gap-2 px-1">
              <img src={selected.item.image} alt="" crossOrigin="anonymous" className="h-12 w-12 shrink-0 rounded-xl bg-[#F7F5F0] object-contain p-1" />
              <div className="min-w-0"><p className="truncate text-xs font-bold">{selected.item.title}</p><p className="mt-0.5 text-[11px] text-[#6B645C]">{primaryCategoryLabel(selected.item)}</p></div>
            </div>
            <button type="button" aria-label="Next piece" onClick={() => swap(1)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#E8E3DB] active:bg-[#F7F5F0]"><ArrowRight aria-hidden="true" className="h-4.5 w-4.5" /></button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <ActionTile label="Find a replacement" icon={Replace} onClick={onFindReplacement} />
            <ActionTile label="See underneath" icon={Columns2} pressed={splitInspection?.active ?? false} onClick={onToggleSplit} />
          </div>
          <div>
            {splitInspection?.active && (
              <AdjustSlider
                label="Divider"
                valueText={`${Math.round(splitInspection.position)}%`}
                min={10}
                max={90}
                value={Math.round(splitInspection.position)}
                disabled={false}
                onPreview={splitInspection.onPositionChange}
                onCommit={() => {}}
              />
            )}
            <AdjustSlider
              label="Size"
              valueText={`${Math.round(Math.max(adjusted.width, adjusted.height) * 100)}%`}
              min={5}
              max={150}
              value={Math.round(Math.max(adjusted.width, adjusted.height) * 100)}
              disabled={selected.locked}
              onPreview={(value) => setPreview({ id: selected.id, transform: scaleGarment(adjusted, value / 100) })}
              onCommit={commitPreview}
            />
            <AdjustSlider
              label="Rotation"
              valueText={`${Math.round(adjusted.rotation)}°`}
              min={-180}
              max={180}
              value={Math.round(adjusted.rotation)}
              disabled={selected.locked}
              onPreview={(rotation) => setPreview({ id: selected.id, transform: { x: adjusted.x, y: adjusted.y, width: adjusted.width, height: adjusted.height, rotation } })}
              onCommit={commitPreview}
            />
            <div role="group" aria-label="Position" className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#3F3932]">Position</span>
              <div className="flex gap-2">
                {NUDGES.map(({ label, icon: Icon, dx, dy }) => (
                  <button key={label} type="button" aria-label={`Move ${label}`} disabled={selected.locked} onClick={() => nudge(dx, dy)} className="grid h-11 w-11 touch-manipulation place-items-center rounded-xl border border-[#E8E3DB] active:bg-[#F7F5F0] disabled:opacity-40"><Icon aria-hidden="true" className="h-4.5 w-4.5" /></button>
                ))}
              </div>
            </div>
            {selected.locked && <p className="mt-2 text-xs text-[#6B645C]">Unlock this piece to move, resize or turn it.</p>}
          </div>
        </>
      ) : (
        <p className="rounded-2xl bg-[#F7F5F0] px-4 py-3 text-xs leading-5 text-[#5F574D]">{nodes.length ? "Tap a piece on the canvas to resize, turn or swap it." : "Add a piece from your wardrobe to start styling."}</p>
      )}
      <div className="grid grid-cols-2 gap-2 border-t border-[#EFEAE2] pt-4">
        <ActionTile label="Analyze outfit" icon={ScanSearch} disabled={!nodes.length} onClick={() => { onAnalyze(); revealResults("first"); }} />
        <ActionTile label={critiquing ? "Reviewing…" : "Visual critique"} icon={Sparkles} disabled={!persistence.lookId || critiquing} onClick={() => void onCritique().then(() => revealResults("last"))} />
        {!persistence.lookId && <p className="col-span-2 text-[11px] text-[#6B645C]">Save this look to unlock the visual critique.</p>}
      </div>
      <div ref={resultsRef} className="[&>section]:mx-0 [&>section]:w-full">{results}</div>
    </div>
  );

  const outfitView = (
    <div className="space-y-4 px-4 pb-6 pt-1">
      <div className="space-y-3">
        <label className="block text-xs font-semibold text-[#3F3932]">Open
          <select value={document?.id ?? ""} disabled={!persistence.ready} onChange={(event) => persistence.openDocument(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] px-3 text-base font-normal outline-none focus:border-[#A78F6D]">
            {persistence.documents.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
          </select>
        </label>
        <label className="block text-xs font-semibold text-[#3F3932]">Title
          <input value={document?.title ?? ""} maxLength={120} disabled={!persistence.ready} onChange={(event) => persistence.renameDocument(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#E8E3DB] bg-white px-3 text-base font-normal outline-none focus:border-[#A78F6D]" />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <ActionTile label="New" icon={FilePlus2} disabled={!persistence.ready} onClick={fromMenu(persistence.newDocument)} />
        <ActionTile label="Duplicate" icon={Copy} disabled={!document} onClick={fromMenu(persistence.duplicateCurrent)} />
        <ActionTile label="Templates" icon={LayoutTemplate} disabled={!document} onClick={fromMenu(onOpenTemplates)} />
        <ActionTile label={verified ? "Save draft" : "Save locally"} icon={Save} disabled={!document || persistence.syncState === "saving"} onClick={onSaveDraft} />
        <ActionTile label={exporting ? "Exporting…" : "Export image"} icon={Download} disabled={!nodes.length || exporting} onClick={onExport} />
        <ActionTile label="Clear canvas" icon={Eraser} disabled={!nodes.length} onClick={fromMenu(() => setEditor(clearCanvas))} />
      </div>
      {document && <StudioPlanningPanel planning={document.planning} open onChange={persistence.updatePlanning} />}
      <div className="grid"><ActionTile label="Delete this outfit" icon={Trash2} danger disabled={!document} onClick={onDelete} /></div>
    </div>
  );

  return (
    <MobileWorkspace
      label="Studio tools"
      sheet={sheet}
      stage={stage}
      toolbar={toolbar}
      primary={{
        label: savingLook ? "Saving…" : persistence.lookId ? "Update" : "Save look",
        icon: Save,
        onClick: onSaveLook,
        disabled: savingLook || !nodes.length || !persistence.ready,
        busy: savingLook,
      }}
      views={[
        {
          id: "wardrobe",
          label: "Wardrobe",
          icon: Shirt,
          header: <CategoryChips browser={browser} />,
          content: (
            <WardrobeStrip
              browser={browser}
              snap={sheet.snap}
              onSnapChange={sheet.setSnap}
              selectedIds={new Set(nodes.map((node) => node.item.id))}
              loading={feed.loading}
              hasMore={feed.hasMore}
              loadingMore={feed.loadingMore}
              onLoadMore={feed.loadMore}
              onPick={(item) => onAdd(item)}
            />
          ),
        },
        {
          id: "layers",
          label: "Layers",
          icon: Layers,
          content: (
            <StudioLayers
              layers={layers}
              selectedId={selected?.id ?? null}
              reorderable={raised}
              onSelect={onSelect}
              onMove={moveLayer}
              onToggleLock={(id) => setEditor((current) => toggleNodeLock(current, id))}
            />
          ),
        },
        { id: "style", label: "Style", icon: SlidersHorizontal, content: styleView },
        { id: "outfit", label: "Outfit menu", content: outfitView },
      ]}
    />
  );
}

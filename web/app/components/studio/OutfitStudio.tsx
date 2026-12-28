"use client";
/* eslint-disable @next/next/no-img-element -- signed private wardrobe URLs and transparent cutouts need native image loading */

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ClipboardList,
  Columns2,
  Copy,
  FilePlus2,
  LayoutTemplate,
  Lock,
  Redo2,
  Replace,
  Save,
  ScanSearch,
  Sparkles,
  Trash2,
  Undo2,
  Unlock,
  X,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/app/components/auth/AuthProvider";
import { useBackDismiss } from "@/app/hooks/useBackDismiss";
import { useIsPhone } from "@/app/hooks/useIsPhone";
import { useStudioPersistence, type StudioLookSeed } from "@/app/hooks/useStudioPersistence";
import { useGarmentsInList, useWardrobeFeed } from "@/app/hooks/useWardrobeFeed";
import { canvasWithListPictures } from "@/lib/item-pictures";
import { postJson } from "@/lib/post-json";
import type { Item } from "@/lib/recommend";
import {
  MAX_STUDIO_NODES,
  addGarment,
  bringForward,
  clearCanvas,
  createEditorState,
  deleteSelected,
  redo,
  replaceGarment,
  selectNode,
  sendBackward,
  toggleNodeLock,
  transformNode,
  undo,
  type NodeTransform,
  type StudioEditorState,
  type StudioNode,
} from "@/lib/studio/editor";
import { exportStudioPreview } from "@/lib/studio/export-preview";
import { analyzeManualLook, type ManualLookAnalysis } from "@/lib/studio/analysis";
import type { ManualGeminiCritique } from "@/lib/studio/gemini-critic";
import { DEFAULT_SPLIT_POSITION } from "@/lib/studio/split-inspection";
import ReplacementPanel from "./ReplacementPanel";
import StudioArtboard from "./StudioArtboard";
import { StudioPlanningPanel, StudioTemplateChooser } from "./StudioExpansionPanels";
import StudioMobile from "./StudioMobile";
import StudioResults from "./StudioResults";
import WardrobeDock from "./WardrobeDock";

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not encode the outfit preview."));
    reader.readAsDataURL(blob);
  });
}

function ToolButton({ label, icon, disabled, active, onClick }: {
  label: string;
  icon: LucideIcon;
  disabled?: boolean;
  active?: boolean;
  onClick: () => void;
}) {
  const Icon = icon;
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-35 ${active ? "border-[#756047] bg-[#2d2924] text-white" : "border-[#ddd7cc] bg-white text-[#514b43] hover:border-[#aa9677]"}`}
    >
      <Icon aria-hidden="true" className="h-4 w-4" /><span className="hidden xl:inline">{label}</span>
    </button>
  );
}

export type OutfitStudioHandle = {
  exportWebP: () => Promise<void>;
};

type OutfitStudioProps = {
  catalog: Item[];
  initialLook?: StudioLookSeed | null;
  active?: boolean;
  onExportAvailabilityChange?: (available: boolean, busy: boolean) => void;
};

const OutfitStudio = forwardRef<OutfitStudioHandle, OutfitStudioProps>(function OutfitStudio({
  catalog,
  initialLook = null,
  active = true,
  onExportAvailabilityChange,
}, ref) {
  const { user, isGuest, isVerifiedAccount } = useAuth();
  const isPhone = useIsPhone();
  const [savedEditor, setEditor] = useState<StudioEditorState>(() => createEditorState());
  const wardrobeFeed = useWardrobeFeed(user?.id);
  const userItems = wardrobeFeed.items;
  const wardrobeLoading = wardrobeFeed.loading;
  const [exporting, setExporting] = useState(false);
  const [savingLook, setSavingLook] = useState(false);
  const [analysis, setAnalysis] = useState<ManualLookAnalysis | null>(null);
  const [critique, setCritique] = useState<ManualGeminiCritique | null>(null);
  const [critiqueWarning, setCritiqueWarning] = useState<string | null>(null);
  const [critiquing, setCritiquing] = useState(false);
  const [templateChooserOpen, setTemplateChooserOpen] = useState(false);
  const [planningOpen, setPlanningOpen] = useState(false);
  const [splitInspectionNodeId, setSplitInspectionNodeId] = useState<string | null>(null);
  const [splitPosition, setSplitPosition] = useState(DEFAULT_SPLIT_POSITION);
  const [replacingNodeId, setReplacingNodeId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  /** Counts swaps and opened outfits, so feedback requested before one is not shown for the outfit after it. */
  const swapCountRef = useRef(0);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 2600);
  }, []);

  const wardrobe = useMemo(() => {
    const userIds = new Set(userItems.map((item) => item.id));
    return [...userItems, ...catalog.filter((item) => !userIds.has(item.id)).map((item) => ({ ...item, source: item.source ?? "catalog" as const }))];
  }, [catalog, userItems]);

  // Only what is shown and exported gets the newest pictures: a new link is not an edit to save.
  const editor = useMemo(
    () => canvasWithListPictures(savedEditor, new Map(wardrobe.map((item) => [item.id, item]))),
    [savedEditor, wardrobe],
  );
  const onCanvas = useMemo(() => savedEditor.present.nodes.map((node) => node.item), [savedEditor.present.nodes]);
  useGarmentsInList(wardrobeFeed, onCanvas, active);

  const persistence = useStudioPersistence({
    userId: user?.id ?? null,
    isVerifiedAccount,
    items: wardrobe,
    itemsLoading: wardrobeLoading,
    editor: savedEditor,
    setEditor,
    initialLook,
  });

  const syncNow = persistence.syncNow;
  const openId = persistence.document?.id;
  const canvasStyle = persistence.document ?? { aspectRatio: "4:5" as const, background: { type: "solid" as const, value: "#f4f0e8" } };
  const selected = editor.present.nodes.find((node) => node.id === editor.present.selectedNodeId) ?? null;
  const orderedLayers = editor.present.nodes.slice().sort((a, b) => b.zIndex - a.zIndex);
  const splitInspectionActive = selected?.id === splitInspectionNodeId;

  const selectStudioNode = useCallback((id: string | null) => {
    if (id !== splitInspectionNodeId) setSplitInspectionNodeId(null);
    setReplacingNodeId(null);
    setEditor((current) => selectNode(current, id));
  }, [splitInspectionNodeId]);

  const addItem = useCallback((item: Item, position?: { x: number; y: number }) => {
    if (editor.present.nodes.length >= MAX_STUDIO_NODES) {
      showToast(`Outfit Studio supports up to ${MAX_STUDIO_NODES} pieces per look.`);
      return;
    }
    setEditor((current) => addGarment(current, item, position));
  }, [editor.present.nodes.length, showToast]);

  const closeReplacement = useCallback(() => setReplacingNodeId(null), []);

  const clearFeedback = useCallback(() => {
    swapCountRef.current += 1;
    setAnalysis(null);
    setCritique(null);
    setCritiqueWarning(null);
  }, []);

  // Feedback goes with the outfit it describes when another one opens.
  useEffect(() => clearFeedback, [clearFeedback, openId]);

  function replaceSelected(target: StudioNode, item: Item) {
    setReplacingNodeId(null);
    if (replaceGarment(editor, target.id, item) === editor) {
      showToast("That garment is already on the canvas.");
      return;
    }
    setEditor((current) => replaceGarment(current, target.id, item));
    // These described the garment that just left the outfit.
    setSplitInspectionNodeId(null);
    clearFeedback();
    // The pick can come from a wardrobe page the feed has not loaded, and reopening a draft takes its images from the feed.
    // Demo pieces are already loaded here; adding one to the feed would list it twice in the Fitting Room.
    if (!wardrobe.some((entry) => entry.id === item.id)) wardrobeFeed.mutate((items) => [...items, item]);
    showToast(`Swapped ${target.item.title} for ${item.title}.`);
  }

  useEffect(() => {
    if (!active) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      const command = event.metaKey || event.ctrlKey;
      if (command && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void syncNow().then(() => showToast(isVerifiedAccount ? "Draft synced." : "Draft saved on this device.")).catch((error) => {
          showToast(error instanceof Error ? error.message : "Draft save failed.");
        });
      } else if (command && event.key.toLowerCase() === "z") {
        event.preventDefault();
        setEditor((current) => event.shiftKey ? redo(current) : undo(current));
      } else if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        setEditor(deleteSelected);
      } else if (event.key === "[") {
        setEditor((current) => current.present.selectedNodeId ? sendBackward(current, current.present.selectedNodeId) : current);
      } else if (event.key === "]") {
        setEditor((current) => current.present.selectedNodeId ? bringForward(current, current.present.selectedNodeId) : current);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, isVerifiedAccount, showToast, syncNow]);

  const analyzeCurrent = useCallback(async () => {
    const document = persistence.currentSnapshot;
    if (!document || !document.nodes.length) { showToast("Add garments before analyzing."); return; }
    const next = analyzeManualLook(document);
    setAnalysis(next);
    if (isVerifiedAccount && persistence.lookId) {
      const response = await fetch(`/api/studio/looks/${persistence.lookId}/analyze`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ document }) });
      if (!response.ok) throw new Error("Analysis could not be saved.");
    }
    showToast(next.hardValid ? "Deterministic analysis complete." : "Analysis found creative compatibility warnings.");
  }, [isVerifiedAccount, persistence.currentSnapshot, persistence.lookId, showToast]);

  const critiqueWithGemini = useCallback(async () => {
    const document = persistence.currentSnapshot;
    if (!document || !persistence.lookId) { showToast("Save this outfit to Looks before requesting a visual critique."); return; }
    setCritiquing(true);
    const swapCount = swapCountRef.current;
    try {
      const result = await postJson<{ deterministic: ManualLookAnalysis; critique: ManualGeminiCritique | null; warning?: string }>(
        `/api/studio/looks/${persistence.lookId}/critique`, { document }, 60_000,
      );
      if (swapCount !== swapCountRef.current) { showToast("The outfit changed during the critique. Request a new one."); return; }
      setAnalysis(result.deterministic); setCritique(result.critique); setCritiqueWarning(result.warning ?? null);
      showToast(result.critique ? "Gemini visual critique complete." : result.warning ?? "Deterministic analysis is ready.");
    } catch (error) {
      showToast((error as Error).message);
    } finally { setCritiquing(false); }
  }, [persistence.currentSnapshot, persistence.lookId, showToast]);

  async function drawPreview(): Promise<Blob> {
    const items = await wardrobeFeed.freshItems();
    const { present } = canvasWithListPictures(editor, new Map(items.map((item) => [item.id, item])));
    return exportStudioPreview(present.nodes, canvasStyle);
  }

  async function saveToLooks() {
    if (!editor.present.nodes.length) {
      showToast("Add at least one wardrobe piece before saving.");
      return;
    }
    if (!isVerifiedAccount) {
      showToast("Sign in with a permanent account to save Looks across devices.");
      return;
    }
    setSavingLook(true);
    const swapCount = swapCountRef.current;
    try {
      const result = await persistence.saveToLooks(
        async () => blobToDataUrl(await drawPreview()),
      );
      if (swapCount === swapCountRef.current) setAnalysis(analyzeManualLook(result.document));
      showToast(result.previewUploaded ? "Saved to Looks with a private preview." : "Look saved; preview upload can be retried later.");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not save this Look.");
    } finally {
      setSavingLook(false);
    }
  }

  async function exportPreview() {
    if (!editor.present.nodes.length) {
      showToast("Add at least one wardrobe piece before exporting.");
      return;
    }
    setExporting(true);
    try {
      const blob = await drawPreview();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `thelook-outfit-${new Date().toISOString().slice(0, 10)}.webp`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("Clean WebP preview exported.");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Preview export failed.");
    } finally {
      setExporting(false);
    }
  }

  function reportFailure(fallback: string) {
    return (error: unknown) => showToast(error instanceof Error ? error.message : fallback);
  }

  function runAnalysis() {
    void analyzeCurrent().catch(reportFailure("Analysis failed."));
  }

  function runCritique() {
    return critiqueWithGemini().catch(reportFailure("Visual critique failed."));
  }

  function saveDraft() {
    void persistence.syncNow().then(() => showToast(isVerifiedAccount ? "Draft synced." : "Draft saved on this device.")).catch(reportFailure("Draft save failed."));
  }

  function deleteDocument() {
    if (!window.confirm("Delete this outfit document? This cannot be undone.")) return;
    void persistence.removeCurrent().catch(reportFailure("Could not delete the outfit."));
  }

  function reloadRemote() {
    void persistence.reloadRemote().catch(reportFailure("Reload failed."));
  }

  function toggleSplitInspection() {
    if (!selected) return;
    setSplitInspectionNodeId((current) => {
      if (current !== selected.id) setSplitPosition(DEFAULT_SPLIT_POSITION);
      return current === selected.id ? null : selected.id;
    });
  }

  useImperativeHandle(ref, () => ({ exportWebP: exportPreview }));

  useEffect(() => {
    onExportAvailabilityChange?.(editor.present.nodes.length > 0, exporting);
  }, [editor.present.nodes.length, exporting, onExportAvailabilityChange]);

  const transformGarment = (id: string, transform: Partial<NodeTransform>) => setEditor((current) => transformNode(current, id, transform));
  const splitInspection = selected ? {
    active: splitInspectionActive,
    position: splitPosition,
    selectedLabel: selected.item.title,
    onPositionChange: setSplitPosition,
  } : undefined;
  const replacing = active && selected !== null && selected.id === replacingNodeId;
  useBackDismiss(isPhone && templateChooserOpen, () => setTemplateChooserOpen(false));
  useBackDismiss(isPhone && replacing, closeReplacement);
  const results = <StudioResults analysis={analysis} critique={critique} warning={critiqueWarning} />;
  const overlays = (
    <>
      <StudioTemplateChooser
        activeTemplateId={persistence.document?.templateId ?? "blank"}
        open={templateChooserOpen}
        onApply={(templateId) => {
          persistence.applyTemplate(templateId);
          showToast("Layout template applied.");
        }}
        onClose={() => setTemplateChooserOpen(false)}
      />

      {replacing && selected && (
        <ReplacementPanel
          nodes={editor.present.nodes}
          target={selected}
          localWardrobe={isGuest ? userItems : null}
          onPick={(item) => replaceSelected(selected, item)}
          onClose={closeReplacement}
        />
      )}

      {/* The live region outlives each message; one inserted together with its text is often not announced. */}
      <div role="status" className="pointer-events-none fixed bottom-40 left-1/2 z-50 max-md:bottom-auto max-md:top-[calc(4rem+env(safe-area-inset-top))] w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 text-center">
        {toast && <p className="rounded-full bg-[#292621] px-4 py-2.5 text-xs font-semibold text-white shadow-xl">{toast}</p>}
      </div>
    </>
  );

  if (isPhone) {
    return (
      <main className="h-full bg-[#efebe4] text-[#28241f]">
        <StudioMobile
          editor={editor}
          setEditor={setEditor}
          selected={selected}
          layers={orderedLayers}
          persistence={persistence}
          canvasStyle={canvasStyle}
          wardrobe={wardrobe}
          feed={wardrobeFeed}
          splitInspection={splitInspection}
          results={results}
          verified={isVerifiedAccount}
          savingLook={savingLook}
          exporting={exporting}
          critiquing={critiquing}
          onSelect={selectStudioNode}
          onTransform={transformGarment}
          onAdd={addItem}
          onSwap={(item) => selected && replaceSelected(selected, item)}
          onFindReplacement={() => selected && setReplacingNodeId(selected.id)}
          onToggleSplit={toggleSplitInspection}
          onAnalyze={runAnalysis}
          onCritique={runCritique}
          onSaveLook={() => void saveToLooks()}
          onSaveDraft={saveDraft}
          onExport={() => void exportPreview()}
          onOpenTemplates={() => setTemplateChooserOpen(true)}
          onDelete={deleteDocument}
          onReload={reloadRemote}
          onNotice={showToast}
        />
        {overlays}
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col overflow-x-hidden bg-[#efebe4] text-[#28241f]">
      <div className="overflow-x-auto border-b border-[#ded8cd] bg-white px-3 py-2 sm:px-5">
        <div className="mx-auto flex w-max min-w-full max-w-[1600px] items-center gap-2">
          <select
            aria-label="Open outfit document"
            value={persistence.document?.id ?? ""}
            disabled={!persistence.ready}
            onChange={(event) => persistence.openDocument(event.target.value)}
            className="h-9 max-w-48 rounded-xl border border-[#ddd7cc] bg-[#f8f6f1] px-3 text-[11px] font-semibold outline-none focus:border-[#9d805a]"
          >
            {persistence.documents.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
          </select>
          <input
            aria-label="Outfit title"
            value={persistence.document?.title ?? ""}
            disabled={!persistence.ready}
            onChange={(event) => persistence.renameDocument(event.target.value)}
            className="h-9 w-48 rounded-xl border border-[#ddd7cc] bg-white px-3 text-[11px] font-semibold outline-none focus:border-[#9d805a] sm:w-64"
            placeholder="Outfit title"
            maxLength={120}
          />
          <button
            type="button"
            onClick={() => void saveToLooks()}
            disabled={savingLook || !editor.present.nodes.length || !persistence.ready}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#292621] px-3 text-[10px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Save aria-hidden="true" className="h-3.5 w-3.5" />
            {savingLook ? "Saving…" : persistence.lookId ? "Update Look" : "Save to Looks"}
          </button>
          <button type="button" onClick={runAnalysis} disabled={!editor.present.nodes.length} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#bfd0c5] bg-[#edf5f0] px-3 text-[10px] font-bold text-[#355f4e] disabled:opacity-45"><ScanSearch aria-hidden="true" className="h-3.5 w-3.5" />Analyze</button>
          <button type="button" onClick={runCritique} disabled={!persistence.lookId || critiquing} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#725d8a] px-3 text-[10px] font-bold text-white disabled:opacity-45"><Sparkles aria-hidden="true" className="h-3.5 w-3.5" />{critiquing ? "Reviewing…" : "Visual critique"}</button>
          <button type="button" onClick={persistence.newDocument} disabled={!persistence.ready} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#ddd7cc] bg-white px-3 text-[10px] font-bold hover:border-[#a88d67] disabled:opacity-40"><FilePlus2 aria-hidden="true" className="h-3.5 w-3.5" />New</button>
          <button type="button" onClick={persistence.duplicateCurrent} disabled={!persistence.document} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#ddd7cc] bg-white px-3 text-[10px] font-bold hover:border-[#a88d67] disabled:opacity-40"><Copy aria-hidden="true" className="h-3.5 w-3.5" />Duplicate</button>
          <button type="button" onClick={() => setTemplateChooserOpen(true)} disabled={!persistence.document} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#d8c9b5] bg-[#f4ede3] px-3 text-[10px] font-bold hover:border-[#a88d67] disabled:opacity-40"><LayoutTemplate aria-hidden="true" className="h-3.5 w-3.5" />Templates</button>
          <button type="button" aria-expanded={planningOpen} onClick={() => setPlanningOpen((open) => !open)} disabled={!persistence.document} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#d8c9b5] bg-[#f4ede3] px-3 text-[10px] font-bold hover:border-[#a88d67] disabled:opacity-40"><ClipboardList aria-hidden="true" className="h-3.5 w-3.5" />Plan</button>
          <button
            type="button"
            onClick={saveDraft}
            disabled={!persistence.document || persistence.syncState === "saving"}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#bfd0c5] bg-[#edf5f0] px-3 text-[10px] font-bold text-[#355f4e] hover:border-[#789b88] disabled:opacity-40"
          >
            <Save aria-hidden="true" className="h-3.5 w-3.5" />
            {isVerifiedAccount ? "Save draft" : "Save locally"}
          </button>
          <button
            type="button"
            onClick={deleteDocument}
            disabled={!persistence.document}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#ead0cb] bg-white px-3 text-[10px] font-bold text-[#9b4b40] hover:bg-[#fff5f3] disabled:opacity-40"
          ><Trash2 aria-hidden="true" className="h-3.5 w-3.5" />Delete</button>
        </div>
      </div>

      {persistence.document && (
        <StudioPlanningPanel
          planning={persistence.document.planning}
          open={planningOpen}
          onChange={persistence.updatePlanning}
          onClose={() => setPlanningOpen(false)}
        />
      )}

      <div className="overflow-x-auto border-b border-[#ded8cd] bg-[#f7f4ef] px-3 py-2 sm:px-5">
        <div className="mx-auto flex w-max min-w-full max-w-[1600px] items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <ToolButton label="Undo" icon={Undo2} disabled={!editor.past.length} onClick={() => setEditor(undo)} />
            <ToolButton label="Redo" icon={Redo2} disabled={!editor.future.length} onClick={() => setEditor(redo)} />
            <span className="mx-1 h-6 w-px bg-[#d9d2c7]" />
            <ToolButton label="Backward" icon={ArrowDown} disabled={!selected} onClick={() => selected && setEditor((current) => sendBackward(current, selected.id))} />
            <ToolButton label="Forward" icon={ArrowUp} disabled={!selected} onClick={() => selected && setEditor((current) => bringForward(current, selected.id))} />
            <ToolButton label={selected?.locked ? "Unlock" : "Lock"} icon={selected?.locked ? Unlock : Lock} active={selected?.locked} disabled={!selected} onClick={() => selected && setEditor((current) => toggleNodeLock(current, selected.id))} />
            <ToolButton label="Delete" icon={Trash2} disabled={!selected} onClick={() => setEditor(deleteSelected)} />
            <ToolButton
              label={selected ? "Split inspection" : "Select a garment to use split inspection"}
              icon={Columns2}
              active={splitInspectionActive}
              disabled={!selected}
              onClick={toggleSplitInspection}
            />
          </div>
          <div className="flex items-center gap-2">
            {persistence.syncState === "conflict" ? (
              <div role="alert" className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-2 py-1">
                <span className="text-[10px] font-semibold text-amber-800">Newer cloud version</span>
                <button type="button" onClick={reloadRemote} className="rounded-lg bg-white px-2 py-1 text-[9px] font-bold text-amber-900">Reload</button>
                <button type="button" onClick={persistence.saveAsCopy} className="rounded-lg bg-white px-2 py-1 text-[9px] font-bold text-amber-900">Save copy</button>
              </div>
            ) : (
              <span className="mr-2 text-[10px] font-semibold text-[#6b645c]">{persistence.message}</span>
            )}
            <span className="hidden text-[10px] font-medium text-[#8a8176] lg:inline">{editor.present.nodes.length}/{MAX_STUDIO_NODES} pieces · ⌘Z to undo</span>
            <ToolButton label="Clear" icon={X} disabled={!editor.present.nodes.length} onClick={() => setEditor(clearCanvas)} />
          </div>
        </div>
      </div>

      <div className="mx-auto grid min-h-0 min-w-0 w-full max-w-[1600px] flex-1 grid-rows-[1fr_auto] gap-3 p-3 sm:p-4 lg:grid-cols-[210px_minmax(420px,1fr)_230px] lg:grid-rows-none">
        <aside className="hidden min-h-0 overflow-hidden rounded-[24px] border border-[#ded8cd] bg-[#f8f6f1] lg:flex lg:flex-col">
          <div className="border-b border-[#e2ddd4] px-4 py-3">
            <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#91877a]">Canvas order</p>
            <p className="mt-0.5 text-xs font-semibold">Layers</p>
          </div>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
            {orderedLayers.map((node, index) => (
              <button
                key={node.id}
                type="button"
                onClick={() => selectStudioNode(node.id)}
                className={`flex w-full items-center gap-2 rounded-xl border p-2 text-left transition ${node.id === selected?.id ? "border-[#a88d67] bg-[#eee6d9]" : "border-transparent hover:bg-white"}`}
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white"><img src={node.item.image} alt="" className="h-9 w-9 object-contain" /></span>
                <span className="min-w-0 flex-1"><span className="block truncate text-[10px] font-semibold">{node.item.title}</span><span className="text-[8px] uppercase tracking-wider text-[#958a7c]">Layer {orderedLayers.length - index}</span></span>
                {node.locked && <Lock aria-label="Locked" className="h-3.5 w-3.5 text-[#70675d]" />}
              </button>
            ))}
            {!orderedLayers.length && <p className="px-3 py-8 text-center text-[10px] leading-4 text-[#968d82]">Added pieces appear here. The top row renders in front.</p>}
          </div>
        </aside>

        <StudioArtboard
          nodes={editor.present.nodes}
          aspectRatio={canvasStyle.aspectRatio}
          background={canvasStyle.background}
          selectedNodeId={editor.present.selectedNodeId}
          onSelect={selectStudioNode}
          onTransform={transformGarment}
          onDropItem={(itemId, position) => {
            const item = wardrobe.find((candidate) => candidate.id === itemId);
            if (item) addItem(item, position);
          }}
          splitInspection={splitInspection}
        />

        {/* Always present so selecting a garment does not shift the canvas under an active drag. */}
        <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-[#ded8cd] bg-[#f8f6f1] p-2 pl-4 lg:hidden">
          <p className="min-w-0 flex-1 truncate text-[11px] font-semibold text-[#514b43]">{selected ? selected.item.title : "Select a garment to swap it"}</p>
          <button type="button" disabled={!selected} onClick={() => selected && setReplacingNodeId(selected.id)} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#292621] px-3 text-[11px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45"><Replace aria-hidden="true" className="h-3.5 w-3.5" />Find a replacement</button>
        </div>

        <aside className="hidden rounded-[24px] border border-[#ded8cd] bg-[#f8f6f1] p-4 lg:block">
          <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#91877a]">Inspector</p>
          {selected ? (
            <div className="mt-4">
              <div className="flex items-center gap-3 border-b border-[#e2ddd4] pb-4">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-white"><img src={selected.item.image} alt="" className="h-12 w-12 object-contain" /></span>
                <div className="min-w-0"><p className="truncate text-xs font-bold">{selected.item.title}</p><p className="mt-1 text-[9px] capitalize text-[#91877a]">{selected.item.category ?? selected.item.slot}</p></div>
              </div>
              <button type="button" onClick={() => setReplacingNodeId(selected.id)} className="mt-4 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#292621] px-3 text-[11px] font-semibold text-white hover:bg-[#3d3831]"><Replace aria-hidden="true" className="h-3.5 w-3.5" />Find a replacement</button>
              <label className="mt-5 block">
                <span className="flex items-center justify-between text-[10px] font-semibold"><span>Rotation</span><span className="tabular-nums text-[#877867]">{Math.round(selected.rotation)}°</span></span>
                <input
                  type="range"
                  min="-30"
                  max="30"
                  step="1"
                  value={selected.rotation}
                  disabled={selected.locked}
                  onChange={(event) => setEditor((current) => transformNode(current, selected.id, { rotation: Number(event.target.value) }))}
                  className="mt-2 w-full accent-[#1f6b55]"
                />
              </label>
              <div className="mt-5 grid grid-cols-2 gap-2">
                {[['X', selected.x], ['Y', selected.y], ['W', selected.width], ['H', selected.height]].map(([label, value]) => (
                  <div key={String(label)} className="rounded-xl border border-[#e0d9cf] bg-white px-3 py-2"><p className="text-[8px] font-bold text-[#9a9084]">{label}</p><p className="mt-0.5 font-mono text-[10px]">{Math.round(Number(value) * 100)}%</p></div>
                ))}
              </div>
              <div className="mt-5 rounded-xl border border-[#dce5df] bg-[#edf5f0] p-3 text-[9px] leading-4 text-[#496455]">
                Visual stacking and physical wearing roles are stored separately, so future analysis cannot confuse front/back order with how garments are worn.
              </div>
            </div>
          ) : (
            <div className="mt-8 text-center text-[10px] leading-5 text-[#91877a]">Select a garment to resize, rotate, reorder, lock, or delete it.</div>
          )}
        </aside>
      </div>

      {results}
      <WardrobeDock
        items={wardrobe}
        loading={wardrobeLoading}
        loadingMore={wardrobeFeed.loadingMore}
        hasMore={wardrobeFeed.hasMore}
        onLoadMore={wardrobeFeed.loadMore}
        onAdd={(item) => addItem(item)}
      />

      {overlays}
    </main>
  );
});

export default OutfitStudio;

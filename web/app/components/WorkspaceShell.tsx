"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Item, Look } from "@/lib/recommend";
import type { SavedLookFeedItem } from "@/lib/saved-looks-feed";
import { useAuth } from "./auth/AuthProvider";
import AuthDialog from "./auth/AuthDialog";
import FittingRoom, { type FittingRoomHandle } from "./FittingRoom";
import Lookbook, { type SavedLook } from "./Lookbook";
import LookDetail, { type DetailLook } from "./LookDetail";
import CalendarPanel from "./calendar/CalendarPanel";
import WardrobeGapsPanel from "./gaps/WardrobeGapsPanel";
import ShareLookDialog from "./share/ShareLookDialog";
import OutfitStudio, { type OutfitStudioHandle } from "./studio/OutfitStudio";
import TopBar, { type ProductMode } from "./TopBar";
import { useBackDismiss } from "../hooks/useBackDismiss";
import { useIsPhone } from "../hooks/useIsPhone";
import { useSavedLooksFeed } from "../hooks/useSavedLooksFeed";
import { useSoundEffects } from "../hooks/useSoundEffects";
import { useWardrobeFeed } from "../hooks/useWardrobeFeed";
import type { StudioLookSeed } from "../hooks/useStudioPersistence";
import { workspaceModeFromPath, workspacePath, workspaceToolFromParam, type WorkspaceTool } from "@/lib/workspace";

const LOCATION_PROMPT_KEY = "thelook_location_weather_enabled";

type OpenTool = { tool: WorkspaceTool; lookId: string | null };
type ExportState = { available: boolean; busy: boolean };

function hydrateItem(item: Item, byId: Map<string, Item>): Item {
  if (item.image) return item;
  const hydrated = byId.get(item.id);
  return hydrated?.image ? { ...item, image: hydrated.image } : item;
}

function toSavedLook(look: SavedLookFeedItem, byId: Map<string, Item>): SavedLook {
  return { ...look, items: look.items.map((item) => hydrateItem(item, byId)) };
}

export default function WorkspaceShell({ catalog, initialMode }: { catalog: Item[]; initialMode: ProductMode }) {
  const { user } = useAuth();
  const isPhone = useIsPhone();
  const sounds = useSoundEffects();
  const wardrobeFeed = useWardrobeFeed(user?.id);
  const savedLooksFeed = useSavedLooksFeed(user?.id);
  const fittingRef = useRef<FittingRoomHandle>(null);
  const studioRef = useRef<OutfitStudioHandle>(null);
  const studioOpenerRef = useRef<Element | null>(null);
  const [mode, setMode] = useState<ProductMode>(initialMode);
  const [lookbookOpen, setLookbookOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [openTool, setOpenTool] = useState<OpenTool | null>(() => {
    if (typeof window === "undefined") return null;
    const tool = workspaceToolFromParam(new URLSearchParams(window.location.search).get("tool"));
    return tool ? { tool, lookId: null } : null;
  });
  const [sharingLook, setSharingLook] = useState<SavedLook | null>(null);
  const [detailLook, setDetailLook] = useState<DetailLook | null>(null);
  const [studioSeed, setStudioSeed] = useState<StudioLookSeed | null>(null);
  const [fittingExport, setFittingExport] = useState<ExportState>({ available: false, busy: false });
  const [studioExport, setStudioExport] = useState<ExportState>({ available: false, busy: false });
  const [locationPromptEnabled, setLocationPromptEnabled] = useState(() => {
    if (typeof window === "undefined") return true;
    try { return window.localStorage.getItem(LOCATION_PROMPT_KEY) !== "false"; } catch { return true; }
  });

  const hydrationItems = useMemo(() => {
    const byId = new Map(catalog.map((item) => [item.id, item]));
    wardrobeFeed.items.forEach((item) => byId.set(item.id, item));
    return byId;
  }, [catalog, wardrobeFeed.items]);

  const savedLooks = useMemo(
    () => savedLooksFeed.looks.map((look) => toSavedLook(look, hydrationItems)),
    [hydrationItems, savedLooksFeed.looks],
  );

  const changeMode = useCallback((next: ProductMode, replace = false) => {
    setMode(next);
    const target = workspacePath(next);
    const method = replace ? "replaceState" : "pushState";
    if (window.location.pathname !== target || window.location.search) window.history[method]({}, "", target);
  }, []);

  useEffect(() => {
    const onPopState = () => setMode(workspaceModeFromPath(window.location.pathname));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("tool")) {
      params.delete("tool");
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`;
      window.history.replaceState({}, "", nextUrl);
    }
  }, []);

  const closeStudio = useCallback(() => {
    setStudioSeed(null);
    if (studioOpenerRef.current instanceof HTMLElement) studioOpenerRef.current.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!studioSeed) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") closeStudio(); };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [closeStudio, studioSeed]);

  // On phones these fill the screen like a page, so Back is expected to leave them.
  useBackDismiss(isPhone && studioSeed !== null, closeStudio);
  useBackDismiss(isPhone && lookbookOpen, () => setLookbookOpen(false));
  useBackDismiss(isPhone && detailLook !== null, () => setDetailLook(null));
  useBackDismiss(isPhone && sharingLook !== null, () => setSharingLook(null));
  useBackDismiss(isPhone && openTool !== null, () => setOpenTool(null));
  useBackDismiss(isPhone && accountOpen, () => setAccountOpen(false));

  const updateFittingExport = useCallback((available: boolean, busy: boolean) => {
    setFittingExport((current) => current.available === available && current.busy === busy ? current : { available, busy });
  }, []);
  const updateStudioExport = useCallback((available: boolean, busy: boolean) => {
    setStudioExport((current) => current.available === available && current.busy === busy ? current : { available, busy });
  }, []);

  const openLookInStudio = useCallback((look: Pick<Look, "items" | "roles" | "stylistTitle" | "formula">) => {
    // Read before the dialog renders: its Close button takes the focus as it mounts.
    studioOpenerRef.current = document.activeElement;
    setLookbookOpen(false);
    setStudioSeed({
      items: look.items,
      roles: look.roles,
      title: look.stylistTitle ?? look.formula ?? "Suggested outfit",
    });
  }, []);

  const openSavedLookInStudio = useCallback((look: SavedLook) => {
    studioOpenerRef.current = null;
    setLookbookOpen(false);
    setStudioSeed({
      items: look.items,
      roles: look.roles?.length === look.items.length ? look.roles : look.items.map((item) => item.slot),
      title: look.stylistTitle ?? look.formula ?? "Saved outfit",
    });
  }, []);

  const removeLook = useCallback((id: string) => {
    const removed = savedLooksFeed.looks.find((look) => look.id === id);
    const index = savedLooksFeed.looks.findIndex((look) => look.id === id);
    savedLooksFeed.mutate((looks) => looks.filter((look) => look.id !== id));
    void (async () => {
      try {
        const response = await fetch(`/api/looks/${id}`, { method: "DELETE" });
        const body = await response.json().catch(() => ({})) as { error?: string };
        if (!response.ok) throw new Error(body.error ?? `Delete failed (${response.status}).`);
        await savedLooksFeed.refresh();
      } catch {
        if (removed) savedLooksFeed.mutate((looks) => {
          if (looks.some((look) => look.id === id)) return looks;
          const restored = [...looks];
          restored.splice(Math.max(0, index), 0, removed);
          return restored;
        });
      }
    })();
  }, [savedLooksFeed]);

  const openToolForLook = useCallback((tool: WorkspaceTool, look: SavedLook) => {
    setLookbookOpen(false);
    setOpenTool({ tool, lookId: look.id });
  }, []);
  const closeTool = useCallback(() => setOpenTool(null), []);
  const closeShare = useCallback(() => setSharingLook(null), []);

  const activeExport = mode === "studio" ? studioExport : fittingExport;

  return (
    <div data-workspace className="min-h-screen bg-[#F7F5F0] max-md:flex max-md:h-dvh max-md:min-h-0 max-md:flex-col max-md:overflow-hidden">
      <TopBar
        mode={mode}
        onModeChange={(next) => changeMode(next)}
        savedCount={savedLooks.length}
        onLookbookClick={() => setLookbookOpen(true)}
        onToolOpen={(tool) => setOpenTool({ tool, lookId: null })}
        soundEnabled={sounds.enabled}
        onSoundToggle={sounds.toggle}
        locationPromptEnabled={locationPromptEnabled}
        onLocationPromptToggle={(enabled) => {
          setLocationPromptEnabled(enabled);
          try { window.localStorage.setItem(LOCATION_PROMPT_KEY, String(enabled)); } catch { /* best effort */ }
        }}
        accountLabel={user?.email ?? "Account"}
        onAccountClick={() => setAccountOpen(true)}
        exportDisabled={!activeExport.available}
        exportBusy={activeExport.busy}
        onExport={() => void (mode === "studio" ? studioRef.current?.exportWebP() : fittingRef.current?.exportWebP())}
      />

      <section hidden={mode !== "fitting"} aria-hidden={mode !== "fitting"} className="max-md:min-h-0 max-md:flex-1">
        <FittingRoom
          ref={fittingRef}
          catalog={catalog}
          sounds={sounds}
          locationPromptEnabled={locationPromptEnabled}
          onLocationPromptToggle={setLocationPromptEnabled}
          onEditInStudio={openLookInStudio}
          onExportAvailabilityChange={updateFittingExport}
          onShareLook={setSharingLook}
        />
      </section>
      <section hidden={mode !== "studio"} aria-hidden={mode !== "studio"} className="max-md:min-h-0 max-md:flex-1">
        <OutfitStudio ref={studioRef} catalog={catalog} active={mode === "studio"} onExportAvailabilityChange={updateStudioExport} />
      </section>

      <Lookbook
        open={lookbookOpen}
        looks={savedLooks}
        onClose={() => setLookbookOpen(false)}
        onOpen={(look) => { setLookbookOpen(false); setDetailLook({ image: look.image, items: look.items, label: "Saved Look", origin: look.origin }); }}
        onWear={(look) => { fittingRef.current?.wearSavedLook(look); setLookbookOpen(false); changeMode("fitting"); }}
        onEdit={openSavedLookInStudio}
        onRemove={removeLook}
        onShare={(look) => { setLookbookOpen(false); setSharingLook(look); }}
        onPlan={(look) => openToolForLook("calendar", look)}
        hasMore={savedLooksFeed.hasMore}
        loadingMore={savedLooksFeed.loadingMore}
        onLoadMore={savedLooksFeed.loadMore}
      />
      {detailLook && <LookDetail look={detailLook} onClose={() => setDetailLook(null)} />}
      {sharingLook && <ShareLookDialog look={sharingLook} onClose={closeShare} />}
      {openTool?.tool === "calendar" && <CalendarPanel looks={savedLooks} initialLookId={openTool.lookId} onClose={closeTool} />}
      {openTool?.tool === "gaps" && <WardrobeGapsPanel onClose={closeTool} />}
      {accountOpen && <AuthDialog open onClose={() => setAccountOpen(false)} />}

      {studioSeed && (
        <div className="fixed inset-0 z-[90] overflow-y-auto bg-black/60 p-5 backdrop-blur-sm md:pl-[max(1.25rem,env(safe-area-inset-left))] md:pr-[max(1.25rem,env(safe-area-inset-right))] max-md:overflow-hidden max-md:p-0 max-md:backdrop-blur-none" role="dialog" aria-modal="true" aria-labelledby="studio-modal-title">
          <div className="mx-auto min-h-[calc(100vh-2.5rem)] max-w-[1600px] overflow-hidden rounded-[28px] border border-white/20 bg-[#efebe4] shadow-2xl max-md:flex max-md:h-dvh max-md:min-h-0 max-md:flex-col max-md:rounded-none max-md:border-0">
            <div className="sticky top-0 z-[95] flex shrink-0 items-center justify-between border-b border-[#ded8cd] bg-[#faf8f4]/95 px-5 py-3 backdrop-blur-xl max-md:px-4 max-md:pb-1 max-md:pt-[calc(0.25rem+env(safe-area-inset-top))] max-md:backdrop-blur-none">
              <div><h2 id="studio-modal-title" className="text-sm font-bold text-[#28241f]">Edit in Outfit Studio</h2><p className="text-[11px] text-[#81786d] max-md:hidden">Seeded with the exact selected pieces and wearing roles.</p></div>
              <button type="button" autoFocus onClick={closeStudio} className="rounded-xl border border-[#d9d2c7] bg-white px-3 py-2 text-xs font-bold text-[#3f3932] max-md:h-11">Close Studio</button>
            </div>
            <div className="max-md:min-h-0 max-md:flex-1">
              <OutfitStudio key={studioSeed.items.map((item) => item.id).join(":")} catalog={catalog} initialLook={studioSeed} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

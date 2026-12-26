"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Item, Look } from "@/lib/recommend";
import type { SavedLookFeedItem } from "@/lib/saved-looks-feed";
import { useAuth } from "./auth/AuthProvider";
import AuthDialog from "./auth/AuthDialog";
import FittingRoom, { type FittingRoomHandle } from "./FittingRoom";
import Lookbook, { type SavedLook } from "./Lookbook";
import LookDetail, { type DetailLook } from "./LookDetail";
import BoardsPanel from "./boards/BoardsPanel";
import CalendarPanel from "./calendar/CalendarPanel";
import WardrobeGapsPanel from "./gaps/WardrobeGapsPanel";
import ShareLookDialog from "./share/ShareLookDialog";
import OutfitStudio, { type OutfitStudioHandle } from "./studio/OutfitStudio";
import TopBar, { type ProductMode } from "./TopBar";
import { useSavedLooksFeed } from "../hooks/useSavedLooksFeed";
import { useSoundEffects } from "../hooks/useSoundEffects";
import { useWardrobeFeed } from "../hooks/useWardrobeFeed";
import type { StudioLookSeed } from "../hooks/useStudioPersistence";
import { workspaceModeFromPath, workspacePath, workspaceToolFromParam, type WorkspaceTool } from "@/lib/workspace";

const LOCATION_PROMPT_KEY = "thelook_location_weather_enabled";

type OpenTool = { tool: WorkspaceTool; lookId: string | null; boardId: string | null };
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
  const { user, isGuest, isVerifiedAccount } = useAuth();
  const sounds = useSoundEffects();
  const wardrobeFeed = useWardrobeFeed(user?.id);
  const savedLooksFeed = useSavedLooksFeed(user?.id);
  const fittingRef = useRef<FittingRoomHandle>(null);
  const studioRef = useRef<OutfitStudioHandle>(null);
  const [mode, setMode] = useState<ProductMode>(initialMode);
  const [lookbookOpen, setLookbookOpen] = useState(false);
  const [authInitialMode] = useState<"sign-in" | "create">(() => {
    if (typeof window === "undefined") return "sign-in";
    return new URLSearchParams(window.location.search).get("auth") === "create" ? "create" : "sign-in";
  });
  const [accountOpen, setAccountOpen] = useState(() => {
    if (typeof window === "undefined") return false;
    const param = new URLSearchParams(window.location.search).get("auth");
    return param === "signin" || param === "create";
  });
  const [openTool, setOpenTool] = useState<OpenTool | null>(() => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    const tool = workspaceToolFromParam(params.get("tool"));
    return tool ? { tool, lookId: null, boardId: params.get("board") } : null;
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
    if (["auth", "tool", "board"].some((key) => params.has(key))) {
      ["auth", "tool", "board"].forEach((key) => params.delete(key));
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`;
      window.history.replaceState({}, "", nextUrl);
    }
  }, []);

  useEffect(() => {
    if (!studioSeed) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setStudioSeed(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [studioSeed]);

  const updateFittingExport = useCallback((available: boolean, busy: boolean) => {
    setFittingExport((current) => current.available === available && current.busy === busy ? current : { available, busy });
  }, []);
  const updateStudioExport = useCallback((available: boolean, busy: boolean) => {
    setStudioExport((current) => current.available === available && current.busy === busy ? current : { available, busy });
  }, []);

  const openLookInStudio = useCallback((look: Pick<Look, "items" | "roles" | "stylistTitle" | "formula">) => {
    setLookbookOpen(false);
    setStudioSeed({
      items: look.items,
      roles: look.roles,
      title: look.stylistTitle ?? look.formula ?? "Suggested outfit",
    });
  }, []);

  const openSavedLookInStudio = useCallback((look: SavedLook) => {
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
    setOpenTool({ tool, lookId: look.id, boardId: null });
  }, []);
  const closeTool = useCallback(() => setOpenTool(null), []);
  const closeShare = useCallback(() => setSharingLook(null), []);

  const activeExport = mode === "studio" ? studioExport : fittingExport;

  return (
    <div className="min-h-screen bg-[#F7F5F0]">
      <TopBar
        mode={mode}
        onModeChange={(next) => changeMode(next)}
        savedCount={savedLooks.length}
        onLookbookClick={() => setLookbookOpen(true)}
        onToolOpen={(tool) => setOpenTool({ tool, lookId: null, boardId: null })}
        soundEnabled={sounds.enabled}
        onSoundToggle={sounds.toggle}
        locationPromptEnabled={locationPromptEnabled}
        onLocationPromptToggle={(enabled) => {
          setLocationPromptEnabled(enabled);
          try { window.localStorage.setItem(LOCATION_PROMPT_KEY, String(enabled)); } catch { /* best effort */ }
        }}
        accountLabel={isVerifiedAccount ? (user?.email ?? "Account") : "Guest wardrobe"}
        isGuest={isGuest}
        onAccountClick={() => setAccountOpen(true)}
        exportDisabled={!activeExport.available}
        exportBusy={activeExport.busy}
        onExport={() => void (mode === "studio" ? studioRef.current?.exportWebP() : fittingRef.current?.exportWebP())}
      />

      <section hidden={mode !== "fitting"} aria-hidden={mode !== "fitting"}>
        <FittingRoom
          ref={fittingRef}
          catalog={catalog}
          sounds={sounds}
          locationPromptEnabled={locationPromptEnabled}
          onLocationPromptToggle={setLocationPromptEnabled}
          onEditInStudio={openLookInStudio}
          onExportAvailabilityChange={updateFittingExport}
        />
      </section>
      <section hidden={mode !== "studio"} aria-hidden={mode !== "studio"}>
        <OutfitStudio ref={studioRef} catalog={catalog} active={mode === "studio"} onExportAvailabilityChange={updateStudioExport} />
      </section>

      <Lookbook
        open={lookbookOpen}
        looks={savedLooks}
        onClose={() => setLookbookOpen(false)}
        onOpen={(look) => { setLookbookOpen(false); setDetailLook({ image: look.image, items: look.items, label: "Saved Look" }); }}
        onWear={(look) => { fittingRef.current?.wearSavedLook(look); setLookbookOpen(false); changeMode("fitting"); }}
        onEdit={openSavedLookInStudio}
        onRemove={removeLook}
        onShare={(look) => { setLookbookOpen(false); setSharingLook(look); }}
        onPlan={(look) => openToolForLook("calendar", look)}
        onAddToBoard={(look) => openToolForLook("boards", look)}
        hasMore={savedLooksFeed.hasMore}
        loadingMore={savedLooksFeed.loadingMore}
        onLoadMore={savedLooksFeed.loadMore}
      />
      {detailLook && <LookDetail look={detailLook} onClose={() => setDetailLook(null)} />}
      {sharingLook && <ShareLookDialog look={sharingLook} onClose={closeShare} />}
      {openTool?.tool === "calendar" && <CalendarPanel looks={savedLooks} initialLookId={openTool.lookId} onClose={closeTool} />}
      {openTool?.tool === "boards" && <BoardsPanel looks={savedLooks} initialLookId={openTool.lookId} initialBoardId={openTool.boardId} onClose={closeTool} />}
      {openTool?.tool === "gaps" && <WardrobeGapsPanel onClose={closeTool} />}
      {accountOpen && <AuthDialog key={authInitialMode} open initialMode={authInitialMode} onClose={() => setAccountOpen(false)} />}

      {studioSeed && (
        <div className="fixed inset-0 z-[90] overflow-y-auto bg-black/60 p-2 backdrop-blur-sm sm:p-5" role="dialog" aria-modal="true" aria-labelledby="studio-modal-title">
          <div className="mx-auto min-h-[calc(100vh-1rem)] max-w-[1600px] overflow-hidden rounded-[28px] border border-white/20 bg-[#efebe4] shadow-2xl sm:min-h-[calc(100vh-2.5rem)]">
            <div className="sticky top-0 z-[95] flex items-center justify-between border-b border-[#ded8cd] bg-[#faf8f4]/95 px-5 py-3 backdrop-blur-xl">
              <div><h2 id="studio-modal-title" className="text-sm font-bold text-[#28241f]">Edit in Outfit Studio</h2><p className="text-[11px] text-[#81786d]">Seeded with the exact selected pieces and wearing roles.</p></div>
              <button type="button" autoFocus onClick={() => setStudioSeed(null)} className="rounded-xl border border-[#d9d2c7] bg-white px-3 py-2 text-xs font-bold text-[#3f3932]">Close Studio</button>
            </div>
            <OutfitStudio key={studioSeed.items.map((item) => item.id).join(":")} catalog={catalog} initialLook={studioSeed} />
          </div>
        </div>
      )}
    </div>
  );
}

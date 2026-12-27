"use client";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import AvatarStage from "./AvatarStage";
import FittingRoomMobile from "./FittingRoomMobile";
import WearingPanel from "./WearingPanel";
import WardrobeCatalog from "./WardrobeCatalog";
import AddItemModal, { type RowKey } from "./AddItemModal";
import ChatDrawer from "./chat/ChatDrawer";
import BagDrawer from "./BagDrawer";
import Lookbook, { type SavedLook } from "./Lookbook";
import LookDetail, { type DetailLook } from "./LookDetail";
import { useBackDismiss } from "../hooks/useBackDismiss";
import { useIsPhone } from "../hooks/useIsPhone";
import { useSoundEffects } from "../hooks/useSoundEffects";
import { useAvatarFeed } from "../hooks/useAvatarFeed";
import { peekWardrobeFeed, useWardrobeFeed } from "../hooks/useWardrobeFeed";
import { useSavedLooksFeed } from "../hooks/useSavedLooksFeed";
import { useAuth } from "./auth/AuthProvider";
import AuthDialog from "./auth/AuthDialog";
import { createClient } from "@/lib/supabase/client";
import { normalizeOutfitFeedback, type OutfitFeedbackEvent, type OutfitFeedbackSignal } from "@/lib/outfit-feedback";
import type { LearningEventType } from "@/lib/studio/learning";

import AvatarUploadModal from "./AvatarUploadModal";
import type { AvatarControls } from "./AvatarSettingsModal";

import {
  type Item,
  type Look,
  type StylePreferences,
  type WeatherContext,
} from "@/lib/recommend";
import type { AvatarFeedItem } from "@/lib/avatar-feed";
import {
  createOutfitHistory,
  mapOutfitHistory,
  recordOutfit,
  redoOutfit,
  swapGarment,
  toggleGarment,
  undoOutfit,
  type OutfitHistory,
} from "@/lib/outfit-history";
import type { SavedLookFeedItem } from "@/lib/saved-looks-feed";
const PREFS_KEY = "thelook_style_preferences";
const RECOMMENDED_KEY = "thelook_recommended_looks_v2";
const CURRENT_LOOK_KEY = "thelook_current_look_v2";
const EQUIPPED_KEY = "thelook_equipped_v2";
const ACTIVE_AV_KEY = "thelook_active_avatar_id";
const FEEDBACK_KEY = "thelook_outfit_feedback";
const LOCKS_KEY = "thelook_locked_items";
const LOCATION_PROMPT_KEY = "thelook_location_weather_enabled";

export type FittingRoomHandle = {
  exportWebP: () => Promise<void>;
  wearSavedLook: (look: SavedLook) => void;
};

type FittingRoomProps = {
  catalog: Item[];
  sounds: ReturnType<typeof useSoundEffects>;
  locationPromptEnabled: boolean;
  onLocationPromptToggle: (enabled: boolean) => void;
  onEditInStudio: (look: Look) => void;
  onExportAvailabilityChange?: (available: boolean, busy: boolean) => void;
  onShareLook?: (look: SavedLook) => void;
};

/** A finished try-on, with the pieces it was made from: the outfit can change while it renders. */
export type Render = { image: string; path: string | null; mock: boolean; items: Item[] };

function renderKey(avatarId: string | null, items: Item[]): string {
  return [avatarId, ...items.map((item) => item.id).sort()].join("|");
}

function userKey(base: string, userId: string) {
  return `${base}:${userId}`;
}

/** Drops base64 image data, which would overflow localStorage or Vercel's 4.5 MB request limit. */
function stripItemImages(item: Item): Item {
  return item.image?.startsWith("data:image/") ? { ...item, image: "" } : item;
}

function stripLookImages(look: Look): Look {
  return { ...look, items: look.items.map(stripItemImages) };
}

function hydrateItemImage(item: Item, byId: Map<string, Item>): Item {
  if (item.image) return item;
  const existing = byId.get(item.id);
  return existing?.image ? { ...item, image: existing.image } : item;
}

async function imageToWebPBlob(source: string): Promise<Blob> {
  const response = await fetch(source);
  if (!response.ok) throw new Error("The active fitting-room image could not be loaded.");
  const bitmap = await createImageBitmap(await response.blob());
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("WebP export is not supported by this browser.");
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("WebP export failed.")), "image/webp", 0.92));
}

/** Safe localStorage write that catches QuotaExceededError, clears transient caches, and avoids crashing */
function safeSetStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    try {
      // If quota is exceeded, clear transient or legacy cache keys
      const transientPrefixes = [
        "thelook_recommended_looks",
        "thelook_current_look",
        "thelook_equipped",
        "thelook_outfit_feedback",
      ];
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && transientPrefixes.some((p) => k.startsWith(p)) && k !== key) {
          localStorage.removeItem(k);
        }
      }
      // Retry writing the key after clearing transient caches
      localStorage.setItem(key, value);
    } catch {
      // Quota reached or storage disabled: non-fatal, session remains safely in memory
    }
  }
}

const FittingRoom = forwardRef<FittingRoomHandle, FittingRoomProps>(function FittingRoom({
  catalog,
  sounds,
  locationPromptEnabled,
  onLocationPromptToggle,
  onEditInStudio,
  onExportAvailabilityChange,
  onShareLook,
}, ref) {
  const { user, isGuest, isVerifiedAccount } = useAuth();
  const prevUserIdRef = useRef<string | null>(null);
  const [outfit, setOutfit] = useState<OutfitHistory>(() => createOutfitHistory());
  const equipped = outfit.present;
  const setEquipped = useCallback((next: Item[] | ((prev: Item[]) => Item[])) => {
    setOutfit((current) => recordOutfit(current, typeof next === "function" ? next(current.present) : next));
  }, []);
  const [activeItem, setActiveItem] = useState<Item | null>(null);
  const [currentLook, setCurrentLook] = useState<Look | null>(null);
  const [recommendedLooks, setRecommendedLooks] = useState<Look[]>([]);
  const [outfitFeedback, setOutfitFeedback] = useState<OutfitFeedbackEvent[]>([]);
  const [lockedItemIds, setLockedItemIds] = useState<string[]>([]);
  const [recentlyUsedItemIds, setRecentlyUsedItemIds] = useState<string[]>([]);
  const generationSeedRef = useRef<number>(1);

  const [activeAvatarId, setActiveAvatarId] = useState<string | null>(null);
  const [customPhoto, setCustomPhoto] = useState<string | null>(null);
  const [render, setRender] = useState<Render | null>(null);
  const rendersRef = useRef(new Map<string, Render>());
  const [isTryOnLoading, setIsTryOnLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [tryOnError, setTryOnError] = useState<string | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [cart, setCart] = useState<Item[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const [lookbookOpen, setLookbookOpen] = useState(false);
  const [detailLook, setDetailLook] = useState<DetailLook | null>(null);

  const wardrobeFeed = useWardrobeFeed(user?.id);
  const userItems = wardrobeFeed.items;
  const avatarFeed = useAvatarFeed(user?.id, !isGuest);
  const avatars = avatarFeed.items;
  const savedLooksFeed = useSavedLooksFeed(user?.id);
  const savedLooks = useMemo<SavedLook[]>(() => {
    const hydrationItems = new Map<string, Item>(catalog.map((item) => [item.id, item]));
    for (const item of userItems) hydrationItems.set(item.id, item);
    return savedLooksFeed.looks.map((look) => ({
      ...look,
      items: (look.items ?? []).map((item) => hydrateItemImage(item, hydrationItems)),
    }));
  }, [catalog, savedLooksFeed.looks, userItems]);
  const [preferences, setPreferences] = useState<StylePreferences>({ occasion: "any", goal: "balanced" });
  const [pendingGenerateAnchors, setPendingGenerateAnchors] = useState<string[] | null>(null);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);
  const [manualCityInput, setManualCityInput] = useState<string>("");
  const [weatherModalError, setWeatherModalError] = useState<string | null>(null);
  const [stylistSource, setStylistSource] = useState<"gemini" | "deterministic" | null>(null);
  const [stylistWarning, setStylistWarning] = useState<string | null>(null);
  const [addModal, setAddModal] = useState<RowKey | null>(null);
  const [avatarUploadOpen, setAvatarUploadOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const isPhone = useIsPhone();
  const [accountOpen, setAccountOpen] = useState(false);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }

  function toggleLocationPrompt(enabled: boolean) {
    safeSetStorage(LOCATION_PROMPT_KEY, String(enabled));
    onLocationPromptToggle(enabled);
    showToast(enabled ? "Location & weather prompt enabled" : "Location & weather prompt turned off");
  }

  // Load all user data from DB on mount / identity change.
  // localStorage is used as an optimistic cache only.
  const loadFromDb = useCallback(async () => {
    if (!user) return;
    const supabase = createClient();
    const hydrationItems = new Map<string, Item>(catalog.map((item) => [item.id, item]));
    for (const item of peekWardrobeFeed(user.id)) hydrationItems.set(item.id, item);

    // Preferences
    try {
      const { data: prefRow } = await supabase
        .from("user_preferences")
        .select("occasion, styling_goal")
        .single();
      if (prefRow) {
        const prefs: StylePreferences = { occasion: prefRow.occasion, goal: prefRow.styling_goal };
        setPreferences(prefs);
        safeSetStorage(userKey(PREFS_KEY, user.id), JSON.stringify(prefs));
      } else {
        const cached = JSON.parse(localStorage.getItem(userKey(PREFS_KEY, user.id)) ?? '{"occasion":"any","goal":"balanced"}') as StylePreferences;
        setPreferences(cached);
      }
    } catch {
      const cached = JSON.parse(localStorage.getItem(userKey(PREFS_KEY, user.id)) ?? '{"occasion":"any","goal":"balanced"}') as StylePreferences;
      setPreferences(cached);
    }

    // Outfit feedback — server is canonical, localStorage remains an offline fallback.
    const cachedFeedback = normalizeOutfitFeedback(JSON.parse(localStorage.getItem(userKey(FEEDBACK_KEY, user.id)) ?? "[]"));
    try {
      const feedbackResponse = await fetch("/api/feedback");
      if (feedbackResponse.ok) {
        const body = await feedbackResponse.json() as { feedback?: OutfitFeedbackEvent[] };
        const feedback = normalizeOutfitFeedback(body.feedback);
        setOutfitFeedback(feedback);
        safeSetStorage(userKey(FEEDBACK_KEY, user.id), JSON.stringify(feedback));
      } else {
        setOutfitFeedback(cachedFeedback);
      }
    } catch {
      setOutfitFeedback(cachedFeedback);
    }
    const cachedLocks = JSON.parse(localStorage.getItem(userKey(LOCKS_KEY, user.id)) ?? "[]") as unknown;
    setLockedItemIds(Array.isArray(cachedLocks) ? cachedLocks.filter((id): id is string => typeof id === "string") : []);

    // Check if this is an actual user account switch
    const isActualUserSwitch = prevUserIdRef.current !== null && prevUserIdRef.current !== user.id;
    prevUserIdRef.current = user.id;

    if (isActualUserSwitch) {
      // Reset transient UI state on identity change
      setRender(null);
      rendersRef.current.clear();
      setOutfit(createOutfitHistory());
      setActiveItem(null);
      setCurrentLook(null);
      setRecommendedLooks([]);
      setLockedItemIds([]);
    } else {
      // Restore suggestions, current look, and equipped outfit across tab switches and reloads
      try {
        const byId = hydrationItems;
        const savedRecs = JSON.parse(localStorage.getItem(userKey(RECOMMENDED_KEY, user.id)) ?? "[]") as Look[];
        if (savedRecs.length > 0) {
          setRecommendedLooks(savedRecs.map((l) => ({
            ...l,
            items: l.items.map((i) => hydrateItemImage(i, byId)),
          })));
        }
        const savedLook = JSON.parse(localStorage.getItem(userKey(CURRENT_LOOK_KEY, user.id)) ?? "null") as Look | null;
        if (savedLook) {
          setCurrentLook({
            ...savedLook,
            items: savedLook.items.map((i) => hydrateItemImage(i, byId)),
          });
        }
        const savedEquipped = JSON.parse(localStorage.getItem(userKey(EQUIPPED_KEY, user.id)) ?? "[]") as Item[];
        if (savedEquipped.length > 0) {
          const hydrated = savedEquipped.map((i) => hydrateItemImage(i, byId));
          setOutfit(createOutfitHistory(hydrated));
          setActiveItem(hydrated[0] ?? null);
        }
      } catch {
        // ignore
      }
    }
  }, [user, catalog]);

  useEffect(() => {
    // One-time cleanup of legacy or unversioned keys that may consume localStorage quota
    try {
      const legacyKeys = ["thelook_recommended_looks", "thelook_current_look", "thelook_equipped"];
      for (const lk of legacyKeys) {
        localStorage.removeItem(lk);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    // Supabase + localStorage are external stores; hydrate from them on identity change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadFromDb();
  }, [user, loadFromDb]);

  useEffect(() => {
    if (!user || !avatarFeed.hydrated) return;
    const savedActiveId = localStorage.getItem(userKey(ACTIVE_AV_KEY, user.id));
    const chosen = avatars.find((avatar) => avatar.id === activeAvatarId)
      ?? avatars.find((avatar) => avatar.id === savedActiveId)
      ?? avatars[0]
      ?? null;
    // Avatar feed hydration is an external-store synchronization.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveAvatarId(chosen?.id ?? null);
    setCustomPhoto(chosen?.url ?? null);
  }, [activeAvatarId, avatarFeed.hydrated, avatars, user]);

  function addUserItem(itemOrItems: Item | Item[]) {
    const incoming = Array.isArray(itemOrItems) ? itemOrItems : [itemOrItems];
    if (!incoming.length) return;

    wardrobeFeed.mutate((prev) => [...incoming, ...prev.filter((item) => !incoming.some((next) => next.id === item.id))]);

    if (incoming.length === 1) {
      showToast(`Added "${incoming[0]!.title}" to your wardrobe`);
    } else {
      showToast(`Added ${incoming.length} pieces to your wardrobe`);
    }

    // Persist each item to Supabase Storage + wardrobe_items table
    if (user && !isGuest) {
      void (async () => {
        let failed = 0;
        for (const item of incoming) {
          if (!item.image || !item.image.startsWith("data:")) continue;
          try {
            const res = await fetch("/api/wardrobe/upload", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                imageBase64: item.image,
                itemId: item.id,
                // Already sent as imageBase64; twice could pass Vercel's 4.5 MB request limit.
                item: { ...item, image: undefined },
              }),
            });
            if (!res.ok) {
              failed++;
              continue;
            }
            const data = await res.json() as { signedUrl?: string; itemId?: string };
            if (data.signedUrl) {
              wardrobeFeed.mutate((prev) =>
                prev.map((existing) =>
                  existing.id === item.id
                    ? { ...existing, id: data.itemId ?? existing.id, image: data.signedUrl! }
                    : existing,
                ),
              );
            }
          } catch {
            failed++;
          }
        }
        if (failed > 0) {
          showToast(`Warning: ${failed} item(s) could not be synced to cloud storage`);
        }
      })();
    }
  }

  function removeUserItem(id: string) {
    wardrobeFeed.mutate((prev) => prev.filter((i) => i.id !== id));
    setOutfit((current) => mapOutfitHistory(current, (worn) => worn.filter((i) => i.id !== id)));
    if (activeItem?.id === id) setActiveItem(null);
    // Delete from DB + Storage in background
    fetch(`/api/wardrobe/${id}`, { method: "DELETE" }).catch(() => {});
  }

  function updateUserItemSlots(id: string, nextSlots: string[]) {
    if (!nextSlots.length) return;
    const primary = nextSlots[0]!;
    const hasOuter = nextSlots.includes("outerwear");
    const hasTop = nextSlots.includes("top");
    const hasInner = nextSlots.includes("innerwear");
    const hasUpper = hasOuter || hasTop || hasInner;
    const category = hasUpper
      ? "upper"
      : primary === "bottom" || primary === "dress" || primary === "shoe" || primary === "accessory"
        ? primary
        : "upper";
    const layer = hasUpper
      ? (hasOuter && (hasTop || hasInner) ? "mid" : hasOuter ? "outer" : "base")
      : null;

    const updatedItemStyles = userItems.find((item) => item.id === id)?.styles ?? [];
    wardrobeFeed.mutate((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        return {
          ...it,
          slot: primary,
          slots: nextSlots,
          category,
          layer,
        };
      }),
    );

    setOutfit((current) => mapOutfitHistory(current, (worn) => (
      worn.map((it) => (it.id === id ? { ...it, slot: primary, slots: nextSlots, category, layer } : it))
    )));
    // A new role can change how the pieces layer, so earlier renders no longer match.
    rendersRef.current.clear();

    showToast(`Updated roles: ${nextSlots.join(" · ")}`);
    fetch(`/api/wardrobe/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slots: nextSlots, category, layer, styles: updatedItemStyles }),
    }).catch(() => {});
  }

  async function handleSaveAvatarFromModal(url: string, isCutout: boolean) {
    const av: AvatarFeedItem = { id: crypto.randomUUID(), url, isCutout };
    avatarFeed.mutate((current) => [...current, av]);
    setActiveAvatarId(av.id);
    setCustomPhoto(url);
    if (user) {
      safeSetStorage(userKey(ACTIVE_AV_KEY, user.id), av.id);
    }
    setRender(null);
    showToast(isCutout ? "Cutout avatar saved" : "Photo avatar saved");

    if (!isGuest) {
      // Upload permanent-account avatars to private Storage in the background.
      fetch("/api/avatar/upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ imageBase64: url, avatarId: av.id, isCutout }),
      }).then((r) => r.json()).then((d: { storagePath?: string; signedUrl?: string; error?: string }) => {
        if (d.error) { showToast(`Avatar upload: ${d.error}`); return; }
        if (d.storagePath) {
          avatarFeed.mutate((current) => current.map((avatar) => (
            avatar.id === av.id
              ? { ...avatar, storagePath: d.storagePath, url: d.signedUrl ?? avatar.url, isCutout }
              : avatar
          )));
        }
      }).catch((e: unknown) => showToast(`Avatar upload failed: ${e instanceof Error ? e.message : String(e)}`));
    }
  }

  function selectAvatar(id: string) {
    const av = avatars.find((a) => a.id === id);
    if (!av) return;
    setActiveAvatarId(id);
    setCustomPhoto(av.url);
    setRender(null);
    if (user) {
      safeSetStorage(userKey(ACTIVE_AV_KEY, user.id), id);
    }
    showToast(`Switched to Avatar ${avatars.findIndex((a) => a.id === id) + 1}`);
  }

  async function removeAvatar(id: string) {
    const next = avatars.filter((a) => a.id !== id);
    avatarFeed.mutate(() => next);
    if (activeAvatarId === id) {
      const first = next[0] ?? null;
      setActiveAvatarId(first?.id ?? null);
      setCustomPhoto(first?.url ?? null);
      setRender(null);
      if (user) {
        safeSetStorage(userKey(ACTIVE_AV_KEY, user.id), first?.id ?? "");
      }
    }
    if (isGuest) {
      showToast("Avatar removed");
      return;
    }
    showToast("Deleting avatar from cloud storage…");
    try {
      const res = await fetch(`/api/avatar/${id}`, { method: "DELETE" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || `HTTP ${res.status}`);
      showToast("Avatar deleted from storage");
    } catch (err) {
      showToast(`Delete failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  function toggleEquip(item: Item) {
    sounds.selectWardrobeItem();
    setActiveItem(item);
    setRender(null);
    setEquipped((prev) => {
      const next = toggleGarment(prev, item);
      if (user) safeSetStorage(userKey(EQUIPPED_KEY, user.id), JSON.stringify(next.map(stripItemImages)));
      return next;
    });
  }

  /** Phone edits. A render already paid for comes back with its outfit, so a stray swipe loses nothing. */
  function showOutfit(next: OutfitHistory, active?: Item) {
    if (next === outfit) return;
    const items = next.present;
    setOutfit(next);
    setActiveItem((current) => active ?? items.find((item) => item.id === current?.id) ?? items[0] ?? null);
    setRender(rendersRef.current.get(renderKey(activeAvatarId, items)) ?? null);
    setTryOnError(null);
    if (user) safeSetStorage(userKey(EQUIPPED_KEY, user.id), JSON.stringify(items.map(stripItemImages)));
  }

  function togglePiece(item: Item) {
    sounds.selectWardrobeItem();
    const worn = equipped.some((entry) => entry.id === item.id);
    showOutfit(recordOutfit(outfit, toggleGarment(equipped, item)), worn ? undefined : item);
  }

  function swapPiece(current: Item, item: Item) {
    sounds.selectWardrobeItem();
    showOutfit(recordOutfit(outfit, swapGarment(equipped, current.id, item)), item);
  }

  /** Render links are signed for an hour, so a picture kept from earlier can stop loading. */
  function dropExpiredRender() {
    if (!render) return;
    for (const [key, entry] of rendersRef.current) {
      if (entry.image === render.image) rendersRef.current.delete(key);
    }
    setRender(null);
    setTryOnError("That preview has expired. Tap Show on me to render it again.");
  }

  function updatePreferences(next: StylePreferences) {
    if (!user) return;
    setPreferences(next);
    safeSetStorage(userKey(PREFS_KEY, user.id), JSON.stringify(next));
    // Persist to DB in background
    fetch("/api/preferences", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(next),
    }).catch(() => {});
  }

  function removeEquipped(item: Item) {
    setEquipped((prev) => {
      const next = prev.filter((i) => i.id !== item.id);
      if (user) safeSetStorage(userKey(EQUIPPED_KEY, user.id), JSON.stringify(next.map(stripItemImages)));
      return next;
    });
    if (activeItem?.id === item.id) setActiveItem(null);
  }

  function toggleItemLock(itemId: string) {
    setLockedItemIds((previous) => {
      const next = previous.includes(itemId) ? previous.filter((id) => id !== itemId) : [...previous, itemId];
      if (user) safeSetStorage(userKey(LOCKS_KEY, user.id), JSON.stringify(next));
      return next;
    });
  }

  function feedbackForLook(look: Look | null): OutfitFeedbackSignal | null {
    if (!look) return null;
    const signature = look.items.map((item) => item.id).sort().join("|");
    const event = [...outfitFeedback].reverse().find((entry) => [...entry.itemIds].sort().join("|") === signature);
    return event?.signal ?? null;
  }

  function recordLearningSignal(
    type: LearningEventType,
    itemIds: string[],
    roles: string[],
    hardValid: boolean,
  ) {
    if (!user || !itemIds.length || itemIds.length !== roles.length) return;
    void fetch("/api/learning-events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id: crypto.randomUUID(),
        type,
        itemIds,
        roles,
        hardValid,
        createdAt: Date.now(),
      }),
    });
  }

  function submitLookFeedback(signal: OutfitFeedbackSignal) {
    if (!currentLook || !user) return;
    const event: OutfitFeedbackEvent = {
      id: crypto.randomUUID(),
      itemIds: currentLook.items.map((item) => item.id),
      signal,
      createdAt: Date.now(),
    };
    const next = normalizeOutfitFeedback([...outfitFeedback, event]);
    setOutfitFeedback(next);
    safeSetStorage(userKey(FEEDBACK_KEY, user.id), JSON.stringify(next));
    void fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(event),
    });
    if (signal === "dislike") {
      recordLearningSignal(
        "not_my_style",
        currentLook.items.map((item) => item.id),
        currentLook.roles,
        true,
      );
    }
    showToast(signal === "like" ? "Saved — recommendations will learn from this look" : "Noted — similar combinations will rank lower");
  }

  function swapLookRole(role: string) {
    if (!currentLook) return;
    const anchors = currentLook.items.filter((_item, index) => currentLook.roles[index] !== role).map((item) => item.id);
    setLockedItemIds(anchors);
    if (user) safeSetStorage(userKey(LOCKS_KEY, user.id), JSON.stringify(anchors));
    void generateOutfit(anchors);
  }

  // Deterministic constructor creates grounded candidates; Gemini Vision critiques and reranks them.
  function resolveDefaultAnchors(anchorOverride?: string[]): string[] {
    return anchorOverride?.length
      ? anchorOverride
      : lockedItemIds.length
        ? lockedItemIds
        : equipped.length > 0
          ? equipped.map((i) => i.id)
          : activeItem
            ? [activeItem.id]
            : [catalog.find((item) => !["shoe", "accessory"].includes(item.category ?? item.slot))?.id].filter(Boolean) as string[];
  }

  function generateOutfit(anchorOverride?: string[]) {
    const anchorIds = resolveDefaultAnchors(anchorOverride);
    if (anchorIds.length === 0) return;
    if (locationPromptEnabled) {
      setWeatherModalError(null);
      setPendingGenerateAnchors(anchorIds);
      return;
    }
    void executeGenerateOutfit(anchorIds, preferences.weather ?? null);
  }

  async function handleUseCurrentLocationAndGenerate() {
    const anchorIds = pendingGenerateAnchors ?? resolveDefaultAnchors();
    if (!anchorIds.length) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setWeatherModalError("Browser geolocation is not supported. Enter your city below instead.");
      return;
    }
    setWeatherLoading(true);
    setWeatherModalError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch("/api/weather", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
          });
          const wx = await res.json() as WeatherContext & { error?: string };
          if (!res.ok || wx.error) {
            throw new Error(wx.error ?? "Could not fetch weather for your coordinates.");
          }
          const nextPrefs: StylePreferences = { ...preferences, weather: wx };
          setPreferences(nextPrefs);
          if (user) safeSetStorage(userKey(PREFS_KEY, user.id), JSON.stringify(nextPrefs));
          setPendingGenerateAnchors(null);
          showToast(`📍 ${wx.location} · ${wx.tempCurrent ?? `${wx.tempMin}–${wx.tempMax}`}°C, ${wx.condition}`);
          await executeGenerateOutfit(anchorIds, wx);
        } catch (err) {
          setWeatherModalError(err instanceof Error ? err.message : "Failed to load weather.");
        } finally {
          setWeatherLoading(false);
        }
      },
      (geoErr) => {
        setWeatherLoading(false);
        setWeatherModalError(
          geoErr.code === 1
            ? "Location permission denied by browser. Please allow location access or enter your city below."
            : "Could not detect GPS location. Enter your city name below.",
        );
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  async function handleUseCityAndGenerate() {
    const city = manualCityInput.trim();
    if (!city) {
      setWeatherModalError("Please enter a city name (e.g. Istanbul, London).");
      return;
    }
    const anchorIds = pendingGenerateAnchors ?? resolveDefaultAnchors();
    if (!anchorIds.length) return;
    setWeatherLoading(true);
    setWeatherModalError(null);
    try {
      const res = await fetch("/api/weather", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ location: city }),
      });
      const wx = await res.json() as WeatherContext & { error?: string };
      if (!res.ok || wx.error) {
        throw new Error(wx.error ?? `Could not find weather for "${city}".`);
      }
      const nextPrefs: StylePreferences = { ...preferences, weather: wx };
      setPreferences(nextPrefs);
      if (user) safeSetStorage(userKey(PREFS_KEY, user.id), JSON.stringify(nextPrefs));
      setPendingGenerateAnchors(null);
      showToast(`📍 ${wx.location} · ${wx.tempCurrent ?? `${wx.tempMin}–${wx.tempMax}`}°C, ${wx.condition}`);
      await executeGenerateOutfit(anchorIds, wx);
    } catch (err) {
      setWeatherModalError(err instanceof Error ? err.message : "Could not load city weather.");
    } finally {
      setWeatherLoading(false);
    }
  }

  async function executeGenerateOutfit(anchorIds: string[], weatherOverride?: WeatherContext | null) {
    if (anchorIds.length === 0) return;
    const effectivePreferences: StylePreferences = {
      ...preferences,
      weather: weatherOverride !== undefined ? weatherOverride : preferences.weather ?? null,
    };
    setIsGenerating(true);
    setGenerateError(null);
    setStylistSource(null);
    setStylistWarning(null);

    try {
      const seed = Date.now() + generationSeedRef.current++;
      const wardrobeItems = userItems.map(stripItemImages);
      const res = await fetch("/api/recommend", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          anchors: anchorIds,
          wardrobeItems,
          recentlyUsedItemIds,
          seed,
          preferences: effectivePreferences,
          feedback: outfitFeedback,
        }),
      });
      const data = await res.json() as {
        error?: string;
        looks?: Look[];
        usedAnchorIds?: string[];
        releasedAnchorIds?: string[];
        relaxed?: boolean;
      };
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      let looks: Look[] = data.looks ?? [];
      if (!looks.length) throw new Error("Your wardrobe needs at least one compatible top or dress and a matching bottom.");

      const effectiveAnchorIds = Array.isArray(data.usedAnchorIds) ? data.usedAnchorIds : anchorIds;
      const releasedAnchorIds = Array.isArray(data.releasedAnchorIds) ? data.releasedAnchorIds : [];
      const availableItems = new Map([...catalog, ...userItems].map((item) => [item.id, item]));
      const releasedTitles = releasedAnchorIds.map((id) => availableItems.get(id)?.title).filter((title): title is string => Boolean(title));
      const recoveryWarning = data.relaxed && releasedAnchorIds.length
        ? `Generated compatible outfits after releasing ${releasedTitles.length ? releasedTitles.join(", ") : `${releasedAnchorIds.length} conflicting selection${releasedAnchorIds.length === 1 ? "" : "s"}`}.`
        : null;

      const stylist = await fetch("/api/stylist/rerank", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          candidates: looks,
          wardrobeItems,
          anchors: effectiveAnchorIds,
          recentlyUsedItemIds,
          seed,
          preferences: effectivePreferences,
          feedback: outfitFeedback,
        }),
      });
      const styled = await stylist.json() as { looks?: Look[]; source?: string; warning?: string };
      if (stylist.ok && Array.isArray(styled.looks) && styled.looks.length) looks = styled.looks;
      looks = looks.map((look) => ({ ...look, items: look.items.map((item) => hydrateItemImage(item, availableItems)) }));
      const source = styled.source === "gemini" ? "gemini" : "deterministic";
      setStylistSource(source);
      const combinedWarning = [recoveryWarning, styled.warning].filter(Boolean).join(" ");
      if (combinedWarning) setStylistWarning(combinedWarning);

      const top = looks[0]!;
      const recs = looks.slice(0, 3);
      setRecommendedLooks(recs);
      setCurrentLook(top);
      setEquipped(top.items);
      setRender(null);
      setActiveItem(top.items[0] ?? null);

      const anchorSet = new Set(effectiveAnchorIds);
      const newlyUsed = recs.flatMap((l) => l.items.map((it) => it.id)).filter((id) => !anchorSet.has(id));
      setRecentlyUsedItemIds((prev) => [...new Set([...newlyUsed, ...prev])].slice(0, 14));

      if (user) {
        safeSetStorage(userKey(RECOMMENDED_KEY, user.id), JSON.stringify(recs.map(stripLookImages)));
        safeSetStorage(userKey(CURRENT_LOOK_KEY, user.id), JSON.stringify(stripLookImages(top)));
        safeSetStorage(userKey(EQUIPPED_KEY, user.id), JSON.stringify(top.items.map(stripItemImages)));
      }

      const modeLabel = top.stylistVerdict === "strong"
        ? "Strong match"
        : top.selectionMode === "safe"
          ? "Safe choice"
          : top.selectionMode === "expressive"
            ? "Expressive choice"
            : "Balanced choice";
      showToast(
        recoveryWarning
          ? recoveryWarning
          : styled.warning
            ? `AI visual judge unavailable — deterministic engine ranked ${Math.min(3, looks.length)} looks`
            : `${source === "gemini" ? "Gemini stylist" : "Outfit engine"} ranked ${Math.min(3, looks.length)} looks · ${modeLabel}`,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setGenerateError(msg);
      showToast(`Generate failed: ${msg}`);
    } finally {
      setIsGenerating(false);
    }
  }

  // POST /api/tryon-look { photoBase64, itemIds } — renders the WHOLE outfit
  // (collage the uppers + chain the bottom), not a single garment.
  function chooseRecommendedLook(look: Look) {
    sounds.selectWardrobeItem();
    setCurrentLook(look);
    setEquipped(look.items);
    setActiveItem(look.items[0] ?? null);
    setRender(null);
    if (user) {
      safeSetStorage(userKey(CURRENT_LOOK_KEY, user.id), JSON.stringify(stripLookImages(look)));
      safeSetStorage(userKey(EQUIPPED_KEY, user.id), JSON.stringify(look.items.map(stripItemImages)));
    }
    showToast(`${look.stylistTitle ?? look.formula} selected`);
  }

  function clearSuggestions() {
    setRecommendedLooks([]);
    setCurrentLook(null);
    setStylistSource(null);
    setStylistWarning(null);
    if (user) {
      safeSetStorage(userKey(RECOMMENDED_KEY, user.id), "[]");
      safeSetStorage(userKey(CURRENT_LOOK_KEY, user.id), "null");
    }
    showToast("Outfit suggestions cleared");
  }

  function clearAllEquipped() {
    setEquipped([]);
    setActiveItem(null);
    setCurrentLook(null);
    setRecommendedLooks([]);
    setStylistSource(null);
    setStylistWarning(null);
    setRender(null);
    if (user) {
      safeSetStorage(userKey(EQUIPPED_KEY, user.id), "[]");
      safeSetStorage(userKey(CURRENT_LOOK_KEY, user.id), "null");
      safeSetStorage(userKey(RECOMMENDED_KEY, user.id), "[]");
    }
    showToast("Cleared outfit & suggestions");
  }

  // Style Assistant picked a complete outfit: replace the tray with it. Rendering
  // stays manual — the user presses Show On Me (no automatic credit spend).
  function onChatEquip(items: Item[]) {
    if (!items.length) return;
    sounds.selectWardrobeItem();
    setCurrentLook(null);
    setEquipped(items);
    setActiveItem(items[0] ?? null);
    setRender(null);
    if (user) {
      safeSetStorage(userKey(EQUIPPED_KEY, user.id), JSON.stringify(items.map(stripItemImages)));
    }
    showToast(`Equipped ${items.length} piece${items.length === 1 ? "" : "s"} from the Style Assistant`);
  }

  async function renderLook(photo: string, items: Item[]) {
    sounds.beginTryOn();
    setIsTryOnLoading(true);
    setTryOnError(null);
    setRender(null);

    try {
      // Strip the image blob from catalog items (route reads them from disk).
      // Keep image only for user-uploaded items (source === "user") so the
      // server can render them without a file on disk.
      const itemsPayload = items.map((i) => (
        i.source === "user" ? i : { ...i, image: undefined }
      ));
      const res = await fetch("/api/tryon-look", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          photoBase64: photo,
          avatarId: activeAvatarId,
          itemIds: items.map((i) => i.id),
          items: itemsPayload,
        }),
      });
      const data = await res.json() as {
        error?: string;
        renderPath?: string;
        resultUrl?: string;
        mock?: boolean;
        renderedItemIds?: string[];
        layerWarning?: string | null;
      };
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      const expectedRenderableIds = items
        .filter((item) => !["shoe", "accessory"].includes(item.category ?? item.slot))
        .map((item) => item.id);
      if (Array.isArray(data.renderedItemIds)) {
        const renderedIds = new Set(data.renderedItemIds);
        const missing = expectedRenderableIds.filter((id) => !renderedIds.has(id));
        if (missing.length) throw new Error(`Try-on pipeline omitted ${missing.length} selected garment${missing.length === 1 ? "" : "s"}.`);
      }

      if (typeof data.resultUrl !== "string" || !data.resultUrl) throw new Error("Try-on pipeline returned no result image.");
      const next: Render = {
        image: data.resultUrl,
        path: typeof data.renderPath === "string" ? data.renderPath : null,
        mock: Boolean(data.mock),
        items,
      };
      rendersRef.current.set(renderKey(activeAvatarId, items), next);
      setRender(next);
      sounds.finishTryOn(true);
      showToast(data.layerWarning ?? (data.mock ? "Mock preview ready" : "Try-on render complete!"));
    } catch (e) {
      sounds.finishTryOn(false);
      const msg = e instanceof Error ? e.message : String(e);
      setTryOnError(msg);
      showToast(`Try-on failed: ${msg}`);
    } finally {
      setIsTryOnLoading(false);
    }
  }

  async function runTryOn() {
    if (!isVerifiedAccount) {
      showToast("Sign in with a verified account to use Show on me");
      setAccountOpen(true);
      return;
    }
    if (!customPhoto) { showToast("Upload your photo first"); return; }
    const items = equipped.length ? equipped : currentLook?.items ?? [];
    if (!items.length) { showToast("Build or generate a look first"); return; }
    await renderLook(customPhoto, items);
  }

  function addToBag() {
    if (equipped.length === 0) return;
    setCart((prev) => [...prev, ...equipped]);
    setBagOpen(true);
    showToast(`${equipped.length} item${equipped.length !== 1 ? "s" : ""} added to bag`);
  }

  function removeFromBag(id: string) {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.id === id);
      if (idx === -1) return prev;
      return [...prev.slice(0, idx), ...prev.slice(idx + 1)];
    });
  }

  // ---- lookbook: save/review outfits, persisted ----
  /** The rendered outfit on the stage as a Look, or null when nothing has been rendered. */
  function renderedLook(): SavedLookFeedItem | null {
    if (!render) return null;
    const { image, items, path } = render;
    // The stylist's title and roles only describe the outfit it suggested, not a later mix.
    const styled = currentLook && renderKey(null, currentLook.items) === renderKey(null, items) ? currentLook : null;
    return {
      id: crypto.randomUUID(),
      image,
      renderPath: path,
      previewPath: null,
      outfitDocumentId: null,
      origin: "generated",
      formula: styled?.formula ?? "custom",
      stylistTitle: styled?.stylistTitle ?? null,
      cohesion: styled?.cohesion ?? null,
      items,
      roles: items.map((item) => styled?.roles[styled.items.findIndex((entry) => entry.id === item.id)] ?? item.slot),
      hardValid: true,
      createdAt: Date.now(),
    };
  }

  function shareLook() {
    const look = renderedLook();
    if (look) onShareLook?.(look);
    else showToast("Render a look first");
  }

  function saveLook() {
    const look = renderedLook();
    if (!look) { showToast("Render a look first"); return; }
    savedLooksFeed.mutate((current) => [look, ...current.filter((entry) => entry.id !== look.id)]);
    showToast("Saved to your lookbook");
    void (async () => {
      try {
        const response = await fetch("/api/looks", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            id: look.id,
            renderPath: look.renderPath,
            formula: look.formula,
            stylistTitle: look.stylistTitle ?? undefined,
            cohesion: look.cohesion ?? undefined,
            reason: look.stylistTitle ? currentLook?.aiReason : undefined,
            items: look.items.map(stripItemImages),
            roles: look.roles,
          }),
        });
        const body = await response.json().catch(() => ({})) as { error?: string; renderPath?: string | null };
        if (!response.ok) throw new Error(body.error ?? `Save failed (${response.status}).`);
        if (body.renderPath && body.renderPath !== look.renderPath) {
          savedLooksFeed.mutate((current) => current.map((entry) => entry.id === look.id ? { ...entry, renderPath: body.renderPath ?? null } : entry));
        }
      } catch (error) {
        savedLooksFeed.mutate((current) => current.filter((entry) => entry.id !== look.id));
        showToast(`Could not save look: ${error instanceof Error ? error.message : String(error)}`);
      }
    })();
  }
  function removeLook(id: string) {
    const removed = savedLooksFeed.looks.find((look) => look.id === id);
    const removedIndex = savedLooksFeed.looks.findIndex((look) => look.id === id);
    savedLooksFeed.mutate((current) => current.filter((look) => look.id !== id));
    void (async () => {
      try {
        const response = await fetch(`/api/looks/${id}`, { method: "DELETE" });
        const body = await response.json().catch(() => ({})) as { error?: string };
        if (!response.ok) throw new Error(body.error ?? `Delete failed (${response.status}).`);
        await savedLooksFeed.refresh();
      } catch (error) {
        if (removed) {
          savedLooksFeed.mutate((current) => {
            if (current.some((look) => look.id === id)) return current;
            const next = [...current];
            next.splice(Math.max(0, removedIndex), 0, removed);
            return next;
          });
        }
        showToast(`Could not delete look: ${error instanceof Error ? error.message : String(error)}`);
      }
    })();
  }
  function wearSavedLook(look: SavedLook) {
    if (!look.items.length) return;
    setEquipped(look.items);
    setActiveItem(look.items[0] ?? null);
    setCurrentLook(null);
    setRender(null);
    setLookbookOpen(false);
    if (user) safeSetStorage(userKey(EQUIPPED_KEY, user.id), JSON.stringify(look.items.map(stripItemImages)));
    recordLearningSignal(
      "worn",
      look.items.map((item) => item.id),
      look.roles?.length === look.items.length ? look.roles : look.items.map((item) => item.slot),
      look.hardValid ?? true,
    );
    showToast("Look equipped — recommendations will learn from it");
  }
  async function exportCurrentWebP() {
    if (!render) return;
    setIsExporting(true);
    try {
      const blob = await imageToWebPBlob(render.image);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `thelook-fitting-${new Date().toISOString().slice(0, 10)}.webp`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("Fitting Room WebP exported.");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "WebP export failed.");
    } finally {
      setIsExporting(false);
    }
  }

  useImperativeHandle(ref, () => ({ exportWebP: exportCurrentWebP, wearSavedLook }));

  useEffect(() => {
    onExportAvailabilityChange?.(Boolean(render), isExporting);
  }, [isExporting, onExportAvailabilityChange, render]);

  function openCurrentLook() {
    if (render) setDetailLook({ image: render.image, items: render.items, label: "Your Look" });
  }
  function cycleAvatar(dir: 1 | -1) {
    if (avatars.length < 2) return;
    const i = avatars.findIndex((a) => a.id === activeAvatarId);
    selectAvatar(avatars[(i + dir + avatars.length) % avatars.length]!.id);
  }

  useBackDismiss(isPhone && addModal !== null, () => setAddModal(null));
  useBackDismiss(isPhone && avatarUploadOpen, () => setAvatarUploadOpen(false));
  useBackDismiss(isPhone && chatOpen, () => setChatOpen(false));
  useBackDismiss(isPhone && pendingGenerateAnchors !== null, () => setPendingGenerateAnchors(null));
  useBackDismiss(isPhone && bagOpen, () => setBagOpen(false));
  useBackDismiss(isPhone && detailLook !== null, () => setDetailLook(null));
  useBackDismiss(isPhone && accountOpen, () => setAccountOpen(false));

  const avatarControls: AvatarControls = {
    avatars,
    activeAvatarId,
    onSelectAvatar: selectAvatar,
    onRemoveAvatar: removeAvatar,
    hasMoreAvatars: !isGuest && avatarFeed.hasMore,
    isLoadingMoreAvatars: avatarFeed.loadingMore,
    onLoadMoreAvatars: () => { void avatarFeed.loadMore(); },
    onOpenUploadModal: () => setAvatarUploadOpen(true),
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#1A1A1A] antialiased max-md:h-full max-md:min-h-0">
      {isPhone ? (
        <FittingRoomMobile
          photo={customPhoto}
          photoLoading={!avatarFeed.hydrated || (avatarFeed.loading && !avatars.length)}
          avatarControls={avatarControls}
          render={render}
          onRenderExpired={dropExpiredRender}
          onOpenLook={openCurrentLook}
          isTryOnLoading={isTryOnLoading}
          tryOnError={tryOnError}
          onTryOn={runTryOn}
          onSaveLook={saveLook}
          onShareLook={onShareLook && shareLook}
          equipped={equipped}
          activeItem={activeItem}
          onActivate={setActiveItem}
          onTogglePiece={togglePiece}
          onSwapPiece={swapPiece}
          onUndo={outfit.past.length ? () => showOutfit(undoOutfit(outfit)) : undefined}
          onRedo={outfit.future.length ? () => showOutfit(redoOutfit(outfit)) : undefined}
          onClearAll={clearAllEquipped}
          onAddToBag={addToBag}
          lockedItemIds={lockedItemIds}
          onToggleLock={toggleItemLock}
          catalog={catalog}
          wardrobeFeed={wardrobeFeed}
          onAddPiece={setAddModal}
          onRemoveUserItem={removeUserItem}
          onUpdateUserItemSlots={updateUserItemSlots}
          preferences={preferences}
          onPreferencesChange={updatePreferences}
          currentLook={currentLook}
          recommendedLooks={recommendedLooks}
          isGenerating={isGenerating}
          generateError={generateError}
          onGenerate={generateOutfit}
          stylistSource={stylistSource}
          stylistWarning={stylistWarning}
          onSelectLook={chooseRecommendedLook}
          onEditInStudio={onEditInStudio}
          onClearSuggestions={clearSuggestions}
          feedbackSignal={feedbackForLook(currentLook)}
          onFeedback={submitLookFeedback}
          onSwapRole={swapLookRole}
          onAskStylist={() => setChatOpen(true)}
          onNotice={showToast}
        />
      ) : (
      // max-md:hidden covers the first paint on a phone, before the client knows its width.
      <main className="mx-auto max-w-[1440px] px-6 py-6 space-y-6 max-md:hidden">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_380px]">
          <AvatarStage
            activeItem={activeItem}
            customPhoto={customPhoto}
            result={render?.image ?? null}
            isMock={render?.mock ?? false}
            isLoading={isTryOnLoading}
            error={tryOnError}
            {...avatarControls}
            onTryOn={runTryOn}
            onPrevAvatar={() => cycleAvatar(-1)}
            onNextAvatar={() => cycleAvatar(1)}
            onSaveLook={saveLook}
            onOpenLook={openCurrentLook}
            onShareLook={onShareLook && shareLook}
          />
          <WearingPanel
            equipped={equipped}
            currentLook={currentLook}
            isGenerating={isGenerating}
            generateError={generateError}
            onGenerate={generateOutfit}
            onRemove={removeEquipped}
            onAddToBag={addToBag}
            preferences={preferences}
            onPreferencesChange={updatePreferences}
            stylistSource={stylistSource}
            stylistWarning={stylistWarning}
            recommendedLooks={recommendedLooks}
            onSelectLook={chooseRecommendedLook}
            onEditInStudio={onEditInStudio}
            onClearSuggestions={clearSuggestions}
            onClearAll={clearAllEquipped}
            feedbackSignal={feedbackForLook(currentLook)}
            lockedItemIds={lockedItemIds}
            onFeedback={submitLookFeedback}
            onToggleLock={toggleItemLock}
            onSwapRole={swapLookRole}
          />
        </div>
        <WardrobeCatalog
          catalog={catalog}
          userItems={userItems}
          equipped={equipped}
          activeId={activeItem?.id ?? null}
          onToggle={toggleEquip}
          onAdd={(row) => setAddModal(row)}
          onRemoveUserItem={removeUserItem}
          onUpdateUserItemSlots={updateUserItemSlots}
          hasMore={wardrobeFeed.hasMore}
          loadingMore={wardrobeFeed.loadingMore}
          onLoadMore={wardrobeFeed.loadMore}
        />
      </main>
      )}
      <AddItemModal
        open={addModal !== null}
        category={addModal ?? "tops"}
        onClose={() => setAddModal(null)}
        onSave={addUserItem}
      />
      <AvatarUploadModal
        open={avatarUploadOpen}
        onClose={() => setAvatarUploadOpen(false)}
        onSaveAvatar={handleSaveAvatarFromModal}
      />
      <ChatDrawer
        open={chatOpen}
        onOpenChange={setChatOpen}
        userItems={userItems}
        catalogItems={catalog}
        userWeather={preferences.weather ?? null}
        onEquip={onChatEquip}
      />
      {pendingGenerateAnchors && (
        <div role="dialog" aria-modal="true" aria-label="Location and weather" className="touch-targets fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-[#E8E3DB] bg-white p-6 shadow-2xl space-y-4 max-md:max-h-full max-md:overflow-y-auto max-md:p-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EDE5D8] text-lg">📍</span>
                <div>
                  <h3 className="text-base font-semibold text-[#1A1A1A]">Use Location &amp; Live Weather?</h3>
                  <p className="text-xs text-[#8A8480]">
                    Open your location so we can match fabrics and layers to today&apos;s forecast.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingGenerateAnchors(null)}
                aria-label="Close"
                className="rounded-full p-1 text-[#8A8480] hover:bg-[#F7F5F0] hover:text-[#1A1A1A] max-md:shrink-0"
              >
                ✕
              </button>
            </div>

            {preferences.weather && (
              <div className="flex items-center justify-between rounded-2xl border border-[#D9C6A8] bg-[#FBF8F1] px-3.5 py-2.5 text-xs">
                <div>
                  <p className="font-semibold text-[#1A1A1A]">Current saved weather: {preferences.weather.location}</p>
                  <p className="text-[#735F43]">
                    {preferences.weather.tempCurrent ?? `${preferences.weather.tempMin}–${preferences.weather.tempMax}`}°C · {preferences.weather.condition}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const anchors = pendingGenerateAnchors;
                    setPendingGenerateAnchors(null);
                    void executeGenerateOutfit(anchors, preferences.weather);
                  }}
                  className="rounded-xl bg-[#1A1A1A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#333] max-md:shrink-0"
                >
                  Use this
                </button>
              </div>
            )}

            {weatherModalError && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {weatherModalError}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleUseCurrentLocationAndGenerate()}
              disabled={weatherLoading}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1A1A1A] px-4 py-3 text-xs font-semibold text-white shadow-sm transition hover:bg-[#333] active:scale-[0.99] disabled:opacity-50"
            >
              {weatherLoading ? (
                <>
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  Checking location &amp; live forecast…
                </>
              ) : (
                <>
                  <span>📍</span>
                  Open My Location &amp; Generate Outfit
                </>
              )}
            </button>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={manualCityInput}
                onChange={(e) => setManualCityInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleUseCityAndGenerate();
                  }
                }}
                placeholder="Or type a city (e.g. Istanbul, London)…"
                aria-label="City"
                enterKeyHint="go"
                className="min-w-0 flex-1 rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] px-3 py-2 text-xs text-[#1A1A1A] placeholder-[#8A8480] outline-none focus:border-[#C4A882]"
              />
              <button
                type="button"
                onClick={() => void handleUseCityAndGenerate()}
                disabled={weatherLoading || !manualCityInput.trim()}
                className="rounded-xl border border-[#E8E3DB] bg-white px-3 py-2 text-xs font-semibold text-[#1A1A1A] transition hover:border-[#C4A882] disabled:opacity-40"
              >
                Use City
              </button>
            </div>

            <div className="flex items-center justify-between border-t border-[#E8E3DB] pt-3">
              <label className="flex items-center gap-2 text-[11px] text-[#8A8480] cursor-pointer max-md:min-h-11 max-md:text-xs">
                <input
                  type="checkbox"
                  checked={locationPromptEnabled}
                  onChange={(e) => toggleLocationPrompt(e.target.checked)}
                  className="rounded border-[#E8E3DB] accent-[#1A1A1A]"
                />
                Ask every time I generate (can change in Settings)
              </label>
              <button
                type="button"
                onClick={() => {
                  const anchors = pendingGenerateAnchors;
                  setPendingGenerateAnchors(null);
                  void executeGenerateOutfit(anchors, null);
                }}
                disabled={weatherLoading}
                className="text-xs font-semibold text-[#8A8480] hover:text-[#1A1A1A] max-md:min-h-11 max-md:shrink-0 max-md:pl-3"
              >
                Skip weather →
              </button>
            </div>
          </div>
        </div>
      )}
      {accountOpen && <AuthDialog open onClose={() => setAccountOpen(false)} />}
      <BagDrawer
        open={bagOpen}
        items={cart}
        onClose={() => setBagOpen(false)}
        onRemove={removeFromBag}
        onClear={() => setCart([])}
      />
      <Lookbook
        open={lookbookOpen}
        looks={savedLooks}
        onClose={() => setLookbookOpen(false)}
        onOpen={(l) => { setLookbookOpen(false); setDetailLook({ image: l.image, items: l.items, label: "Saved Look" }); }}
        onWear={wearSavedLook}
        onRemove={removeLook}
        hasMore={savedLooksFeed.hasMore}
        loadingMore={savedLooksFeed.loadingMore}
        onLoadMore={savedLooksFeed.loadMore}
      />
      {detailLook && <LookDetail look={detailLook} onClose={() => setDetailLook(null)} />}
      {/* The live region outlives each message; one inserted together with its text is often not announced. */}
      <div role="status" className="pointer-events-none fixed bottom-6 right-6 z-50 max-md:inset-x-4 max-md:bottom-auto max-md:top-[calc(4rem+env(safe-area-inset-top))] max-md:flex max-md:justify-center">
        {toast && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl bg-[#1A1A1A] px-4 py-3 text-sm text-white shadow-xl">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#C4A882]" />
            {toast}
          </div>
        )}
      </div>
    </div>
  );
});

export default FittingRoom;

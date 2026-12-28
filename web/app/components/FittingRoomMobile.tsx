"use client";
/* eslint-disable @next/next/no-img-element -- wardrobe thumbnails include runtime-signed private URLs */

import { useMemo, useState, type ReactNode } from "react";
import {
  Bookmark,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Eraser,
  Layers,
  Lock,
  LockOpen,
  MapPin,
  MessageCircle,
  Redo2,
  Shirt,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  ThumbsDown,
  Trash2,
  Undo2,
  WandSparkles,
  X,
} from "lucide-react";
import { useBackDismiss } from "@/app/hooks/useBackDismiss";
import { useDemoHidden } from "@/app/hooks/useDemoHidden";
import type { useWardrobeFeed } from "@/app/hooks/useWardrobeFeed";
import {
  STYLE_CHOICES,
  closedLayerIn,
  isRenderable,
  lookQualityBadge,
  lookTitle,
  roleLabelFor,
  stylistSourceLabel,
  weatherRange,
} from "@/lib/look-labels";
import type { OutfitFeedbackSignal } from "@/lib/outfit-feedback";
import { sameOutfit } from "@/lib/outfit-history";
import type { Item, Look, StylePreferences } from "@/lib/recommend";
import { adjacentGarment, primaryCategoryLabel } from "@/lib/wardrobe-groups";
import type { RowKey } from "./AddItemModal";
import AvatarSettingsModal, { type AvatarControls } from "./AvatarSettingsModal";
import type { Render } from "./FittingRoom";
import FittingStageMobile from "./FittingStageMobile";
import { ManageDrawer } from "./WardrobeCatalog";
import ActionPill, { PillButton, PillDivider } from "./mobile/ActionPill";
import ActionTile from "./mobile/ActionTile";
import MobileWorkspace, { useMobileSheet } from "./mobile/MobileWorkspace";
import WardrobeStrip, { CategoryChips, useWardrobeBrowser } from "./mobile/WardrobeStrip";

type OutfitProps = {
  equipped: Item[];
  activeItem: Item | null;
  currentLook: Look | null;
  lockedItemIds: string[];
  onActivate: (item: Item) => void;
  onToggleLock: (id: string) => void;
  onTogglePiece: (item: Item) => void;
  onClearAll: () => void;
  onAddToBag: () => void;
};

type StyleProps = {
  preferences: StylePreferences;
  onPreferencesChange: (next: StylePreferences) => void;
  currentLook: Look | null;
  recommendedLooks: Look[];
  isGenerating: boolean;
  generateError: string | null;
  onGenerate: () => void;
  stylistSource: "gemini" | "deterministic" | null;
  stylistWarning: string | null;
  onSelectLook: (look: Look) => void;
  onEditInStudio: (look: Look) => void;
  onClearSuggestions: () => void;
  feedbackSignal: OutfitFeedbackSignal | null;
  onFeedback: (signal: OutfitFeedbackSignal) => void;
  onSwapRole: (role: string) => void;
  onAskStylist: () => void;
};

type Props = OutfitProps & StyleProps & {
  photo: string | null;
  photoLoading: boolean;
  avatarControls: AvatarControls;
  render: Render | null;
  onRenderExpired: () => void;
  onOpenLook: () => void;
  isTryOnLoading: boolean;
  tryOnError: string | null;
  onTryOn: () => void;
  onSaveLook: () => void;
  onShareLook?: () => void;
  onSwapPiece: (current: Item, next: Item) => void;
  /** Undefined when there is nothing to undo or redo. */
  onUndo?: () => void;
  onRedo?: () => void;
  catalog: Item[];
  wardrobeFeed: ReturnType<typeof useWardrobeFeed>;
  onAddPiece: (mode: RowKey) => void;
  onRemoveUserItem: (id: string) => void;
  onUpdateUserItemSlots: (id: string, slots: string[]) => void;
  onNotice: (message: string) => void;
};

function Disclosure({ title, summary, children }: { title: string; summary?: string; children: ReactNode }) {
  return (
    <details className="group rounded-2xl border border-[#E8E3DB]">
      <summary className="flex min-h-12 cursor-pointer touch-manipulation list-none items-center gap-2 px-4 text-xs font-semibold text-[#3F3932] [&::-webkit-details-marker]:hidden">
        {title}
        {summary && <span className="min-w-0 flex-1 truncate text-right font-normal text-[#6B645C]">{summary}</span>}
        <ChevronDown aria-hidden="true" className="ml-auto h-4 w-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="space-y-3 px-4 pb-4">{children}</div>
    </details>
  );
}

function OutfitLayers({ equipped, activeItem, currentLook, lockedItemIds, busy, onActivate, onToggleLock, onTogglePiece, onClearAll, onAddToBag }: OutfitProps & { busy: boolean }) {
  const renderables = equipped.filter(isRenderable);
  const accents = equipped.filter((item) => !isRenderable(item));
  const closedLayer = closedLayerIn(renderables);

  if (!equipped.length) {
    return <p className="mx-4 rounded-2xl bg-[#F7F5F0] px-4 py-3 text-xs leading-5 text-[#5F574D]">Nothing on yet. Add pieces from Wardrobe, or let Style build an outfit.</p>;
  }

  const row = (item: Item) => {
    const active = item.id === activeItem?.id;
    const locked = lockedItemIds.includes(item.id);
    return (
      <li key={item.id} className={`flex items-center gap-1 rounded-2xl border p-1.5 ${active ? "border-[#A88D67] bg-[#F4EDE3]" : "border-[#E8E3DB]"}`}>
        <button type="button" aria-pressed={active} onClick={() => onActivate(item)} className="flex min-w-0 flex-1 touch-manipulation items-center gap-3 text-left">
          <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#F7F5F0] p-1">
            {item.image ? <img src={item.image} alt="" className="h-full w-full object-contain" /> : <Shirt aria-hidden="true" className="h-5 w-5 text-[#A88D67]" />}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-[#1A1A1A]">{item.title}</span>
            <span className="block truncate text-xs capitalize text-[#6B645C]">{roleLabelFor(item, currentLook)} · {item.palette} · {item.fit ?? "regular"} fit</span>
          </span>
        </button>
        <button
          type="button"
          aria-pressed={locked}
          aria-label={`Keep ${item.title} in the next generated outfit`}
          onClick={() => onToggleLock(item.id)}
          className={`grid h-11 w-11 shrink-0 touch-manipulation place-items-center rounded-full ${locked ? "bg-[#1A1A1A] text-white" : "text-[#6B645C] active:bg-[#EDE5D8]"}`}
        >
          {locked ? <Lock aria-hidden="true" className="h-4.5 w-4.5" /> : <LockOpen aria-hidden="true" className="h-4.5 w-4.5" />}
        </button>
        <button
          type="button"
          aria-label={`Take off ${item.title}`}
          disabled={busy}
          onClick={() => onTogglePiece(item)}
          className="grid h-11 w-11 shrink-0 touch-manipulation place-items-center rounded-full text-[#9B4B40] active:bg-[#F6E9E6] disabled:opacity-40"
        >
          <Trash2 aria-hidden="true" className="h-4.5 w-4.5" />
        </button>
      </li>
    );
  };

  return (
    <div className="space-y-4 px-4 pb-6 pt-1">
      {renderables.length > 0 && <ul aria-label="Shown on your photo" className="space-y-2">{renderables.map(row)}</ul>}
      {closedLayer && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-800">
          <span className="font-semibold">{closedLayer.title}</span> is a closed layer, so it may hide part of the shirt underneath.
        </p>
      )}
      {accents.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-semibold text-[#3F3932]">Shoes and accessories <span className="font-normal text-[#6B645C]">· not shown on the photo</span></h3>
          <ul className="space-y-2">{accents.map(row)}</ul>
        </section>
      )}
      <div className="grid grid-cols-2 gap-2">
        <ActionTile label={`Add ${equipped.length} to bag`} icon={ShoppingBag} onClick={onAddToBag} />
        <ActionTile label="Clear outfit" icon={Eraser} danger disabled={busy} onClick={onClearAll} />
      </div>
    </div>
  );
}

function StylePanel({
  preferences,
  onPreferencesChange,
  currentLook,
  recommendedLooks,
  isGenerating,
  generateError,
  onGenerate,
  stylistSource,
  stylistWarning,
  onSelectLook,
  onEditInStudio,
  onClearSuggestions,
  feedbackSignal,
  onFeedback,
  onSwapRole,
  onAskStylist,
  busy,
}: StyleProps & { busy: boolean }) {
  const { weather } = preferences;
  const chosen = STYLE_CHOICES.map(({ key, fallback, options }) => (
    options.find((option) => option.value === (preferences[key] ?? fallback))?.label
  )).join(" · ");

  return (
    <div className="space-y-4 px-4 pb-6 pt-1">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onGenerate}
          disabled={busy || isGenerating}
          aria-busy={isGenerating}
          className="flex h-12 touch-manipulation items-center justify-center gap-2 rounded-xl bg-[#1F6B55] px-3 text-xs font-semibold text-white active:bg-[#195846] disabled:opacity-45"
        >
          <WandSparkles aria-hidden="true" className="h-4.5 w-4.5" />{isGenerating ? "Styling…" : "Generate outfit"}
        </button>
        <ActionTile label="Ask the stylist" icon={MessageCircle} onClick={onAskStylist} />
      </div>
      <p role="status" className="sr-only">{isGenerating ? "Building outfits from your wardrobe." : ""}</p>
      {generateError && <p role="alert" className="rounded-2xl bg-[#F6E9E6] px-4 py-3 text-xs leading-5 text-[#9B4B40]">{generateError}</p>}

      {(isGenerating || recommendedLooks.length > 0) && (
        <section>
          <div className="flex min-h-11 items-center justify-between">
            <h3 className="text-xs font-semibold text-[#3F3932]">{isGenerating ? "Building outfits…" : "Suggestions"}</h3>
            {!isGenerating && <button type="button" onClick={onClearSuggestions} className="-mr-2 min-h-11 px-2 text-xs font-semibold text-[#6B645C]">Clear</button>}
          </div>
          <ul className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain scroll-px-4 px-4 pb-1 [scrollbar-width:none]">
            {isGenerating
              ? [0, 1, 2].map((index) => <li key={index} aria-hidden="true" className="h-39 w-[62%] max-w-60 shrink-0 animate-pulse rounded-2xl bg-[#F1ECE3] motion-reduce:animate-none" />)
              : recommendedLooks.map((look) => {
                const selected = currentLook !== null && sameOutfit(currentLook.items, look.items);
                return (
                  <li key={look.items.map((item) => item.id).join("-")} className={`w-[62%] max-w-60 shrink-0 snap-start rounded-2xl border p-2 ${selected ? "border-[#A88D67] bg-[#F4EDE3]" : "border-[#E8E3DB]"}`}>
                    <button type="button" aria-pressed={selected} disabled={busy} onClick={() => onSelectLook(look)} className="w-full touch-manipulation text-left disabled:opacity-45">
                      <span className="flex gap-1">
                        {look.items.slice(0, 4).map((item) => (
                          <span key={item.id} className="grid h-11 w-11 place-items-center overflow-hidden rounded-lg bg-white p-1">
                            {item.image ? <img src={item.image} alt="" loading="lazy" className="h-full w-full object-contain" /> : <Shirt aria-hidden="true" className="h-4 w-4 text-[#A88D67]" />}
                          </span>
                        ))}
                      </span>
                      <span className="mt-2 block truncate text-[13px] font-semibold capitalize text-[#1A1A1A]">{lookTitle(look)}</span>
                      <span className="block text-xs text-[#6B645C]">{lookQualityBadge(look).label}</span>
                    </button>
                    <button type="button" onClick={() => onEditInStudio(look)} className="mt-2 flex h-11 w-full touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-[#D9C6A8] bg-white text-xs font-semibold text-[#5F4C34] active:bg-[#F7F5F0]">
                      <Columns2 aria-hidden="true" className="h-4 w-4" />Edit in Studio
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      )}

      {currentLook && !isGenerating && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <ActionTile label="Wear this" icon={Check} pressed={feedbackSignal === "like"} onClick={() => onFeedback("like")} />
            <ActionTile label="Not my style" icon={ThumbsDown} pressed={feedbackSignal === "dislike"} onClick={() => onFeedback("dislike")} />
          </div>
          <Disclosure title="Why this look" summary={stylistSource ? stylistSourceLabel(stylistSource, stylistWarning) : undefined}>
            <p className="text-[13px] leading-5 text-[#3F3932]">{currentLook.reason}</p>
            {stylistWarning && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">{stylistWarning}</p>}
            <div className="flex flex-wrap gap-2">
              {[...new Set(currentLook.roles)].filter((role) => role !== "accessory").map((role) => (
                <button key={role} type="button" disabled={busy} onClick={() => onSwapRole(role)} className="h-11 touch-manipulation rounded-full border border-[#D9C6A8] px-4 text-xs font-semibold capitalize text-[#5F4C34] active:bg-[#F7F5F0] disabled:opacity-45">
                  Swap {role}
                </button>
              ))}
            </div>
          </Disclosure>
        </>
      )}

      <Disclosure title="Fit and occasion" summary={chosen}>
        {STYLE_CHOICES.map(({ key, label, fallback, options }) => (
          <label key={key} className="block text-xs font-semibold text-[#3F3932]">
            {label}
            <select
              value={preferences[key] ?? fallback}
              onChange={(event) => onPreferencesChange({ ...preferences, [key]: event.target.value })}
              className="mt-1 h-11 w-full rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] px-3 text-base font-normal outline-none focus:border-[#A78F6D]"
            >
              {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        ))}
      </Disclosure>

      {weather && (
        <div className="flex items-center gap-2 rounded-2xl bg-[#F7F5F0] py-1 pl-4 pr-1 text-xs text-[#5F574D]">
          <MapPin aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate"><span className="font-semibold text-[#1A1A1A]">{weather.location}</span> · {weatherRange(weather)}, {weather.condition}</span>
          <button type="button" aria-label="Stop using this weather" onClick={() => onPreferencesChange({ ...preferences, weather: null })} className="grid h-11 w-11 shrink-0 place-items-center rounded-full active:bg-[#EDE5D8]">
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

/** The Fitting Room under 768px: photo on top, one sheet over it, actions in the thumb zone. */
export default function FittingRoomMobile(props: Props) {
  const {
    photo, photoLoading, avatarControls, render, onRenderExpired, onOpenLook, isTryOnLoading, tryOnError, onTryOn, onSaveLook,
    onShareLook, equipped, activeItem, onActivate, onTogglePiece, onSwapPiece, onUndo, onRedo, catalog, wardrobeFeed,
    onAddPiece, onRemoveUserItem, onUpdateUserItemSlots, onNotice,
  } = props;
  const sheet = useMobileSheet();
  const [demoHidden, toggleDemo] = useDemoHidden();
  const [avatarsOpen, setAvatarsOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const userItems = wardrobeFeed.items;
  const wardrobe = useMemo(() => {
    const owned = new Set(userItems.map((item) => item.id));
    return demoHidden ? userItems : [...userItems, ...catalog.filter((item) => !owned.has(item.id))];
  }, [catalog, demoHidden, userItems]);
  const browser = useWardrobeBrowser(wardrobe);

  useBackDismiss(avatarsOpen, () => setAvatarsOpen(false));
  useBackDismiss(manageOpen, () => setManageOpen(false));

  // A swipe changes the piece picked last; before any pick, the first one the photo can show.
  const target = equipped.find((item) => item.id === activeItem?.id) ?? equipped.find(isRenderable) ?? equipped[0] ?? null;
  const uploadPhoto = avatarControls.onOpenUploadModal;

  function swapTarget(direction: -1 | 1) {
    if (!target || isTryOnLoading) return;
    const worn = equipped.filter((item) => item.id !== target.id).map((item) => item.id);
    const next = adjacentGarment(wardrobe, target, direction, worn);
    if (next) onSwapPiece(target, next);
    else onNotice(`No other ${primaryCategoryLabel(target).toLowerCase()} to switch to.`);
  }

  function startTryOn() {
    // Lower the sheet so the photo is in view when the result arrives.
    if (sheet.snap === "half" || sheet.snap === "full") sheet.setSnap("peek");
    onTryOn();
  }

  return (
    <>
      <MobileWorkspace
        label="Fitting Room"
        sheet={sheet}
        stage={(
          <FittingStageMobile
            photo={photo}
            photoLoading={photoLoading}
            isCutout={avatarControls.avatars.find((avatar) => avatar.id === avatarControls.activeAvatarId)?.isCutout ?? false}
            render={render}
            equipped={equipped}
            target={target}
            raised={sheet.snap === "half" || sheet.snap === "full"}
            isTryOnLoading={isTryOnLoading}
            tryOnError={tryOnError}
            onSelect={onActivate}
            onSwipe={swapTarget}
            onOpenLook={onOpenLook}
            onRenderExpired={onRenderExpired}
            onOpenAvatars={() => setAvatarsOpen(true)}
            onUploadPhoto={uploadPhoto}
            onShareLook={onShareLook}
          />
        )}
        toolbar={(
          <ActionPill label="Outfit actions">
            <PillButton label="Undo" icon={Undo2} disabled={!onUndo || isTryOnLoading} onClick={() => onUndo?.()} />
            <PillButton label="Redo" icon={Redo2} disabled={!onRedo || isTryOnLoading} onClick={() => onRedo?.()} />
            <PillDivider />
            <PillButton label="Previous piece" icon={ChevronLeft} disabled={!target || isTryOnLoading} onClick={() => swapTarget(-1)} />
            <PillButton label="Next piece" icon={ChevronRight} disabled={!target || isTryOnLoading} onClick={() => swapTarget(1)} />
            <PillDivider />
            <button type="button" disabled={!render} onClick={onSaveLook} className="flex h-11 shrink-0 touch-manipulation items-center gap-1.5 rounded-full pl-2.5 pr-3.5 text-[13px] font-semibold active:bg-[#EDE5D8] disabled:opacity-30">
              <Bookmark aria-hidden="true" className="h-5 w-5" />Save
            </button>
          </ActionPill>
        )}
        primary={!photo && !photoLoading
          ? { label: "Add photo", icon: Camera, onClick: uploadPhoto }
          : { label: isTryOnLoading ? "Fitting…" : "Show on me", icon: Sparkles, onClick: startTryOn, disabled: !photo || !equipped.length, busy: isTryOnLoading }}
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
                selectedIds={new Set(equipped.map((item) => item.id))}
                toggles
                disabled={isTryOnLoading}
                loading={wardrobeFeed.loading}
                hasMore={wardrobeFeed.hasMore}
                loadingMore={wardrobeFeed.loadingMore}
                onLoadMore={wardrobeFeed.loadMore}
                onPick={onTogglePiece}
                onAddPiece={() => onAddPiece("single")}
                onAddBulk={() => onAddPiece("bulk")}
                onManage={() => setManageOpen(true)}
              />
            ),
          },
          { id: "layers", label: "Layers", icon: Layers, content: <OutfitLayers {...props} activeItem={target} busy={isTryOnLoading} /> },
          { id: "style", label: "Style", icon: SlidersHorizontal, content: <StylePanel {...props} busy={isTryOnLoading} /> },
        ]}
      />
      <AvatarSettingsModal {...avatarControls} open={avatarsOpen} onClose={() => setAvatarsOpen(false)} />
      {manageOpen && (
        <ManageDrawer
          userItems={userItems}
          demoHidden={demoHidden}
          demoCount={catalog.length}
          onToggleDemo={toggleDemo}
          onRemove={onRemoveUserItem}
          onUpdateSlots={onUpdateUserItemSlots}
          onAdd={(mode) => { setManageOpen(false); onAddPiece(mode); }}
          onClose={() => setManageOpen(false)}
        />
      )}
    </>
  );
}

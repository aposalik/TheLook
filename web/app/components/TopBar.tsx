"use client";

import { useState } from "react";
import Link from "next/link";
import { Bookmark, CalendarDays, Download, LayoutGrid, PackageSearch, Settings, UsersRound, X } from "lucide-react";
import type { WorkspaceTool } from "@/lib/workspace";

type ProductMode = "fitting" | "studio";

const TOOLS = [
  { id: "calendar", label: "Outfit calendar", description: "Plan looks by day with weather.", icon: CalendarDays },
  { id: "boards", label: "Boards", description: "Share outfits with a stylist or client.", icon: UsersRound },
  { id: "gaps", label: "Wardrobe gaps", description: "Find the piece that unlocks most outfits.", icon: PackageSearch },
] as const;

type Props = {
  mode: ProductMode;
  onModeChange: (mode: ProductMode) => void;
  savedCount: number;
  onLookbookClick: () => void;
  onToolOpen: (tool: WorkspaceTool) => void;
  soundEnabled: boolean;
  onSoundToggle: () => void;
  locationPromptEnabled: boolean;
  onLocationPromptToggle: (enabled: boolean) => void;
  accountLabel: string;
  isGuest: boolean;
  onAccountClick: () => void;
  exportDisabled: boolean;
  exportBusy?: boolean;
  onExport: () => void;
};

export default function TopBar({
  mode,
  onModeChange,
  savedCount,
  onLookbookClick,
  onToolOpen,
  soundEnabled,
  onSoundToggle,
  locationPromptEnabled,
  onLocationPromptToggle,
  accountLabel,
  isGuest,
  onAccountClick,
  exportDisabled,
  exportBusy = false,
  onExport,
}: Props) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);

  return (
    <header className="sticky top-0 z-[70] border-b border-[#E8E3DB] bg-[#F7F5F0]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-4 py-1.5 sm:flex-nowrap sm:px-8">
        {/* Phones: the mode switch drops to its own row so the actions never cover it. */}
        <div className="contents min-w-0 items-center gap-3 sm:flex">
          <button type="button" onClick={() => onModeChange("fitting")} aria-label="Open TheLook Fitting Room" className="shrink-0">
            <img src="/brand/thelook-logo-light.png" alt="TheLook" className="h-11 w-[74px] object-contain sm:h-14 sm:w-[94px]" />
          </button>
          <div className="order-last flex w-full items-center gap-1 rounded-xl border border-[#E8E3DB] bg-white p-1 sm:order-none sm:w-auto" role="group" aria-label="Product mode">
            <button
              type="button"
              onClick={() => onModeChange("fitting")}
              aria-pressed={mode === "fitting"}
              className={`flex-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider transition ${mode === "fitting" ? "bg-[#1A1A1A] text-white" : "text-[#72695F] hover:bg-[#EDE5D8] hover:text-[#1A1A1A]"}`}
            >
              Fitting Room
            </button>
            <button
              type="button"
              onClick={() => onModeChange("studio")}
              aria-pressed={mode === "studio"}
              className={`flex-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider transition ${mode === "studio" ? "bg-[#1A1A1A] text-white" : "text-[#72695F] hover:bg-[#EDE5D8] hover:text-[#1A1A1A]"}`}
            >
              Outfit Studio
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="sm:relative">
            <button
              type="button"
              onClick={() => setSettingsOpen((open) => !open)}
              aria-expanded={settingsOpen}
              aria-haspopup="dialog"
              aria-label="Settings"
              className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-sm font-medium shadow-sm transition active:scale-95 sm:px-3 ${settingsOpen ? "border-[#C4A882] bg-[#1A1A1A] text-white" : "border-[#E8E3DB] bg-white text-[#1A1A1A] hover:border-[#C4A882]"}`}
            >
              <Settings aria-hidden="true" className="h-4 w-4" /><span className="hidden lg:inline">Settings</span>
            </button>
            {settingsOpen && (
              <>
                {/* Sized to the screen: the header's blur would confine inset-0 to the header. */}
                <button type="button" aria-label="Close settings" className="fixed left-0 top-0 z-40 h-dvh w-screen cursor-default" onClick={() => setSettingsOpen(false)} />
                <div role="dialog" aria-label="Workspace settings" className="absolute inset-x-4 top-full z-50 mt-2 space-y-4 sm:left-auto sm:right-0 sm:w-80 rounded-2xl border border-[#E8E3DB] bg-white p-4 text-[#1A1A1A] shadow-xl">
                  <div className="flex items-center justify-between border-b border-[#E8E3DB] pb-2.5">
                    <p className="text-xs font-bold uppercase tracking-wider">Workspace Settings</p>
                    <button type="button" onClick={() => setSettingsOpen(false)} aria-label="Close settings" title="Close settings" className="rounded-md p-1 text-[#8A8480] hover:bg-[#F7F5F0] hover:text-[#1A1A1A]"><X aria-hidden="true" className="h-4 w-4" /></button>
                  </div>
                  <SettingSwitch
                    label="Ask for Location & Weather"
                    description="Prompt for live conditions when generating outfits."
                    checked={locationPromptEnabled}
                    onChange={onLocationPromptToggle}
                  />
                  <div className="border-t border-[#E8E3DB] pt-3">
                    <SettingSwitch
                      label="Sound Effects"
                      description="UI clicks and try-on audio cues."
                      checked={soundEnabled}
                      onChange={() => onSoundToggle()}
                    />
                  </div>
                  <div className="border-t border-[#E8E3DB] pt-3">
                    <Link
                      href="/"
                      onClick={() => setSettingsOpen(false)}
                      className="flex items-center justify-between rounded-xl bg-[#F7F5F0] px-3 py-2 text-xs font-semibold text-[#1A1A1A] transition hover:bg-[#EDE5D8]"
                    >
                      <span>Overview, Plans &amp; Limits</span>
                      <span aria-hidden="true" className="text-[#8A8480]">→</span>
                    </Link>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="sm:relative">
            <button
              type="button"
              onClick={() => setToolsOpen((open) => !open)}
              aria-expanded={toolsOpen}
              aria-label="Planning tools"
              className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-sm font-medium shadow-sm transition active:scale-95 sm:px-3 ${toolsOpen ? "border-[#C4A882] bg-[#1A1A1A] text-white" : "border-[#E8E3DB] bg-white text-[#1A1A1A] hover:border-[#C4A882]"}`}
            >
              <LayoutGrid aria-hidden="true" className="h-4 w-4" /><span className="hidden lg:inline">Plan</span>
            </button>
            {toolsOpen && (
              <>
                <button type="button" aria-label="Close planning tools" className="fixed left-0 top-0 z-40 h-dvh w-screen cursor-default" onClick={() => setToolsOpen(false)} />
                <div className="absolute inset-x-4 top-full z-50 mt-2 rounded-2xl sm:left-auto sm:right-0 sm:w-72 border border-[#E8E3DB] bg-white p-2 text-[#1A1A1A] shadow-xl">
                  {TOOLS.map(({ id, label, description, icon: Icon }) => (
                    <button key={id} type="button" onClick={() => { setToolsOpen(false); onToolOpen(id); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#F7F5F0]">
                      <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-[#8D714F]" />
                      <span><span className="block text-xs font-semibold">{label}</span><span className="mt-0.5 block text-[11px] leading-snug text-[#8A8480]">{description}</span></span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <button type="button" onClick={onLookbookClick} className="relative flex items-center gap-2 rounded-xl border border-[#E8E3DB] bg-white px-2.5 py-2 text-sm font-medium text-[#1A1A1A] shadow-sm transition hover:border-[#C4A882] active:scale-95 sm:px-3">
            <Bookmark aria-hidden="true" className="h-4 w-4" />
            <span className="hidden md:inline">Looks</span>
            {savedCount > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#1A1A1A] px-1 text-[11px] font-bold text-white">{savedCount}</span>}
          </button>

          <button type="button" onClick={onAccountClick} title={accountLabel} aria-label={`Account: ${accountLabel}`} className="flex max-w-40 items-center gap-2 rounded-xl border border-[#E8E3DB] bg-white px-2.5 py-2 text-sm font-medium text-[#1A1A1A] shadow-sm transition hover:border-[#C4A882] active:scale-95 sm:px-3">
            <span className={`h-2 w-2 shrink-0 rounded-full ${isGuest ? "bg-amber-500" : "bg-emerald-500"}`} aria-hidden="true" />
            <span className="hidden truncate lg:inline">Account</span>
          </button>

          <button
            type="button"
            onClick={onExport}
            disabled={exportDisabled || exportBusy}
            title={exportDisabled ? `Nothing to export in ${mode === "studio" ? "Outfit Studio" : "Fitting Room"}` : `Export active ${mode === "studio" ? "Studio" : "Fitting Room"} view as WebP`}
            className="inline-flex items-center gap-2 rounded-xl border border-[#d9d2c7] bg-white px-2.5 py-2 text-sm font-semibold text-[#3f3932] shadow-sm transition hover:border-[#a78f6d] disabled:cursor-not-allowed disabled:opacity-40 sm:px-3"
          >
            <Download aria-hidden="true" className="h-4 w-4" />
            <span className="hidden xl:inline">{exportBusy ? "Exporting…" : "Export WebP"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

function SettingSwitch({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div><p className="text-xs font-semibold">{label}</p><p className="mt-0.5 text-[11px] leading-snug text-[#8A8480]">{description}</p></div>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors ${checked ? "bg-[#1A1A1A]" : "bg-[#E8E3DB]"}`}>
        <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition ${checked ? "translate-x-5" : "translate-x-0"}`} />
      </button>
    </div>
  );
}

export type { ProductMode };

"use client";
/* eslint-disable @next/next/no-img-element -- same static logo as the desktop bar */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bookmark, Download, Menu, UserRound, X, type LucideIcon } from "lucide-react";
import { useBackDismiss } from "@/app/hooks/useBackDismiss";
import { SettingSwitch, TOOLS, type TopBarProps } from "../TopBar";

const MODES = [
  { id: "fitting", label: "Fitting", name: "Fitting Room" },
  { id: "studio", label: "Studio", name: "Outfit Studio" },
] as const;

/** One row for phones: where you are, your saved looks, and a menu for everything used once a session. */
export default function MobileTopBar(props: TopBarProps) {
  const { mode, onModeChange, savedCount, onLookbookClick } = props;
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="relative z-30 shrink-0 border-b border-[#E8E3DB] bg-[#F7F5F0] pt-[env(safe-area-inset-top)] md:hidden">
      <div className="flex h-13 items-center gap-1 px-2">
        <img src="/brand/thelook-logo-light.png" alt="TheLook" className="h-10 w-[60px] shrink-0 object-contain" />
        <div role="group" aria-label="Product mode" className="flex min-w-0 flex-1 justify-center">
          {MODES.map(({ id, label, name }) => (
            <button key={id} type="button" aria-label={name} aria-pressed={mode === id} onClick={() => onModeChange(id)} className="grid h-11 min-w-0 max-w-28 flex-1 touch-manipulation place-items-center px-0.5">
              <span className={`grid h-8.5 w-full place-items-center rounded-full text-xs font-semibold transition-colors ${mode === id ? "bg-[#1A1A1A] text-white" : "text-[#5F574D]"}`}>{label}</span>
            </button>
          ))}
        </div>
        <button type="button" aria-label={savedCount ? `Saved looks, ${savedCount}` : "Saved looks"} onClick={onLookbookClick} className="relative grid h-11 w-11 shrink-0 touch-manipulation place-items-center rounded-full active:bg-[#EDE5D8]">
          <Bookmark aria-hidden="true" className="h-5 w-5" />
          {savedCount > 0 && <span aria-hidden="true" className="absolute right-0.5 top-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-[#1A1A1A] px-1 text-[10px] font-bold text-white">{savedCount}</span>}
        </button>
        <button type="button" aria-label="Menu" aria-haspopup="dialog" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} className="grid h-11 w-11 shrink-0 touch-manipulation place-items-center rounded-full active:bg-[#EDE5D8]">
          <Menu aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>
      {menuOpen && <WorkspaceMenu {...props} onClose={() => setMenuOpen(false)} />}
    </header>
  );
}

function WorkspaceMenu({
  mode, onToolOpen, soundEnabled, onSoundToggle, locationPromptEnabled, onLocationPromptToggle,
  accountLabel, onAccountClick, exportDisabled, exportBusy, onExport, onClose,
}: TopBarProps & { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useBackDismiss(true, onClose);

  useEffect(() => {
    const dialog = dialogRef.current;
    // showModal brings the focus trap, Escape and an inert page behind it.
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const run = (action: () => void) => () => { onClose(); action(); };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="workspace-menu-title"
      // The event is queued, so ignore one left over from an effect re-run that has already reopened the dialog.
      onClose={(event) => { if (!event.currentTarget.open) onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="mx-0 mb-0 mt-auto max-h-[85dvh] w-full max-w-none translate-y-0 overflow-y-auto overscroll-contain rounded-t-3xl bg-white text-[#1A1A1A] transition-transform duration-300 ease-out backdrop:bg-black/45 motion-reduce:transition-none starting:translate-y-full"
    >
      <div className="px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="sticky top-0 -mr-3 flex h-14 items-center justify-between bg-white">
          <h2 id="workspace-menu-title" className="text-sm font-semibold">Menu</h2>
          <button type="button" aria-label="Close menu" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full text-[#5F574D] active:bg-[#F7F5F0]"><X aria-hidden="true" className="h-5 w-5" /></button>
        </div>
        <ul>
          {TOOLS.map(({ id, label, description, icon }) => (
            <MenuRow key={id} icon={icon} label={label} description={description} onClick={run(() => onToolOpen(id))} />
          ))}
          <MenuRow
            icon={Download}
            label={exportBusy ? "Exporting…" : "Export image"}
            description={exportDisabled ? `Nothing to export in ${mode === "studio" ? "Outfit Studio" : "the Fitting Room"} yet.` : "Download the current view as WebP."}
            disabled={exportDisabled || exportBusy}
            onClick={run(onExport)}
          />
          <MenuRow icon={UserRound} label="Account" description={accountLabel} onClick={run(onAccountClick)} />
        </ul>
        <div className="mt-2 space-y-5 border-t border-[#E8E3DB] pt-5">
          <SettingSwitch label="Ask for Location & Weather" description="Prompt for live conditions when generating outfits." checked={locationPromptEnabled} onChange={onLocationPromptToggle} />
          <SettingSwitch label="Sound Effects" description="UI clicks and try-on audio cues." checked={soundEnabled} onChange={() => onSoundToggle()} />
        </div>
        {/* No onClose here: leaving the page takes the menu and its history entry with it. */}
        <Link href="/" className="mt-5 flex h-12 items-center justify-between rounded-xl bg-[#F7F5F0] px-4 text-xs font-semibold active:bg-[#EDE5D8]">
          Overview, Plans &amp; Limits<span aria-hidden="true" className="text-[#8A8480]">→</span>
        </Link>
      </div>
    </dialog>
  );
}

function MenuRow({ icon: Icon, label, description, onClick, disabled }: {
  icon: LucideIcon;
  label: string;
  description: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <li>
      <button type="button" disabled={disabled} onClick={onClick} className="flex min-h-14 w-full items-center gap-4 rounded-xl py-2 text-left active:bg-[#F7F5F0] disabled:opacity-45">
        <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-[#8D714F]" />
        <span className="min-w-0"><span className="block text-sm font-semibold">{label}</span><span className="block truncate text-xs text-[#6B645C]">{description}</span></span>
      </button>
    </li>
  );
}

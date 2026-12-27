"use client";

import type { LucideIcon } from "lucide-react";

export type PrimaryAction = {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
};

/** Quick-switch tabs plus the one primary action, all inside one-handed reach. */
export default function MobileTabBar({ id, label, sheetId, tabs, activeTab, onSelect, primary }: {
  id: string;
  label: string;
  sheetId: string;
  tabs: { id: string; label: string; icon: LucideIcon }[];
  activeTab: string | null;
  onSelect: (id: string) => void;
  primary: PrimaryAction;
}) {
  const PrimaryIcon = primary.icon;
  return (
    <nav aria-label={label} className="z-10 shrink-0 border-t border-[#E8E3DB] bg-white pb-[env(safe-area-inset-bottom)]">
      <div className="flex h-15 items-center gap-1 px-2">
        {tabs.map(({ id: tabId, label: tabLabel, icon: Icon }) => {
          const active = tabId === activeTab;
          return (
            <button
              key={tabId}
              id={`${id}-tab-${tabId}`}
              type="button"
              aria-expanded={active}
              aria-controls={sheetId}
              onClick={() => onSelect(tabId)}
              className={`flex h-13 min-w-13 flex-1 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition-colors ${active ? "bg-[#EDE5D8] text-[#1A1A1A]" : "text-[#6B645C] active:bg-[#F7F5F0]"}`}
            >
              <Icon aria-hidden="true" className="h-5 w-5" />
              {tabLabel}
            </button>
          );
        })}
        <button
          type="button"
          onClick={primary.onClick}
          disabled={primary.disabled || primary.busy}
          aria-busy={primary.busy}
          className="ml-1 flex h-12 shrink-0 touch-manipulation items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#1A1A1A] px-3.5 text-[13px] font-semibold text-white transition active:scale-95 disabled:opacity-45 motion-reduce:transition-none"
        >
          <PrimaryIcon aria-hidden="true" className="h-4 w-4 shrink-0" />
          {primary.label}
        </button>
      </div>
    </nav>
  );
}

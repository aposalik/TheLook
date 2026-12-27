"use client";

import type { LucideIcon } from "lucide-react";

/** Labelled action inside a sheet, where there is room for words next to the icon. */
export default function ActionTile({ label, icon: Icon, onClick, disabled, pressed, danger }: {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-12 min-w-0 touch-manipulation items-center gap-2 rounded-xl border px-3 text-left text-xs font-semibold transition-colors active:bg-[#F7F5F0] disabled:opacity-40 ${pressed ? "border-[#1F6B55] bg-[#EDF5F0] text-[#1F6B55]" : danger ? "border-[#EAD0CB] text-[#9B4B40]" : "border-[#E8E3DB] text-[#3F3932]"}`}
    >
      <Icon aria-hidden="true" className="h-4.5 w-4.5 shrink-0" /><span className="min-w-0 leading-tight">{label}</span>
    </button>
  );
}

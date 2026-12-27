"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** Compact floating toolbar. It has its own row under the stage, so it never covers a garment. */
export default function ActionPill({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full items-center rounded-full border border-[#E8E3DB] bg-white px-1 shadow-[0_6px_20px_rgba(45,38,28,0.12)]">
      {children}
    </div>
  );
}

export function PillButton({ label, icon: Icon, onClick, disabled, pressed, expanded, danger }: {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  expanded?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      disabled={disabled}
      onClick={onClick}
      className={`grid h-11 w-11 shrink-0 touch-manipulation place-items-center rounded-full transition-colors active:bg-[#EDE5D8] disabled:opacity-30 ${pressed || expanded ? "text-[#1F6B55]" : danger ? "text-[#9B4B40]" : "text-[#1A1A1A]"}`}
    >
      <Icon aria-hidden="true" className="h-5 w-5" />
    </button>
  );
}

export function PillDivider() {
  return <span aria-hidden="true" className="mx-0.5 h-6 w-px shrink-0 bg-[#E8E3DB]" />;
}

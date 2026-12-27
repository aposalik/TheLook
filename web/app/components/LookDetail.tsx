"use client";

import { useEffect } from "react";
import type { Item } from "@/lib/recommend";
import type { SavedLook } from "./Lookbook";

export type DetailLook = { image: string; items: Item[]; label?: string; origin?: SavedLook["origin"] };

// Lookbook detail (inspired by the "LOOK.N" cards): the hero render + every
// piece it's wearing, labeled by slot.
export default function LookDetail({ look, onClose }: { look: DetailLook; onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-label={look.label ?? "The Look"} className="touch-targets fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="relative max-h-[92vh] max-md:max-h-full w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-6" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 max-md:right-2 max-md:top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[#F7F5F0] text-lg text-[#8A8480] hover:text-[#1A1A1A]">×</button>
        <h3 className="mb-5 text-center text-xs font-semibold uppercase tracking-[0.3em] text-[#8A8480]">{look.label ?? "The Look"}</h3>
        <div className="grid gap-6 sm:grid-cols-[minmax(0,300px)_1fr]">
          <div className="mx-auto w-full overflow-hidden rounded-2xl border border-[#E8E3DB] bg-[#F7F5F0]" style={look.origin === "manual" && look.image ? undefined : { aspectRatio: "9 / 16" }}>
            {look.image ? (
              <img src={look.image} alt="look" className={look.origin === "manual" ? "h-auto w-full" : "h-full w-full object-cover"} />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-3 text-[#8A8480]">
                <span className="text-3xl">✨</span>
                <span className="text-xs font-medium">The Look</span>
              </div>
            )}
          </div>
          <div>
            <p className="mb-3 text-sm font-medium text-[#1A1A1A]">Wearing ({look.items.length})</p>
            <ul className="space-y-2.5">
              {look.items.map((it) => (
                <li key={it.id} className="flex items-center gap-3 rounded-xl border border-[#E8E3DB] p-2">
                  {it.image ? (
                    <img src={it.image} alt={it.title} className="h-14 w-14 rounded-lg bg-[#F7F5F0] object-contain p-1" />
                  ) : (
                    <div className="h-14 w-14 rounded-lg bg-[#F7F5F0] flex items-center justify-center text-lg">👕</div>
                  )}
                  <div>
                    <div className="text-[10px] uppercase tracking-widest text-[#8A8480]">{it.slot}</div>
                    <div className="text-sm text-[#1A1A1A]">{it.title}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import {
  MAX_STUDIO_NOTES_LENGTH,
  MAX_STUDIO_OCCASION_LENGTH,
  type StudioPlanningMetadata,
} from "@/lib/studio/document";
import { STUDIO_TEMPLATES, type StudioTemplate } from "@/lib/studio/templates";

export function StudioTemplateChooser({
  activeTemplateId,
  open,
  onApply,
  onClose,
}: {
  activeTemplateId: string;
  open: boolean;
  onApply: (templateId: StudioTemplate["id"]) => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/35 p-4" role="presentation" onMouseDown={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="studio-template-title"
        className="max-h-full w-full max-w-2xl overflow-y-auto rounded-[28px] border border-[#d9d1c4] bg-[#faf8f4] p-5 shadow-2xl sm:p-6"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#8d8172]">Starting layouts</p>
            <h2 id="studio-template-title" className="mt-1 text-xl font-bold">Choose a Studio template</h2>
            <p className="mt-1 text-xs text-[#746b60]">Templates rearrange current pieces and can be undone.</p>
          </div>
          <button type="button" aria-label="Close template chooser" onClick={onClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#ddd5ca] bg-white text-lg max-md:h-11 max-md:w-11">×</button>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {STUDIO_TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => { onApply(template.id); onClose(); }}
              className={`rounded-2xl border p-3 text-left transition max-md:grid max-md:grid-cols-[96px_1fr] max-md:items-center max-md:gap-x-3 hover:-translate-y-0.5 hover:shadow-md ${activeTemplateId === template.id ? "border-[#806847] bg-[#eee5d7]" : "border-[#ded7cc] bg-white"}`}
            >
              <span className={`relative block aspect-[4/3] max-md:row-span-2 overflow-hidden rounded-xl border border-black/5 ${template.id === "packing-board" ? "bg-[#eef0ea]" : "bg-gradient-to-br from-[#f5efe6] to-[#ddd2c3]"}`}>
                {template.id === "packing-board" ? (
                  <span className="grid h-full grid-cols-3 gap-2 p-3">{Array.from({ length: 6 }, (_, index) => <span key={index} className="rounded-md bg-white/90 shadow-sm" />)}</span>
                ) : template.id === "editorial" ? (
                  <><span className="absolute left-4 top-3 h-20 w-16 -rotate-6 rounded-lg bg-white/90 shadow-sm" /><span className="absolute bottom-3 right-4 h-12 w-20 rotate-6 rounded-lg bg-[#b8a58d]/75" /></>
                ) : (
                  <><span className="absolute left-1/2 top-3 h-11 w-16 -translate-x-1/2 rounded-lg bg-white/90 shadow-sm" /><span className="absolute bottom-3 left-1/2 h-16 w-12 -translate-x-1/2 rounded-lg bg-[#baa990]/80" /></>
                )}
              </span>
              <span className="mt-3 block text-sm font-bold max-md:mt-0 max-md:self-end">{template.name}</span>
              <span className="mt-1 block text-[10px] leading-4 text-[#756c61] max-md:self-start max-md:text-xs">{template.description}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

export function StudioPlanningPanel({
  planning,
  open,
  onChange,
  onClose,
}: {
  planning: StudioPlanningMetadata;
  open: boolean;
  onChange: (patch: Partial<StudioPlanningMetadata>) => void;
  /** Left out where the panel is a permanent part of the page, as in the phone sheet. */
  onClose?: () => void;
}) {
  if (!open) return null;
  return (
    <section aria-label="Outfit planning details" className="border-b border-[#ded8cd] bg-[#f3eee6] px-3 py-3 max-md:rounded-2xl max-md:border max-md:[&_input]:h-11 max-md:[&_input]:text-base sm:px-5">
      <div className="mx-auto grid max-w-[1600px] gap-3 md:grid-cols-[minmax(180px,.8fr)_180px_minmax(280px,1.6fr)_auto] md:items-end">
        <label className="block">
          <span className="text-[9px] font-bold uppercase tracking-[.16em] text-[#81766a]">Occasion</span>
          <input value={planning.occasion} maxLength={MAX_STUDIO_OCCASION_LENGTH} onChange={(event) => onChange({ occasion: event.target.value })} placeholder="Dinner, work, weekend…" className="mt-1 h-10 w-full rounded-xl border border-[#d8d0c5] bg-white px-3 text-xs outline-none focus:border-[#947650]" />
        </label>
        <label className="block">
          <span className="text-[9px] font-bold uppercase tracking-[.16em] text-[#81766a]">Date</span>
          <input type="date" value={planning.date ?? ""} onChange={(event) => onChange({ date: event.target.value || null })} className="mt-1 h-10 w-full rounded-xl border border-[#d8d0c5] bg-white px-3 text-xs outline-none focus:border-[#947650]" />
        </label>
        <label className="block">
          <span className="flex justify-between text-[9px] font-bold uppercase tracking-[.16em] text-[#81766a]"><span>Private notes</span><span>{planning.notes.length}/{MAX_STUDIO_NOTES_LENGTH}</span></span>
          <input value={planning.notes} maxLength={MAX_STUDIO_NOTES_LENGTH} onChange={(event) => onChange({ notes: event.target.value })} placeholder="Shoes to pack, styling reminder…" className="mt-1 h-10 w-full rounded-xl border border-[#d8d0c5] bg-white px-3 text-xs outline-none focus:border-[#947650]" />
        </label>
        {onClose && <button type="button" onClick={onClose} className="h-10 rounded-xl border border-[#d8d0c5] bg-white px-4 text-[10px] font-bold">Done</button>}
        <p className="text-[9px] text-[#81766a] md:col-span-4">Stored only in this owner-scoped Studio document. No calendar, messaging, or public sharing connection is used.</p>
      </div>
    </section>
  );
}

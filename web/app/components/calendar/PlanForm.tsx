"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, Plus, X } from "lucide-react";
import {
  addDays, MAX_PLAN_DATES, MAX_PLAN_LOCATION_LENGTH, planLookTitle, type PlannedOutfit,
} from "@/lib/planned-outfits";
import { MAX_STUDIO_NOTES_LENGTH, MAX_STUDIO_OCCASION_LENGTH } from "@/lib/studio/document";
import type { SavedLook } from "../Lookbook";
import { LookThumb } from "./PlanCard";
import { calendarRequest } from "./usePlannedOutfits";

const LABEL = "mb-1.5 block text-[9px] font-bold uppercase tracking-[.16em] text-[#6d665f]";
const FIELD = "w-full rounded-xl border border-[#d8d0c5] bg-white px-3 text-xs outline-none focus:border-[#947650]";

type PickableLook = Pick<SavedLook, "id" | "image" | "origin" | "stylistTitle">;

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block"><span className={LABEL}>{label}</span>{children}{hint && <span className="mt-1 block text-[11px] text-[#8A8480]">{hint}</span>}</label>;
}

function LookPicker({ looks, value, onChange }: { looks: PickableLook[]; value: string | null; onChange: (id: string) => void }) {
  const groups = [
    { title: "Fitting Room Looks", looks: looks.filter((look) => look.origin !== "manual") },
    { title: "Manual Outfits", looks: looks.filter((look) => look.origin === "manual") },
  ].filter((group) => group.looks.length);
  return (
    <fieldset>
      <legend className={LABEL}>Look</legend>
      <div className="max-h-72 space-y-3 overflow-y-auto rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] p-3">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 text-[11px] font-semibold text-[#5F4C34]">{group.title}</p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
              {group.looks.map((look) => (
                <label key={look.id} className="relative cursor-pointer rounded-xl border border-[#E8E3DB] bg-white p-1.5 has-checked:border-[#1A1A1A] has-checked:ring-1 has-checked:ring-[#1A1A1A] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[#947650]">
                  <input type="radio" name="look" required value={look.id} checked={value === look.id} onChange={() => onChange(look.id)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                  <LookThumb look={look} className="aspect-[4/5] w-full" />
                  <span className="mt-1 line-clamp-2 block break-words text-[10px]">{planLookTitle(look)}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-[#8A8480]">Missing an older look? Load it in your collections first, then come back.</p>
    </fieldset>
  );
}

export default function PlanForm({ looks, plan, initialDate, initialLookId, onCancel, onSaved }: {
  looks: SavedLook[];
  plan: PlannedOutfit | null;
  initialDate: string;
  initialLookId: string | null;
  onCancel: () => void;
  onSaved: (date: string) => void;
}) {
  const [lookId, setLookId] = useState(plan?.look.id ?? (looks.some((look) => look.id === initialLookId) ? initialLookId : null));
  const [dates, setDates] = useState([plan?.date ?? initialDate]);
  const [occasion, setOccasion] = useState(plan?.occasion ?? "");
  const [location, setLocation] = useState(plan?.locationLabel ?? "");
  const [tags, setTags] = useState(plan?.packingTags.join(", ") ?? "");
  const [notes, setNotes] = useState(plan?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The planned look may sit on a page of looks that has not been loaded.
  const pickable: PickableLook[] = plan && !looks.some((look) => look.id === plan.look.id) ? [plan.look, ...looks] : looks;

  useEffect(() => headingRef.current?.focus(), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const fields = { lookId, occasion, location, notes, packingTags: tags.split(",").map((tag) => tag.trim()).filter(Boolean) };
    try {
      await calendarRequest(plan ? `/${plan.id}` : "", {
        method: plan ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(plan ? { ...fields, date: dates[0] } : { ...fields, dates }),
      });
      onSaved([...dates].sort()[0]!);
    } catch (reason) {
      setError((reason as Error).message);
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // PanelFrame closes the whole calendar on Escape; here it should only leave the form.
        event.nativeEvent.stopImmediatePropagation();
        // Leaving mid-save would let the save finish into whichever form is open by then.
        if (!saving) onCancel();
      }}
      className="space-y-4"
    >
      <div className="flex items-center gap-2">
        <button type="button" disabled={saving} onClick={onCancel} aria-label="Back to calendar" className="grid h-9 w-9 place-items-center rounded-xl border border-[#E8E3DB] hover:border-[#C4A882] disabled:opacity-60"><ArrowLeft aria-hidden="true" className="h-4 w-4" /></button>
        <h3 ref={headingRef} tabIndex={-1} className="text-sm font-semibold outline-none">{plan ? "Edit plan" : "Plan an outfit"}</h3>
      </div>
      <LookPicker looks={pickable} value={lookId} onChange={setLookId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset>
          <legend className={LABEL}>{plan ? "Date" : "Dates"}</legend>
          <div className="space-y-2">
            {dates.map((date, index) => (
              <div key={index} className="flex gap-2">
                <input type="date" required min="2000-01-01" max="2100-12-31" aria-label={dates.length > 1 ? `Date ${index + 1}` : "Date"} value={date} onChange={(event) => setDates(dates.map((entry, at) => at === index ? event.target.value : entry))} className={`h-10 min-w-0 ${FIELD}`} />
                {dates.length > 1 && <button type="button" onClick={() => setDates(dates.filter((_, at) => at !== index))} aria-label={`Remove date ${index + 1}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#E8E3DB] text-[#8A8480] hover:text-[#1A1A1A]"><X aria-hidden="true" className="h-3.5 w-3.5" /></button>}
              </div>
            ))}
          </div>
          {!plan && dates.length < MAX_PLAN_DATES && (
            <button type="button" onClick={() => { const last = dates.at(-1); setDates([...dates, last ? addDays(last, 1) : ""]); }} className="mt-2 inline-flex h-8 items-center gap-1 text-[11px] font-semibold text-[#5F4C34] hover:underline"><Plus aria-hidden="true" className="h-3 w-3" />Add another date</button>
          )}
        </fieldset>
        <Field label="Occasion"><input value={occasion} maxLength={MAX_STUDIO_OCCASION_LENGTH} onChange={(event) => setOccasion(event.target.value)} placeholder="Dinner with friends" className={`h-10 ${FIELD}`} /></Field>
        <Field label="Location" hint="Used for the forecast. Check the matched place after saving, and add the country if it is wrong."><input value={location} maxLength={MAX_PLAN_LOCATION_LENGTH} onChange={(event) => setLocation(event.target.value)} placeholder="Paris, France" className={`h-10 ${FIELD}`} /></Field>
        <Field label="Packing tags" hint="Separate tags with commas."><input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="carry-on, umbrella" className={`h-10 ${FIELD}`} /></Field>
      </div>
      <Field label="Notes"><textarea rows={3} value={notes} maxLength={MAX_STUDIO_NOTES_LENGTH} onChange={(event) => setNotes(event.target.value)} className={`py-2.5 ${FIELD}`} /></Field>
      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" disabled={saving} onClick={onCancel} className="h-10 rounded-xl border border-[#D9C6A8] bg-[#FBF8F1] px-4 text-xs font-semibold text-[#5F4C34] hover:border-[#B99B70] disabled:opacity-60">Cancel</button>
        <button type="submit" disabled={saving} className="h-10 rounded-xl bg-[#1A1A1A] px-4 text-xs font-semibold text-white disabled:opacity-60">{saving ? "Saving…" : plan ? "Save changes" : "Add to calendar"}</button>
      </div>
    </form>
  );
}

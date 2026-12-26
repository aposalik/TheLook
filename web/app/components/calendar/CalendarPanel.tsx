"use client";

import { useMemo, useRef, useState } from "react";
import { CalendarPlus, ChevronLeft, ChevronRight, Download, Plus } from "lucide-react";
import {
  addDays, addMonths, buildPackingList, daysInRange, formatDate, localToday, monthRange, weekRange, type PlannedOutfit,
} from "@/lib/planned-outfits";
import PanelFrame from "../PanelFrame";
import type { SavedLook } from "../Lookbook";
import MonthGrid from "./MonthGrid";
import PlanCard from "./PlanCard";
import PlanForm from "./PlanForm";
import { calendarRequest, usePlannedOutfits } from "./usePlannedOutfits";

type View = "week" | "month";
type Editor = { plan: PlannedOutfit | null; date: string; lookId: string | null };

const SECONDARY = "inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#D9C6A8] bg-[#FBF8F1] px-3 text-[11px] font-semibold text-[#5F4C34] hover:border-[#B99B70]";

function periodTitle(view: View, from: string, to: string): string {
  if (view === "month") return formatDate(from, { month: "long", year: "numeric" });
  const short = { day: "numeric", month: "short" } as const;
  return `${formatDate(from, short)} – ${formatDate(to, { ...short, year: "numeric" })}`;
}

function PackingSection({ plans }: { plans: PlannedOutfit[] }) {
  const { garments, tags } = useMemo(() => buildPackingList(plans), [plans]);
  return (
    <section aria-labelledby="packing-list-title" className="rounded-2xl border border-[#E8E3DB] bg-[#F7F5F0] p-4">
      <h3 id="packing-list-title" className="text-sm font-semibold">Packing list</h3>
      <p className="mt-0.5 text-[11px] text-[#8A8480]">Everything these outfits use, and how many outfits need it.</p>
      {[{ label: "Garments", entries: garments }, { label: "Tags", entries: tags }].map(({ label, entries }) => entries.length > 0 && (
        <ul key={label} aria-label={label} className="mt-3 flex flex-wrap gap-1.5">
          {entries.map((entry) => (
            <li key={entry.key} className="max-w-full break-words rounded-lg border border-[#E8E3DB] bg-white px-2.5 py-1 text-[11px]">
              {entry.label} <span className="font-semibold text-[#8A6A3F]"><span aria-hidden="true">×</span><span className="sr-only">, outfits: </span>{entry.count}</span>
            </li>
          ))}
        </ul>
      ))}
    </section>
  );
}

export default function CalendarPanel({ looks, initialLookId, onClose }: { looks: SavedLook[]; initialLookId: string | null; onClose: () => void }) {
  const today = localToday();
  const [view, setView] = useState<View>("week");
  const [selected, setSelected] = useState(today);
  const [editor, setEditor] = useState<Editor | null>(() => initialLookId ? { plan: null, date: today, lookId: initialLookId } : null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState("");
  const titleRef = useRef<HTMLHeadingElement>(null);
  const { from, to } = view === "week" ? weekRange(selected) : monthRange(selected);
  const { plans, forecasts, loading, error, reload } = usePlannedOutfits({ from, to });
  const plansByDate = useMemo(() => {
    const byDate = new Map<string, PlannedOutfit[]>();
    for (const plan of plans) byDate.set(plan.date, [...(byDate.get(plan.date) ?? []), plan]);
    return byDate;
  }, [plans]);
  const needsAccount = error?.status === 401 || error?.status === 403;
  const canPlan = looks.length > 0;

  // The control that had focus is gone after these actions, so hand focus to the period title.
  const focusTitle = () => window.requestAnimationFrame(() => titleRef.current?.focus());
  const closeEditor = () => { setEditor(null); focusTitle(); };
  const step = (direction: 1 | -1) => setSelected(view === "week" ? addDays(selected, direction * 7) : addMonths(selected, direction));

  async function remove(plan: PlannedOutfit) {
    setRemovingId(plan.id);
    setRemoveError("");
    try {
      await calendarRequest(`/${plan.id}`, { method: "DELETE" });
      reload();
      focusTitle();
    } catch (reason) {
      setRemoveError((reason as Error).message);
    } finally {
      setRemovingId(null);
    }
  }

  function renderDay(date: string) {
    const dayPlans = plansByDate.get(date) ?? [];
    const dayName = formatDate(date, { weekday: "long", day: "numeric", month: "long" });
    return (
      <section key={date} aria-label={dayName} className="border-t border-[#E8E3DB] py-3 first:border-t-0">
        <div className="flex min-h-8 items-center justify-between gap-2">
          <h3 className="text-xs font-semibold">{dayName}{date === today && <span className="ml-2 rounded-full bg-[#1A1A1A] px-2 py-0.5 text-[9px] font-bold text-white">Today</span>}</h3>
          {canPlan && <button type="button" onClick={() => setEditor({ plan: null, date, lookId: null })} aria-label={`Plan an outfit for ${dayName}`} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-[#5F4C34] hover:bg-[#F7F5F0]"><Plus aria-hidden="true" className="h-3 w-3" />Plan</button>}
        </div>
        {dayPlans.length > 0 && (
          <div className="mt-2 grid grid-cols-1 items-start gap-2 md:grid-cols-2">
            {dayPlans.map((plan) => (
              <PlanCard key={plan.id} plan={plan} forecasts={forecasts} removing={removingId === plan.id} onEdit={() => setEditor({ plan, date: plan.date, lookId: plan.look.id })} onRemove={() => void remove(plan)} />
            ))}
          </div>
        )}
      </section>
    );
  }

  function renderContent() {
    if (needsAccount) {
      return (
        <div className="rounded-2xl border border-[#E8E3DB] bg-[#F7F5F0] p-6 text-center">
          <p className="text-sm">{error.message}</p>
          {/* Not a Link: the workspace reads ?auth only when it mounts, so this needs a full page load. */}
          <a href={error.status === 403 ? "?auth=create" : "?auth=signin"} className="mt-4 inline-flex h-10 items-center rounded-xl bg-[#1A1A1A] px-4 text-xs font-semibold text-white">{error.status === 403 ? "Create an account" : "Sign in"}</a>
        </div>
      );
    }
    if (editor) {
      return (
        <PlanForm
          looks={looks}
          plan={editor.plan}
          initialDate={editor.date}
          initialLookId={editor.lookId}
          onCancel={closeEditor}
          onSaved={(date) => { setSelected(date); reload(); closeEditor(); }}
        />
      );
    }
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => step(-1)} aria-label={`Previous ${view}`} className="grid h-9 w-9 place-items-center rounded-xl border border-[#E8E3DB] hover:border-[#C4A882]"><ChevronLeft aria-hidden="true" className="h-4 w-4" /></button>
            <button type="button" onClick={() => setSelected(today)} className="h-9 rounded-xl border border-[#E8E3DB] px-3 text-[11px] font-semibold hover:border-[#C4A882]">Today</button>
            <button type="button" onClick={() => step(1)} aria-label={`Next ${view}`} className="grid h-9 w-9 place-items-center rounded-xl border border-[#E8E3DB] hover:border-[#C4A882]"><ChevronRight aria-hidden="true" className="h-4 w-4" /></button>
          </div>
          <div role="group" aria-label="Calendar view" className="grid grid-cols-2 rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] p-1">
            {(["week", "month"] as const).map((option) => (
              <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)} className={`h-7 rounded-lg px-3 text-[11px] font-bold capitalize ${view === option ? "bg-white text-[#1A1A1A] shadow-sm" : "text-[#81786d]"}`}>{option}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 ref={titleRef} tabIndex={-1} aria-live="polite" className="text-base font-semibold outline-none">{periodTitle(view, from, to)}</h3>
          <div className="flex flex-wrap gap-2">
            {plans.length > 0 && <a href={`/api/planned-outfits/export?from=${from}&to=${to}`} download className={SECONDARY}><Download aria-hidden="true" className="h-3.5 w-3.5" />Export {view} (.ics)</a>}
            {canPlan && <button type="button" onClick={() => setEditor({ plan: null, date: selected, lookId: null })} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1A1A1A] px-3 text-[11px] font-semibold text-white"><CalendarPlus aria-hidden="true" className="h-3.5 w-3.5" />Plan an outfit</button>}
          </div>
        </div>
        {!canPlan && (
          <p className="rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] px-4 py-3 text-xs text-[#5F4C34]">
            You need a saved look before you can plan one. Render an outfit in the Fitting Room and choose Save look, or build one in Outfit Studio and choose Save to Looks.
          </p>
        )}
        {removeError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{removeError}</p>}
        <p role="status" className={loading ? "text-xs text-[#8A8480]" : "sr-only"}>{loading ? "Loading plans…" : ""}</p>
        {error ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            {error.message}
            <button type="button" onClick={reload} className="h-8 rounded-lg border border-rose-200 bg-white px-3 font-semibold">Try again</button>
          </div>
        ) : view === "week" ? (
          <div>{daysInRange({ from, to }).map(renderDay)}</div>
        ) : (
          <>
            <div className="hidden md:block">
              <MonthGrid selected={selected} today={today} plansByDate={plansByDate} forecasts={forecasts} onSelect={setSelected} />
              <div className="mt-3">{renderDay(selected)}</div>
            </div>
            <div className="md:hidden">
              {[...plansByDate.keys()].map(renderDay)}
              {!loading && !plans.length && <p className="py-6 text-center text-xs text-[#8A8480]">Nothing planned this month.</p>}
            </div>
          </>
        )}
        {plans.length > 0 && <PackingSection plans={plans} />}
      </div>
    );
  }

  return (
    <PanelFrame title="Outfit calendar" description="Plan saved looks, check them against the weather and take them to your own calendar." onClose={onClose}>
      {renderContent()}
    </PanelFrame>
  );
}

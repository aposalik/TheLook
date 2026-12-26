"use client";

import { AlertTriangle } from "lucide-react";
import { formatDate, monthGrid, planLookTitle, type PlannedOutfit } from "@/lib/planned-outfits";
import { LookThumb, planWarnings } from "./PlanCard";
import type { Forecasts } from "./usePlannedOutfits";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const VISIBLE_PLANS = 2;

export default function MonthGrid({ selected, today, plansByDate, forecasts, onSelect }: {
  selected: string;
  today: string;
  plansByDate: Map<string, PlannedOutfit[]>;
  forecasts: Forecasts;
  onSelect: (date: string) => void;
}) {
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {WEEKDAYS.map((day) => <div key={day} aria-hidden="true" className="pb-1 text-center text-[10px] font-bold uppercase tracking-wider text-[#8A8480]">{day}</div>)}
      {monthGrid(selected).flat().map((date, index) => {
        if (!date) return <div key={`blank-${index}`} />;
        const plans = plansByDate.get(date) ?? [];
        const warned = plans.some((plan) => planWarnings(plan, forecasts).length > 0);
        const label = [
          formatDate(date, { weekday: "long", day: "numeric", month: "long" }),
          plans.length ? `${plans.length} planned` : "nothing planned",
          ...(warned ? ["weather warning"] : []),
        ].join(", ");
        return (
          <button
            key={date}
            type="button"
            onClick={() => onSelect(date)}
            aria-label={label}
            aria-pressed={date === selected}
            aria-current={date === today ? "date" : undefined}
            className={`flex min-h-24 min-w-0 flex-col gap-1 rounded-xl border p-1.5 text-left transition hover:border-[#C4A882] ${date === selected ? "border-[#1A1A1A] bg-[#FBF8F1]" : "border-[#E8E3DB] bg-white"}`}
          >
            <span className="flex items-center justify-between">
              <span className={`grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-semibold ${date === today ? "bg-[#1A1A1A] text-white" : "text-[#5F4C34]"}`}>{Number(date.slice(8))}</span>
              {warned && <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 text-amber-600" />}
            </span>
            {plans.slice(0, VISIBLE_PLANS).map((plan) => (
              <span key={plan.id} className="flex min-w-0 items-center gap-1.5">
                <LookThumb look={plan.look} className="h-7 w-6" />
                <span className="truncate text-[10px]">{plan.occasion ?? planLookTitle(plan.look)}</span>
              </span>
            ))}
            {plans.length > VISIBLE_PLANS && <span className="text-[10px] text-[#8A8480]">+{plans.length - VISIBLE_PLANS} more</span>}
          </button>
        );
      })}
    </div>
  );
}

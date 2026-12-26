"use client";
/* eslint-disable @next/next/no-img-element -- private signed previews use runtime URLs */

import { useRef, useState } from "react";
import { AlertTriangle, CloudSun, MapPin, Pencil, Shirt, Trash2 } from "lucide-react";
import { outfitWeatherWarnings } from "@/lib/outfit-weather";
import { formatDate, localToday, planLookTitle, type PlannedOutfit } from "@/lib/planned-outfits";
import type { Forecasts } from "./usePlannedOutfits";

export function planWarnings(plan: PlannedOutfit, forecasts: Forecasts) {
  const result = forecasts && forecasts !== "failed" ? forecasts[plan.id] : undefined;
  return result?.status === "ready" ? outfitWeatherWarnings(plan.look.items, plan.look.roles, result.forecast) : [];
}

function weatherText(plan: PlannedOutfit, forecasts: Forecasts): string | null {
  const result = forecasts && forecasts !== "failed" ? forecasts[plan.id] : undefined;
  if (result?.status === "ready") return `${result.forecast.condition}, ${result.forecast.tempMin}° to ${result.forecast.tempMax}°`;
  if (plan.date < localToday()) return null;
  if (!plan.hasCoordinates) return "No forecast yet: the place could not be looked up. Edit and save to try again.";
  if (!forecasts) return "Checking the forecast…";
  if (result?.status === "out_of_range") return "Forecast available closer to the date";
  return "Forecast unavailable right now";
}

export function LookThumb({ look, className }: { look: { image: string }; className: string }) {
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-lg border border-[#E8E3DB] bg-[#F7F5F0] ${className}`}>
      {look.image ? <img src={look.image} alt="" className="h-full w-full object-contain" /> : <Shirt aria-hidden="true" className="h-4 w-4 text-[#C4A882]" />}
    </span>
  );
}

export default function PlanCard({ plan, forecasts, removing, onEdit, onRemove }: {
  plan: PlannedOutfit;
  forecasts: Forecasts;
  removing: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const removeRef = useRef<HTMLButtonElement>(null);
  const title = planLookTitle(plan.look);
  const weather = weatherText(plan, forecasts);
  const name = `${title}, ${formatDate(plan.date, { day: "numeric", month: "long" })}`;
  return (
    <article className="min-w-0 rounded-xl border border-[#E8E3DB] bg-white p-3">
      <div className="flex gap-3">
        <LookThumb look={plan.look} className="h-24 w-16" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h4 className="break-words text-xs font-semibold">{title}</h4>
              {plan.occasion && <p className="break-words text-[11px] text-[#5F4C34]">{plan.occasion}</p>}
            </div>
            {!confirming && (
              <div className="flex shrink-0 gap-1">
                <button type="button" onClick={onEdit} aria-label={`Edit plan: ${name}`} title="Edit plan" className="grid h-8 w-8 place-items-center rounded-lg text-[#8A8480] hover:bg-[#F7F5F0] hover:text-[#1A1A1A]"><Pencil aria-hidden="true" className="h-3.5 w-3.5" /></button>
                <button ref={removeRef} type="button" onClick={() => setConfirming(true)} aria-label={`Remove plan: ${name}`} title="Remove plan" className="grid h-8 w-8 place-items-center rounded-lg text-[#8A8480] hover:bg-rose-50 hover:text-rose-700"><Trash2 aria-hidden="true" className="h-3.5 w-3.5" /></button>
              </div>
            )}
          </div>
          {plan.locationLabel && (
            <div className="mt-1.5 space-y-1 text-[11px] text-[#6d665f]">
              <p className="flex gap-1.5"><MapPin aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0" /><span className="min-w-0 break-words">{plan.locationLabel}</span></p>
              {weather && <p className="flex gap-1.5"><CloudSun aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0" />{weather}</p>}
            </div>
          )}
          {plan.notes && <p className="mt-1.5 whitespace-pre-line break-words text-[11px] text-[#6d665f]">{plan.notes}</p>}
          {plan.packingTags.length > 0 && (
            <ul aria-label="Packing tags" className="mt-2 flex flex-wrap gap-1">
              {plan.packingTags.map((tag) => <li key={tag} className="max-w-full break-words rounded-full bg-[#F7F5F0] px-2 py-0.5 text-[10px] text-[#5F4C34]">{tag}</li>)}
            </ul>
          )}
        </div>
      </div>
      {planWarnings(plan, forecasts).map((warning) => (
        <p key={warning.message} className="mt-2 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0" /><span><span className="sr-only">Weather warning: </span>{warning.message}</span>
        </p>
      ))}
      {confirming && (
        <div role="group" aria-label={`Remove plan: ${name}`} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F7F5F0] px-2.5 py-2 text-[11px]">
          <span>Remove this plan? The look stays saved.</span>
          <span className="flex gap-1.5">
            <button type="button" autoFocus disabled={removing} onClick={() => { setConfirming(false); window.requestAnimationFrame(() => removeRef.current?.focus()); }} className="h-8 rounded-lg border border-[#D9C6A8] bg-white px-3 font-semibold text-[#5F4C34] disabled:opacity-60">Keep</button>
            <button type="button" disabled={removing} onClick={onRemove} className="h-8 rounded-lg bg-rose-700 px-3 font-semibold text-white disabled:opacity-60">{removing ? "Removing…" : "Remove"}</button>
          </span>
        </div>
      )}
    </article>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import type { PlanForecast } from "@/lib/planned-forecasts";
import type { DateRange, PlannedOutfit } from "@/lib/planned-outfits";

export class CalendarRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function calendarRequest<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/planned-outfits${path}`, init);
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new CalendarRequestError("You seem to be offline. Check your connection and try again.", 0);
  }
  const body = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!response.ok || !body) {
    throw new CalendarRequestError(body?.error ?? "The outfit calendar is unavailable right now. Please try again.", response.status);
  }
  return body;
}

/** `null` while the forecast is loading, `"failed"` when it could not be loaded at all. */
export type Forecasts = Record<string, PlanForecast> | "failed" | null;

type Loaded = { range: string; version: number; plans: PlannedOutfit[]; forecasts: Forecasts; error: CalendarRequestError | null };

export function usePlannedOutfits({ from, to }: DateRange) {
  const range = `?from=${from}&to=${to}`;
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const { plans } = await calendarRequest<{ plans: PlannedOutfit[] }>(range, { signal });
        if (signal.aborted) return;
        setLoaded({ range, version, plans, forecasts: null, error: null });
        if (!plans.some((plan) => plan.hasCoordinates)) return;
        const forecasts = await calendarRequest<{ forecasts: Record<string, PlanForecast> }>(`/forecast${range}`, { signal })
          .then((body) => body.forecasts, () => "failed" as const);
        if (!signal.aborted) setLoaded({ range, version, plans, forecasts, error: null });
      } catch (error) {
        if (signal.aborted) return;
        setLoaded({ range, version, plans: [], forecasts: null, error: error as CalendarRequestError });
      }
    }
    void load();
    return () => controller.abort();
  }, [range, version]);

  const current = loaded?.range === range ? loaded : null;
  return {
    plans: current?.plans ?? [],
    forecasts: current?.forecasts ?? null,
    error: current?.error ?? null,
    loading: current?.version !== version,
    reload: useCallback(() => setVersion((value) => value + 1), []),
  };
}

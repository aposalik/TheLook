import { addDays } from "./planned-outfits";
import { FORECAST_DAYS, type DayForecast } from "./weather";

export type PlanForecast =
  | { status: "ready"; forecast: DayForecast }
  | { status: "out_of_range" }
  | { status: "unavailable" };

export type ForecastTarget = { id: string; date: string; lat: number; lon: number };

const CONCURRENCY = 4;
const MAX_LOCATIONS = 24;

/** One day of slack each side: the place can already be on another date than UTC. */
function mayHaveForecast(date: string, now: Date): boolean {
  const utcToday = now.toISOString().slice(0, 10);
  return date >= addDays(utcToday, -1) && date <= addDays(utcToday, FORECAST_DAYS);
}

/** One request per distinct place covers all of its dates. A place that fails affects only its own plans. */
export async function loadPlanForecasts(
  targets: ForecastTarget[],
  fetchDays: (lat: number, lon: number) => Promise<DayForecast[]>,
  now = new Date(),
): Promise<Record<string, PlanForecast>> {
  const results: Record<string, PlanForecast> = {};
  const places = new Map<string, ForecastTarget[]>();
  for (const target of targets) {
    if (!mayHaveForecast(target.date, now)) {
      results[target.id] = { status: "out_of_range" };
      continue;
    }
    const key = `${target.lat},${target.lon}`;
    const place = places.get(key);
    if (place) place.push(target);
    else places.set(key, [target]);
  }

  const groups = [...places.values()];
  for (const target of groups.slice(MAX_LOCATIONS).flat()) results[target.id] = { status: "unavailable" };
  const queue = groups.slice(0, MAX_LOCATIONS);
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    for (let group = queue.shift(); group; group = queue.shift()) {
      const days = await fetchDays(group[0]!.lat, group[0]!.lon).catch(() => null);
      for (const target of group) {
        const forecast = days?.find((day) => day.date === target.date);
        results[target.id] = forecast ? { status: "ready", forecast } : { status: days ? "out_of_range" : "unavailable" };
      }
    }
  }));
  return results;
}

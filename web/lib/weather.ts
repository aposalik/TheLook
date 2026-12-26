/**
 * Open-Meteo weather helpers. No API key required.
 * Geocoding: https://geocoding-api.open-meteo.com
 * Forecast:  https://api.open-meteo.com
 * Forecast range: up to 16 days from today.
 */

export const FORECAST_DAYS = 16;

export type GeoResult = { name: string; lat: number; lon: number; country: string };
export type DayForecast = {
  date: string;
  tempMin: number;
  tempMax: number;
  tempCurrent?: number;
  condition: string;
  weatherCode: number;
};

// WMO weather code → human-readable condition
const WMO: Record<number, string> = {
  0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
  45: "Foggy", 48: "Icy fog",
  51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle",
  56: "Freezing drizzle", 57: "Freezing drizzle",
  61: "Light rain", 63: "Rain", 65: "Heavy rain",
  66: "Freezing rain", 67: "Freezing rain",
  71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains",
  80: "Rain showers", 81: "Rain showers", 82: "Heavy showers",
  85: "Snow showers", 86: "Heavy snow showers",
  95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Thunderstorm with hail",
};

/** `null` means the place does not exist. Throws when the service could not answer, which says nothing about the place. */
export async function geocode(location: string): Promise<GeoResult | null> {
  const cleaned = location.trim();
  if (!cleaned) return null;
  const parts = cleaned.split(",").map((s) => s.trim()).filter(Boolean);
  const queries = parts.length > 1 ? [parts[0]!, cleaned] : [cleaned];
  const countryHint = parts.length > 1 ? parts[parts.length - 1]!.toLowerCase() : null;

  let failed = false;
  for (const query of queries) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=5&language=en&format=json`;
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!res.ok) {
      failed = true;
      continue;
    }
    const data = await res.json() as {
      results?: Array<{ name: string; latitude: number; longitude: number; country?: string; country_code?: string }>;
    };
    const results = data.results ?? [];
    if (!results.length) continue;
    const matched = countryHint
      ? results.find(
          (r) =>
            r.country?.toLowerCase().includes(countryHint) ||
            r.country_code?.toLowerCase() === countryHint,
        ) ?? results[0]!
      : results[0]!;
    return {
      name: matched.name,
      lat: matched.latitude,
      lon: matched.longitude,
      country: matched.country ?? "",
    };
  }
  if (failed) throw new Error("Place lookup is unavailable right now. Please try again.");
  return null;
}

export async function reverseGeocode(lat: number, lon: number): Promise<string> {
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`;
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(6000) });
    if (res.ok) {
      const data = await res.json() as { city?: string; locality?: string; principalSubdivision?: string; countryName?: string };
      const city = data.city || data.locality || data.principalSubdivision;
      if (city && data.countryName) return `${city}, ${data.countryName}`;
      if (city) return city;
    }
  } catch {
    // fallback below
  }
  return `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
}

type ForecastResponse = {
  utc_offset_seconds?: number;
  current?: { temperature_2m?: number; weather_code?: number };
  daily?: { time: string[]; temperature_2m_max: number[]; temperature_2m_min: number[]; weathercode: number[] };
};

/**
 * Open-Meteo always returns `current` for right now, whichever date was asked for.
 * Only let it describe the day when that day is today at the forecast location.
 */
export function parseDayForecast(data: ForecastResponse, now = new Date()): DayForecast | null {
  const d = data.daily;
  if (!d?.time?.length) return null;
  const localToday = new Date(now.getTime() + (data.utc_offset_seconds ?? 0) * 1000).toISOString().slice(0, 10);
  const current = d.time[0] === localToday ? data.current : undefined;
  const code = current?.weather_code ?? d.weathercode[0] ?? 0;
  if (typeof d.temperature_2m_min[0] !== "number" || typeof d.temperature_2m_max[0] !== "number") return null;
  return {
    date: d.time[0]!,
    tempMin: Math.round(d.temperature_2m_min[0]),
    tempMax: Math.round(d.temperature_2m_max[0]),
    tempCurrent: typeof current?.temperature_2m === "number" ? Math.round(current.temperature_2m) : undefined,
    condition: WMO[code] ?? "Clear sky",
    weatherCode: code,
  };
}

/** Every forecast day, described by its daily outlook. Days Open-Meteo has not filled in yet are left out. */
export function parseForecastDays(data: ForecastResponse): DayForecast[] {
  const d = data.daily;
  return (d?.time ?? []).flatMap((date, index) => {
    const [tempMin, tempMax, weatherCode] = [d!.temperature_2m_min[index], d!.temperature_2m_max[index], d!.weathercode[index]];
    if (typeof tempMin !== "number" || typeof tempMax !== "number" || typeof weatherCode !== "number") return [];
    return [{ date, tempMin: Math.round(tempMin), tempMax: Math.round(tempMax), condition: WMO[weatherCode] ?? "Clear sky", weatherCode }];
  });
}

/** The whole forecast window for one place in a single request. Throws when the service is unavailable. */
export async function forecastDays(lat: number, lon: number): Promise<DayForecast[]> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,weathercode&timezone=auto&forecast_days=${FORECAST_DAYS}`;
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Forecast request failed with ${res.status}`);
  return parseForecastDays(await res.json() as ForecastResponse);
}

export async function forecast(lat: number, lon: number, date: string): Promise<DayForecast | null> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,weathercode&timezone=auto&start_date=${date}&end_date=${date}`;
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  return parseDayForecast(await res.json() as ForecastResponse);
}

import assert from "node:assert/strict";
import test from "node:test";
import { geocode, parseDayForecast, parseForecastDays } from "./weather";

const response = (date: string) => ({
  utc_offset_seconds: 10_800,
  current: { temperature_2m: 4.4, weather_code: 73 },
  daily: { time: [date], temperature_2m_max: [18.6], temperature_2m_min: [9.2], weathercode: [61] },
});
// 01:30 on 27 December in Istanbul, still the 26th in UTC.
const now = new Date("2026-12-26T22:30:00Z");

test("future forecasts ignore today's live conditions", () => {
  assert.deepEqual(parseDayForecast(response("2026-12-30"), now), {
    date: "2026-12-30", tempMin: 9, tempMax: 19, tempCurrent: undefined, condition: "Light rain", weatherCode: 61,
  });
});

test("today uses live conditions in the location's timezone", () => {
  assert.equal(parseDayForecast(response("2026-12-27"), now)?.condition, "Snow");
  assert.equal(parseDayForecast(response("2026-12-27"), now)?.tempCurrent, 4);
  assert.equal(parseDayForecast(response("2026-12-26"), now)?.tempCurrent, undefined);
});

test("a multi-day forecast skips days without data instead of reading them as 0 degrees", () => {
  const days = parseForecastDays({
    daily: {
      time: ["2026-12-27", "2026-12-28"],
      temperature_2m_max: [2.4, null as unknown as number],
      temperature_2m_min: [-3.6, null as unknown as number],
      weathercode: [85, null as unknown as number],
    },
  });
  assert.deepEqual(days, [{ date: "2026-12-27", tempMin: -4, tempMax: 2, condition: "Snow showers", weatherCode: 85 }]);
  assert.deepEqual(parseForecastDays({}), []);
});

test("a day without temperatures has no forecast", () => {
  const empty = response("2026-12-30");
  empty.daily.temperature_2m_max = [null as unknown as number];
  assert.equal(parseDayForecast(empty, now), null);
});

test("geocoding tells an outage apart from an unknown place", async (t) => {
  const found = { results: [{ name: "Paris", latitude: 48.85, longitude: 2.35, country: "France" }] };
  const answers = (...replies: Response[]) => t.mock.method(globalThis, "fetch", async () => replies.shift()!);
  answers(new Response("", { status: 503 }));
  await assert.rejects(geocode("Paris"));
  answers(Response.json({}), new Response("", { status: 429 }));
  await assert.rejects(geocode("Paris, France"));
  answers(Response.json({}));
  assert.equal(await geocode("Nowhere"), null);
  answers(new Response("", { status: 503 }), Response.json(found));
  assert.equal((await geocode("Paris, France"))?.name, "Paris");
});

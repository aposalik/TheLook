import assert from "node:assert/strict";
import test from "node:test";
import { parseDayForecast } from "./weather";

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

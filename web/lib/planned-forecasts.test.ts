import assert from "node:assert/strict";
import test from "node:test";
import { loadPlanForecasts, type ForecastTarget } from "./planned-forecasts";
import type { DayForecast } from "./weather";

const now = new Date("2026-12-26T12:00:00Z");
const day = (date: string): DayForecast => ({ date, tempMin: 1, tempMax: 5, condition: "Overcast", weatherCode: 3 });
const target = (id: string, date: string, lat = 41, lon = 29): ForecastTarget => ({ id, date, lat, lon });

test("plans in one place share a single request", async () => {
  let calls = 0;
  const results = await loadPlanForecasts([target("a", "2026-12-27"), target("b", "2026-12-28"), target("c", "2026-12-27")], async () => {
    calls += 1;
    return [day("2026-12-27"), day("2026-12-28")];
  }, now);
  assert.equal(calls, 1);
  assert.deepEqual(results.b, { status: "ready", forecast: day("2026-12-28") });
  assert.deepEqual(results.c, results.a);
});

test("past and distant dates are out of range without a request", async () => {
  const results = await loadPlanForecasts([target("past", "2026-12-20"), target("far", "2027-02-01")], async () => assert.fail("must not fetch"), now);
  assert.deepEqual(results, { past: { status: "out_of_range" }, far: { status: "out_of_range" } });
});

test("a date the service does not cover is out of range, not an error", async () => {
  const results = await loadPlanForecasts([target("edge", "2027-01-11")], async () => [day("2027-01-10")], now);
  assert.deepEqual(results.edge, { status: "out_of_range" });
});

test("one failing place leaves the others intact", async () => {
  const results = await loadPlanForecasts([target("bad", "2026-12-27", 1), target("good", "2026-12-27", 2)], async (lat) => {
    if (lat === 1) throw new Error("timeout");
    return [day("2026-12-27")];
  }, now);
  assert.equal(results.bad?.status, "unavailable");
  assert.equal(results.good?.status, "ready");
});

test("requests are bounded in concurrency and in number", async () => {
  let active = 0;
  let peak = 0;
  let calls = 0;
  const targets = Array.from({ length: 40 }, (_, index) => target(String(index), "2026-12-27", index));
  const results = await loadPlanForecasts(targets, async () => {
    calls += 1;
    peak = Math.max(peak, ++active);
    await new Promise((resolve) => setTimeout(resolve, 1));
    active -= 1;
    return [day("2026-12-27")];
  }, now);
  assert.equal(peak, 4);
  assert.equal(calls, 24);
  assert.equal(Object.keys(results).length, 40);
  assert.equal(results["39"]?.status, "unavailable");
});

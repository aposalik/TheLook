import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import {
  addDays, addMonths, buildPackingList, daysBetween, isCalendarDate, monthGrid, monthRange,
  parsePlanCreate, parsePlanPatch, parsePlanRange, PlanInputError, weekRange, type PlannedOutfit,
} from "./planned-outfits";

const lookId = "30000000-0000-4000-8000-000000000001";

test("only real calendar days are accepted", () => {
  for (const date of ["2026-12-31", "2028-02-29"]) assert.equal(isCalendarDate(date), true, date);
  for (const date of ["2026-02-30", "2027-02-29", "2026-13-01", "2026-00-10", "2026-1-1", "2026-12-31T00:00:00Z", "0099-01-01", 20261231, null]) {
    assert.equal(isCalendarDate(date), false, String(date));
  }
});

test("today follows the user's clock, not UTC", () => {
  const today = (timeZone: string) => execFileSync(process.execPath, ["-e",
    `process.stdout.write(require(${JSON.stringify(path.join(__dirname, "planned-outfits.js"))}).localToday(new Date("2026-12-26T22:30:00Z")))`,
  ], { env: { ...process.env, TZ: timeZone }, encoding: "utf8" });
  assert.equal(today("Europe/Istanbul"), "2026-12-27");
  assert.equal(today("America/New_York"), "2026-12-26");
});

test("day arithmetic crosses months, years and DST changes", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-29", 1), "2026-03-30");
  assert.equal(daysBetween("2026-03-01", "2026-04-01"), 31);
  assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
  assert.equal(addMonths("2027-01-15", -1), "2026-12-15");
});

test("weeks start on Monday, including for a Sunday", () => {
  assert.deepEqual(weekRange("2026-12-27"), { from: "2026-12-21", to: "2026-12-27" });
  assert.deepEqual(weekRange("2026-12-28"), { from: "2026-12-28", to: "2027-01-03" });
});

test("the month grid holds each day of the month once, under its weekday", () => {
  const grid = monthGrid("2026-11-18"); // 1 November 2026 is a Sunday.
  assert.deepEqual(grid[0], [null, null, null, null, null, null, "2026-11-01"]);
  assert.ok(grid.every((week) => week.length === 7));
  assert.equal(grid.flat().filter(Boolean).length, 30);
  assert.equal(monthGrid("2027-02-10").length, 4); // Monday 1 to Sunday 28.
  assert.deepEqual(monthRange("2028-02-10"), { from: "2028-02-01", to: "2028-02-29" });
});

test("ranges are ordered and at most 62 days", () => {
  const range = (from: string, to: string) => parsePlanRange(new URLSearchParams({ from, to }));
  assert.deepEqual(range("2026-12-01", "2027-01-31"), { from: "2026-12-01", to: "2027-01-31" });
  assert.throws(() => range("2026-12-01", "2027-02-01"), PlanInputError);
  assert.throws(() => range("2026-12-02", "2026-12-01"), PlanInputError);
  assert.throws(() => parsePlanRange(new URLSearchParams({ from: "2026-12-01" })), PlanInputError);
});

test("creating a plan normalises its fields", () => {
  assert.deepEqual(parsePlanCreate({
    lookId, dates: ["2026-12-31", "2026-12-30", "2026-12-31"], occasion: "  New \n Year ", notes: `a\r\nb${String.fromCharCode(0)} `,
    location: " ", packingTags: ["Carry-on", " carry-on ", "", "şemsiye"],
  }), {
    lookId, dates: ["2026-12-30", "2026-12-31"], occasion: "New Year", notes: "a\nb", location: null, packingTags: ["Carry-on", "şemsiye"],
  });
});

test("invalid plans are rejected", () => {
  const valid = { lookId, dates: ["2026-12-30"] };
  for (const body of [
    null, [], { ...valid, lookId: "1" }, { ...valid, dates: [] }, { ...valid, dates: "2026-12-30" }, { ...valid, dates: ["2026-02-30"] },
    { ...valid, dates: Array(32).fill("2026-12-30") }, { ...valid, occasion: "x".repeat(81) }, { ...valid, notes: 5 },
    { ...valid, location: { lat: 1 } }, { ...valid, packingTags: Array(21).fill("a") }, { ...valid, packingTags: ["x".repeat(41)] },
  ]) assert.throws(() => parsePlanCreate(body), PlanInputError, JSON.stringify(body));
});

test("a patch distinguishes omitted fields from cleared ones", () => {
  assert.deepEqual(parsePlanPatch({ notes: "", location: null }), { notes: null, location: null });
  assert.throws(() => parsePlanPatch({ user_id: "x" }), PlanInputError);
  assert.throws(() => parsePlanPatch({ date: null }), PlanInputError);
});

test("the packing list counts outfits per garment and merges tag spelling", () => {
  const plan = (items: Array<[string, string]>, packingTags: string[]) => ({
    packingTags, look: { items: items.map(([id, title]) => ({ id, title })) },
  }) as unknown as PlannedOutfit;
  assert.deepEqual(buildPackingList([
    plan([["jeans", "Jeans"], ["tee", "Tee"]], ["Carry-on"]),
    plan([["jeans", "Jeans"], ["jeans", "Jeans"]], ["carry-on", "gym"]),
  ]), {
    garments: [{ key: "jeans", label: "Jeans", count: 2 }, { key: "tee", label: "Tee", count: 1 }],
    tags: [{ key: "carry-on", label: "Carry-on", count: 2 }, { key: "gym", label: "gym", count: 1 }],
  });
});

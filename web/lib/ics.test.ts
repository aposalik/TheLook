import assert from "node:assert/strict";
import test from "node:test";
import { buildCalendar, foldLine, type CalendarEvent } from "./ics";

const event: CalendarEvent = {
  uid: "planned-outfit-1@thelook",
  date: "2026-12-31",
  updatedAt: new Date("2026-12-26T22:30:05.123Z"),
  summary: "Dinner",
};
const unfold = (text: string) => text.replace(/\r\n /g, "");
const property = (text: string, name: string) => unfold(text).split("\r\n").filter((line) => line.startsWith(name));

test("an all-day event ends on the following day, across a year boundary", () => {
  const calendar = buildCalendar([event]);
  assert.deepEqual(property(calendar, "DTSTART"), ["DTSTART;VALUE=DATE:20261231"]);
  assert.deepEqual(property(calendar, "DTEND"), ["DTEND;VALUE=DATE:20270101"]);
  assert.deepEqual(property(calendar, "DTSTAMP"), ["DTSTAMP:20261226T223005Z"]);
});

test("user text cannot inject properties or events", () => {
  const attack = `x\r\nATTACH:https://evil.test\nEND:VEVENT\rBEGIN:VALARM${String.fromCharCode(0, 11, 133)}`;
  const calendar = buildCalendar([{ ...event, uid: attack, summary: attack, description: attack, location: attack }]);
  assert.equal(property(calendar, "ATTACH").length, 0);
  assert.equal(property(calendar, "BEGIN:VALARM").length, 0);
  assert.equal(property(calendar, "END:VEVENT").length, 1);
  assert.doesNotMatch(calendar.replaceAll("\r\n", ""), /\p{Cc}/u);
});

test("escapes TEXT delimiters once", () => {
  const calendar = buildCalendar([{ ...event, description: "a\\b; c, d\r\ne" }]);
  assert.deepEqual(property(calendar, "DESCRIPTION"), ["DESCRIPTION:a\\\\b\\; c\\, d\\ne"]);
});

test("folds by octets without splitting Turkish characters or emoji", () => {
  const line = `SUMMARY:${"şığüöç İstanbul 🧥".repeat(20)}`;
  const folded = foldLine(line);
  for (const physical of folded.split("\r\n")) {
    assert.ok(Buffer.byteLength(physical) <= 75, `${Buffer.byteLength(physical)} octets`);
    assert.ok(physical.isWellFormed());
  }
  assert.equal(unfold(folded), line);
  assert.equal(foldLine("x".repeat(75)), "x".repeat(75));
});

test("every line ends in CRLF", () => {
  const calendar = buildCalendar([event, { ...event, description: "a\nb" }]);
  assert.ok(calendar.endsWith("END:VCALENDAR\r\n"));
  assert.equal(calendar.split("\n").length, calendar.split("\r\n").length);
});

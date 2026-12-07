import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DAY_NAMES, EMPTY_WEEK, SLOTS_PER_DAY, WEEK_SLOTS, hasBusy, hoursBusy, isBusy, isMonday, isWeek, mixWeeks,
  mondayOf, rangeLabel, setBusy, shiftWeek, slotAt, slotLabel, weekLabel,
} from "../app/parts/week.js";

const pad = (start) => start + "0".repeat(336 - start.length);

test("a week is 336 zeros and ones", () => {
  assert.deepEqual([SLOTS_PER_DAY, WEEK_SLOTS, EMPTY_WEEK.length, DAY_NAMES.length], [48, 336, 336, 7]);
  assert.equal(isWeek(EMPTY_WEEK), true);
  for (const bad of ["0".repeat(335), "0".repeat(337), pad("2"), null, 336]) assert.equal(isWeek(bad), false);
});

test("blocks are counted from Monday midnight", () => {
  assert.equal(slotAt(1, 18), 66);
  const week = setBusy(EMPTY_WEEK, 66, true);
  assert.equal(week[66], "1");
  assert.equal(isBusy(week, 66), true);
  assert.equal(hasBusy(week), true);
  assert.equal(hasBusy(EMPTY_WEEK), false);
  assert.equal(setBusy(week, 66, false), EMPTY_WEEK);
});

test("mixing marks the blocks that differ, and mixing again gives the other week back", () => {
  const usual = pad("1100"), wanted = pad("1010");
  assert.equal(mixWeeks(usual, wanted), pad("0110"));
  assert.equal(mixWeeks(usual, mixWeeks(usual, wanted)), wanted);
});

test("hours are counted inside the hours shown", () => {
  let week = EMPTY_WEEK;
  for (const slot of [2, 16, 17, 18]) week = setBusy(week, slotAt(0, slot), true);
  assert.equal(hoursBusy(week, 16, 44, [0, 1, 2, 3, 4, 5, 6]), 1.5);
  assert.equal(hoursBusy(week, 0, 48, [0]), 2);
});

test("a week is named by its Monday", () => {
  assert.equal(mondayOf(new Date(2026, 11, 7)), "2026-12-07");
  assert.equal(mondayOf(new Date(2026, 11, 13, 23, 59)), "2026-12-07");
  assert.equal(mondayOf(new Date(2026, 11, 14)), "2026-12-14");
  assert.equal(isMonday("2026-12-07"), true);
  for (const bad of ["2026-12-08", "2026-02-30", "12/07/2026", "", null]) assert.equal(isMonday(bad), false);
});

test("weeks step by calendar days, across a new year and a clock change", () => {
  assert.equal(shiftWeek("2026-12-28", 1), "2027-01-04");
  assert.equal(shiftWeek("2027-03-08", 1), "2027-03-15");
  assert.equal(shiftWeek("2027-03-15", -1), "2027-03-08");
  assert.equal(shiftWeek("2026-12-07", 0), "2026-12-07");
});

test("times are worded the way people say them", () => {
  assert.deepEqual([0, 16, 17, 24, 44, 48].map(slotLabel), ["12 AM", "8 AM", "8:30 AM", "12 PM", "10 PM", "12 AM"]);
  assert.equal(rangeLabel(34, 36), "5 – 6 PM");
  assert.equal(rangeLabel(19, 22), "9:30 – 11 AM");
  assert.equal(rangeLabel(22, 26), "11 AM – 1 PM");
  assert.equal(weekLabel("2026-12-07"), "Week of Dec 7");
});

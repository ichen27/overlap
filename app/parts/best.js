// The numbers behind a schedule's map and its best times. No page and no server here, so
// everything in this file is tested directly (tests/best.test.mjs).
//
// "People" below are the people the map covers: those who have joined the schedule and saved a
// usual week. Someone who has filled in nothing is never passed in, so is never counted as free.
import { WEEK_SLOTS, isBusy, slotAt } from "./week.js";

/** How many of these weeks are busy in each of the 336 blocks. */
export function countBusy(weeks) {
  const counts = new Array(WEEK_SLOTS).fill(0);
  for (const week of weeks) for (let index = 0; index < WEEK_SLOTS; index++) if (isBusy(week, index)) counts[index]++;
  return counts;
}

/** The shade of a block, 0 (nobody busy) to 5 (everyone the map covers). */
export function heatStep(count, covered) {
  if (!count) return 0;
  if (covered <= 1) return 5;
  return 1 + Math.round(((count - 1) / (covered - 1)) * 4);
}

/**
 * Every stretch of a day in which a meeting of `length` half hours has nobody busy, or exactly
 * one person busy. A run spans from its first possible start to its last possible start plus
 * the meeting's length. Sorted: nobody busy first, then longer, then earlier.
 */
export function freeRuns({ people, days, startSlot, endSlot, length }) {
  const runs = [];
  if (people.length === 0) return runs;
  for (const day of days) {
    let run = null;
    for (let start = startSlot; start + length <= endSlot; start++) {
      const busy = people.filter((person) => {
        for (let slot = start; slot < start + length; slot++) if (isBusy(person.week, slotAt(day, slot))) return true;
        return false;
      });
      const who = busy.length === 1 ? busy[0].id : busy.length === 0 ? "" : null;
      if (run && who !== null && run.who === who) {
        run.end = start + length;
        continue;
      }
      if (run) runs.push(run);
      run =
        who === null
          ? null
          : { who, day, start, end: start + length, without: busy.length ? { id: busy[0].id, name: busy[0].name } : null };
    }
    if (run) runs.push(run);
  }
  return runs
    .map(({ day, start, end, without }) => ({ day, start, end, without }))
    .sort(
      (a, b) =>
        Number(a.without !== null) - Number(b.without !== null) ||
        b.end - b.start - (a.end - a.start) ||
        a.day - b.day ||
        a.start - b.start,
    );
}

/** The times to list: those with nobody busy, and one-person times when there are under three. */
export function bestTimes(runs, most = 5) {
  const free = runs.filter((run) => run.without === null).slice(0, most);
  if (free.length >= 3) return free;
  return [...free, ...runs.filter((run) => run.without !== null).slice(0, most - free.length)];
}

/** The blocks inside times when nobody is busy, which the map outlines. */
export function outlined(runs) {
  const blocks = new Set();
  for (const run of runs)
    if (run.without === null) for (let slot = run.start; slot < run.end; slot++) blocks.add(slotAt(run.day, slot));
  return blocks;
}

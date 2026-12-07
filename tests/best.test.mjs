import assert from "node:assert/strict";
import { test } from "node:test";
import { bestTimes, countBusy, freeRuns, heatStep, outlined } from "../app/parts/best.js";
import { EMPTY_WEEK, setBusy, slotAt } from "../app/parts/week.js";

const weekWith = (blocks) => blocks.reduce((week, [day, start, end]) => {
  for (let slot = start; slot < end; slot++) week = setBusy(week, slotAt(day, slot), true);
  return week;
}, EMPTY_WEEK);
const A = { id: "a", name: "Ana", week: weekWith([[0, 16, 20]]) }; // Monday 8 to 10 AM
const B = { id: "b", name: "Ben", week: weekWith([[0, 20, 24]]) }; // Monday 10 AM to noon
const monday = { days: [0], startSlot: 16, endSlot: 32, length: 2 };

test("counts how many are busy in each block", () => {
  const counts = countBusy([A.week, B.week, A.week]);
  assert.equal(counts.length, 336);
  assert.deepEqual([counts[16], counts[20], counts[24]], [2, 1, 0]);
});

test("shades run from none to everyone in five steps", () => {
  assert.deepEqual(
    [[0, 5], [1, 5], [3, 5], [5, 5], [2, 3], [1, 2], [2, 2], [10, 20]].map(([c, n]) => heatStep(c, n)),
    [0, 1, 3, 5, 3, 1, 5, 3],
  );
  assert.equal(heatStep(1, 1), 5);
  assert.equal(heatStep(0, 0), 0);
});

test("runs: everyone free first, then one person missing, longest first", () => {
  assert.deepEqual(freeRuns({ people: [A, B], ...monday }), [
    { day: 0, start: 24, end: 32, without: null },
    { day: 0, start: 20, end: 25, without: { id: "b", name: "Ben" } },
    { day: 0, start: 16, end: 20, without: { id: "a", name: "Ana" } },
  ]);
});

test("fewer than three free times are filled with one-person times", () => {
  const runs = freeRuns({ people: [A, B], ...monday });
  assert.equal(bestTimes(runs).length, 3);
  assert.deepEqual(bestTimes(runs, 2).map((time) => time.start), [24, 20]);
});

test("three or more free times are listed alone", () => {
  const free = { id: "c", name: "Cy", week: EMPTY_WEEK };
  const runs = freeRuns({ people: [A, free], days: [0, 1, 2], startSlot: 16, endSlot: 32, length: 2 });
  assert.equal(bestTimes(runs).length, 3);
  assert.equal(bestTimes(runs).every((time) => time.without === null), true);
});

test("only free runs are outlined", () => {
  const blocks = outlined(freeRuns({ people: [A, B], ...monday }));
  assert.equal(blocks.size, 8);
  assert.equal(blocks.has(slotAt(0, 24)) && blocks.has(slotAt(0, 31)) && !blocks.has(slotAt(0, 23)), true);
});

test("nobody covered means no times, not a free week", () => {
  assert.deepEqual(freeRuns({ people: [], ...monday }), []);
  assert.deepEqual(bestTimes([]), []);
  assert.equal(outlined([]).size, 0);
});

test("a meeting longer than the hours shown lists nothing", () => {
  assert.deepEqual(freeRuns({ people: [A], days: [0], startSlot: 16, endSlot: 18, length: 4 }), []);
});

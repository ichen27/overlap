// From what the server sends about a schedule to what its screen draws and says.
import assert from "node:assert/strict";
import { test } from "node:test";
import { heatStep } from "../app/parts/best.js";
import { chosenPeople } from "../app/parts/teams.js";
import { blockDetail, coverLine, mapOf, outlineClass, peopleLines, timeLine } from "../app/parts/view.js";
import { EMPTY_WEEK, setBusy } from "../app/parts/week.js";

const busyAt = (...slots) => slots.reduce((week, slot) => setBusy(week, slot, true), EMPTY_WEEK);

// People as GET /api/schedules/:id sends them.
const joined = (id, name) => (busy, more = {}) => ({
  id,
  name,
  state: "joined",
  covered: busy !== null,
  usualAt: busy === null ? null : "2026-12-01T10:00:00.000Z",
  usualSemester: busy === null ? null : "Fall 2026",
  busy,
  ...more,
});
const ana = joined("m-ana", "Ana");
const ben = joined("m-ben", "Ben Ito");
const riley = joined("m-riley", "Riley Tran");
const sam = joined("m-sam", "Sam Rivera");
const invited = (id, name) => ({ id, name, state: "invited", covered: false, usualAt: null, usualSemester: null, busy: null });
const schedule = (people) => ({
  id: "s1",
  name: "Client team",
  maker: { id: "m-ana", name: "Ana" },
  mine: true,
  link: "0".repeat(32),
  startSlot: 16,
  endSlot: 44,
  weekend: false,
  week: "2026-12-07",
  people,
});

test("the map covers only people with a week, and names the rest", () => {
  const map = mapOf(schedule([ana(busyAt(16)), ben(busyAt(16, 20)), riley(null)]), 2);
  assert.deepEqual([map.covered.length, map.notCovered.map((p) => p.name)], [2, ["Riley Tran"]]);
  assert.deepEqual([map.counts[16], map.counts[20], map.counts[24]], [2, 1, 0]);
  assert.equal(coverLine(map), "Covers 2 of 3 people. Riley Tran has not filled in a week and is left out.");
  assert.deepEqual(map.days, [0, 1, 2, 3, 4]);
});

test("nobody covered: nothing shaded, nothing outlined, and it says so", () => {
  const map = mapOf(schedule([riley(null)]), 2);
  assert.deepEqual([Math.max(...map.counts), map.outlined.size, map.best.length], [0, 0, 0]);
  assert.equal(coverLine(map), "Nobody in this schedule has filled in a week yet.");
});

test("one person covered: their busy blocks are the darkest step and the rest is free", () => {
  const map = mapOf(schedule([ana(busyAt(16))]), 2);
  assert.equal(heatStep(map.counts[16], map.covered.length), 5);
  assert.equal(map.best[0].without, null);
  assert.equal(map.outlined.has(16), false);
  assert.equal(map.outlined.has(18), true);
  assert.equal(coverLine(map), "Covers the one person in it so far.");
});

test("the wording of who is left out", () => {
  const all = mapOf(schedule([ana(EMPTY_WEEK), ben(EMPTY_WEEK), riley(EMPTY_WEEK)]), 2);
  assert.equal(coverLine(all), "Covers all 3 people.");
  const two = mapOf(schedule([ana(EMPTY_WEEK), riley(null), sam(null)]), 2);
  assert.equal(coverLine(two), "Covers 1 of 3 people. Riley Tran and Sam Rivera have not filled in a week and are left out.");
  const four = mapOf(schedule([ana(EMPTY_WEEK), riley(null), sam(null), joined("m-x", "Xu Li")(null), joined("m-y", "")(null)]), 2);
  assert.equal(coverLine(four), "Covers 1 of 5 people. Riley Tran, Sam Rivera and 2 others have not filled in a week and are left out.");
  const three = mapOf(schedule([ana(EMPTY_WEEK), riley(null), sam(null), joined("m-x", "Xu Li")(null)]), 2);
  assert.match(coverLine(three), /Riley Tran, Sam Rivera and 1 other have not filled in a week and are left out\.$/);
});

test("someone invited is left out for not having joined, which is not the same as an empty week", () => {
  const one = mapOf(schedule([ana(EMPTY_WEEK), invited("m-dee", "Dee")]), 2);
  assert.equal(coverLine(one), "Covers 1 of 2 people. Dee has not joined yet and is left out.");
  const mixed = mapOf(schedule([ana(EMPTY_WEEK), riley(null), invited("m-dee", "Dee")]), 2);
  assert.equal(coverLine(mixed), "Covers 1 of 3 people. Riley Tran and Dee have not joined or not filled in a week, and are left out.");
  const none = mapOf(schedule([invited("m-dee", "Dee")]), 2);
  assert.equal(coverLine(none), "Nobody in this schedule has filled in a week yet.");
});

test("a week that is not a week is never drawn as free", () => {
  // Whatever the server sent, only a real week counts as covered.
  const map = mapOf(schedule([ana(EMPTY_WEEK), ben("0101"), riley(undefined)]), 2);
  assert.deepEqual([map.covered.map((p) => p.id), map.notCovered.length], [["m-ana"], 2]);
});

test("a block says who is busy and who is free", () => {
  const map = mapOf(schedule([ana(busyAt(16)), ben(EMPTY_WEEK), riley(null), joined("m-z", " ")(EMPTY_WEEK)]), 2);
  assert.deepEqual(blockDetail(map, 16), { when: "Mon 8 – 8:30 AM", busy: ["Ana"], free: ["Ben Ito", "A member"] });
  assert.deepEqual(blockDetail(map, 48 + 43).when, "Tue 9:30 – 10 PM");
});

test("a time is worded with who it leaves out", () => {
  assert.deepEqual(timeLine({ day: 4, start: 30, end: 44, without: null }), { when: "Fri 3 – 10 PM", note: "everyone free" });
  assert.deepEqual(timeLine({ day: 0, start: 20, end: 25, without: { id: "b", name: "Ben Ito" } }), {
    when: "Mon 10 AM – 12:30 PM",
    note: "without Ben",
  });
  assert.equal(timeLine({ day: 0, start: 20, end: 25, without: { id: "b", name: "" } }).note, "without A member");
});

test("the weekend is shown only when the schedule says so", () => {
  assert.equal(mapOf({ ...schedule([ana(EMPTY_WEEK)]), weekend: true }, 2).days.length, 7);
});

test("hours with no room for the meeting list no times and break nothing", () => {
  const map = mapOf({ ...schedule([ana(EMPTY_WEEK)]), startSlot: 20, endSlot: 22 }, 4);
  assert.deepEqual([map.best, map.outlined.size], [[], 0]);
});

test("people are listed covered first, then joined, then invited, each with where they stand", () => {
  const people = [invited("m-dee", "Dee"), riley(null), ben(busyAt(1), { usualSemester: "Spring 2026" }), ana(EMPTY_WEEK)];
  const lines = peopleLines(mapOf(schedule(people), 2), { myId: "m-ana", semester: "Fall 2026" });
  assert.deepEqual(
    lines.map((line) => [line.id, line.name, line.note, line.covered]),
    [
      ["m-ben", "Ben Ito", "from Spring 2026", true],
      ["m-ana", "Ana (you)", "filled in", true],
      ["m-riley", "Riley Tran", "has not filled in a week", false],
      ["m-dee", "Dee", "invited, not joined yet", false],
    ],
  );
  // Without knowing which semester it is, nothing is said about semesters.
  assert.equal(peopleLines(mapOf(schedule(people), 2), { myId: "", semester: null })[0].note, "filled in");
});

test("the people ticked under the teams ticked, each once", () => {
  const teams = [
    { id: "a", label: "Alder", people: [{ id: "m-ben", name: "Ben" }, { id: "m-cy", name: "Cy" }] },
    { id: "b", label: "Birch", people: [{ id: "m-cy", name: "Cy" }, { id: "m-dee", name: "Dee" }] },
  ];
  assert.deepEqual(chosenPeople(teams, [], []), []);
  assert.deepEqual(chosenPeople(teams, ["a", "b"], []).map((p) => p.id), ["m-ben", "m-cy", "m-dee"]);
  // Cy unticked under Alder is still invited through Birch; unticked under both, not at all.
  assert.deepEqual(chosenPeople(teams, ["a", "b"], ["a/m-cy"]).map((p) => p.id), ["m-ben", "m-cy", "m-dee"]);
  assert.deepEqual(chosenPeople(teams, ["a", "b"], ["a/m-cy", "b/m-cy"]).map((p) => p.id), ["m-ben", "m-dee"]);
  assert.deepEqual(chosenPeople(teams, ["b"], ["a/m-ben"], ["m-dee"]).map((p) => p.id), ["m-cy"]);
});

test("a free stretch is outlined once, around the whole of it", () => {
  // Ana is busy 9 to 10 on Monday, so with hours 8 AM to 11 AM a one-hour meeting fits 8–9 and 10–11.
  const map = mapOf({ ...schedule([ana(busyAt(18, 19))]), startSlot: 16, endSlot: 22 }, 2);
  const classes = [16, 17, 18, 19, 20, 21].map((slot) => outlineClass(map, slot, 16, 22));
  assert.deepEqual(classes, [" ov-free ov-free-top", " ov-free ov-free-end", "", "", " ov-free ov-free-top", " ov-free ov-free-end"]);
  // A stretch of one block is both its top and its end; a block in the middle is neither.
  const half = mapOf({ ...schedule([ana(busyAt(17))]), startSlot: 16, endSlot: 20 }, 1);
  assert.equal(outlineClass(half, 16, 16, 20), " ov-free ov-free-top ov-free-end");
  assert.equal(outlineClass(mapOf(schedule([ana(EMPTY_WEEK)]), 2), 20, 16, 44), " ov-free");
  // The outline never runs from the end of one day into the start of the next.
  const whole = mapOf({ ...schedule([ana(EMPTY_WEEK)]), startSlot: 0, endSlot: 48 }, 2);
  assert.equal(outlineClass(whole, 47, 0, 48), " ov-free ov-free-end");
  assert.equal(outlineClass(whole, 48, 0, 48), " ov-free ov-free-top");
});

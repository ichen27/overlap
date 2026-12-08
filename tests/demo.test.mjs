// The demo: a made-up schedule drawn by the same code as a real one, saved nowhere.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEMO_PEOPLE, demoSchedule } from "../app/parts/demo.js";
import { coverLine, mapOf, timeLine } from "../app/parts/view.js";
import { isWeek } from "../app/parts/week.js";

const monday = "2026-12-07";

test("the demo schedule has the shape the server sends for a schedule", () => {
  const schedule = demoSchedule(monday);
  assert.equal(schedule.week, monday);
  assert.equal(schedule.mine, false);
  assert.equal(schedule.weekend, false);
  assert.ok(schedule.startSlot < schedule.endSlot);
  for (const person of schedule.people) {
    assert.ok(person.id.startsWith("demo-"), `${person.name} has a demo ID`);
    if (person.covered) assert.ok(isWeek(person.busy), `${person.name} has a whole week`);
    else assert.equal(person.busy, null);
  }
});

test("the demo shows every kind of person a real schedule can have", () => {
  const people = demoSchedule(monday).people;
  assert.ok(people.filter((person) => person.covered).length >= 4);
  assert.ok(people.some((person) => person.state === "joined" && !person.covered), "someone who joined and has no week");
  assert.ok(people.some((person) => person.state === "invited"), "someone invited");
  assert.equal(people.length, DEMO_PEOPLE.length);
});

test("the demo has times everyone is free and times that leave one person out", () => {
  const map = mapOf(demoSchedule(monday), 2);
  const lines = map.best.map(timeLine);
  assert.ok(lines.some((line) => line.note === "everyone free"), JSON.stringify(lines));
  const longer = mapOf(demoSchedule(monday), 4).best.map(timeLine);
  assert.ok(longer.some((line) => line.note.startsWith("without ")), JSON.stringify(longer));
});

test("the line under the demo's name says who it leaves out", () => {
  assert.match(coverLine(mapOf(demoSchedule(monday), 2)), /^Covers 4 of 6 people\./);
});

test("the demo is the same every time, whatever the week", () => {
  const one = demoSchedule(monday);
  const other = demoSchedule("2027-01-04");
  assert.deepEqual(
    one.people.map((person) => person.busy),
    other.people.map((person) => person.busy),
  );
});

// From what the server sends about a schedule to what its screen draws and says. No page here,
// so everything in this file is tested directly (tests/view.test.mjs).
import { shownName } from "./api.js";
import { bestTimes, countBusy, freeRuns, outlined } from "./best.js";
import { DAY_NAMES, isBusy, isWeek, rangeLabel } from "./week.js";

const WEEKDAYS = [0, 1, 2, 3, 4];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

/**
 * A schedule as GET /api/schedules/:id answers it, for a meeting of `length` half hours.
 * `covered` are the people whose week was sent: those who have joined and saved a usual week.
 * Only they are counted. Everyone else is in `notCovered` and is never drawn as free.
 */
export function mapOf(schedule, length) {
  const people = Array.isArray(schedule.people) ? schedule.people : [];
  const covered = people.filter((person) => isWeek(person.busy));
  const notCovered = people.filter((person) => !isWeek(person.busy));
  const days = schedule.weekend ? ALL_DAYS : WEEKDAYS;
  const runs = freeRuns({
    people: covered.map((person) => ({ id: person.id, name: person.name, week: person.busy })),
    days,
    startSlot: schedule.startSlot,
    endSlot: schedule.endSlot,
    length,
  });
  return {
    days,
    covered,
    notCovered,
    counts: countBusy(covered.map((person) => person.busy)),
    runs,
    best: bestTimes(runs),
    outlined: outlined(runs),
  };
}

/** "Ana", "Ana and Ben", "Ana, Ben and 2 others". */
function namesOf(people) {
  const names = people.map((person) => shownName(person.name));
  if (names.length <= 2) return names.join(" and ");
  const others = names.length - 2;
  return `${names[0]}, ${names[1]} and ${others} ${others === 1 ? "other" : "others"}`;
}

/** The sentence under a schedule's name: how many people the map covers, and who it does not. */
export function coverLine(map) {
  const total = map.covered.length + map.notCovered.length;
  if (map.covered.length === 0) return "Nobody in this schedule has filled in a week yet.";
  if (map.notCovered.length === 0) return total === 1 ? "Covers the one person in it so far." : `Covers all ${total} people.`;
  const out = map.notCovered;
  const invited = out.filter((person) => person.state === "invited").length;
  const one = out.length === 1;
  const why =
    invited === 0
      ? `${one ? "has" : "have"} not filled in a week and ${one ? "is" : "are"} left out`
      : invited === out.length
        ? `${one ? "has" : "have"} not joined yet and ${one ? "is" : "are"} left out`
        : "have not joined or not filled in a week, and are left out";
  return `Covers ${map.covered.length} of ${total} people. ${namesOf(out)} ${why}.`;
}

/** One half hour: when it is, and which of the covered people are busy and free then. */
export function blockDetail(map, index) {
  const day = Math.floor(index / 48);
  const slot = index % 48;
  const names = (busy) => map.covered.filter((person) => isBusy(person.busy, index) === busy).map((person) => shownName(person.name));
  return { when: `${DAY_NAMES[day]} ${rangeLabel(slot, slot + 1)}`, busy: names(true), free: names(false) };
}

/** A time from the best times, in words. */
export function timeLine(time) {
  return {
    when: `${DAY_NAMES[time.day]} ${rangeLabel(time.start, time.end)}`,
    // A person is named by their first word. Someone with no name is "A member", whole.
    note: time.without ? `without ${String(time.without.name ?? "").trim().split(/\s+/)[0] || shownName("")}` : "everyone free",
  };
}

/**
 * The people of a schedule in the order they are listed: covered, then joined with no week,
 * then invited, each with a note on where they stand. `semester` is the current one when Slice
 * OS says which it is; a usual week saved in another is named for it.
 */
export function peopleLines(map, { myId, semester }) {
  const line = (person, note, covered) => ({
    id: person.id,
    name: `${shownName(person.name)}${person.id === myId ? " (you)" : ""}`,
    note,
    covered,
    person,
  });
  return [
    ...map.covered.map((person) =>
      line(person, semester && person.usualSemester && person.usualSemester !== semester ? `from ${person.usualSemester}` : "filled in", true),
    ),
    ...map.notCovered.filter((person) => person.state !== "invited").map((person) => line(person, "has not filled in a week", false)),
    ...map.notCovered.filter((person) => person.state === "invited").map((person) => line(person, "invited, not joined yet", false)),
  ];
}

/**
 * The classes that outline a block inside a time everyone is free. A stretch of such blocks in
 * one day gets one outline around the whole of it: its first block draws the top, its last the
 * bottom. `startSlot` and `endSlot` are the hours the map shows.
 */
export function outlineClass(map, index, startSlot, endSlot) {
  if (!map.outlined.has(index)) return "";
  const slot = index % 48;
  const top = slot === startSlot || !map.outlined.has(index - 1);
  const end = slot === endSlot - 1 || !map.outlined.has(index + 1);
  return ` ov-free${top ? " ov-free-top" : ""}${end ? " ov-free-end" : ""}`;
}

// The demo: a made-up client team and their weeks, in the shape GET /api/schedules/:id answers,
// so the demo screen draws it with the same code as a real schedule. Nothing here is saved or
// sent anywhere, and nobody in it is a real member. Tested in tests/demo.test.mjs.
import { EMPTY_WEEK, setBusy, slotAt } from "./week.js";

const MON = 0;
const TUE = 1;
const WED = 2;
const THU = 3;
const FRI = 4;

/** A week busy on these days from one time to another, written as hours such as 9.5 for 9:30 AM. */
function weekOf(...times) {
  let week = EMPTY_WEEK;
  for (const [days, from, to] of times)
    for (const day of days)
      for (let slot = from * 2; slot < to * 2; slot++) week = setBusy(week, slotAt(day, slot), true);
  return week;
}

/**
 * Six made-up people on a made-up client team. Each has a short line on why their week looks the
 * way it does, which the demo shows beside them. Four have filled in a usual week, one has joined
 * and not filled one in, and one has been invited and not joined.
 */
export const DEMO_PEOPLE = [
  {
    id: "demo-maya",
    name: "Maya Chen",
    role: "Project lead",
    why: "Classes most mornings, a campus job Monday and Wednesday afternoons, a Monday evening meeting, away Friday afternoon.",
    busy: weekOf([[MON, WED, FRI], 9, 10.5], [[TUE, THU], 11, 12.5], [[MON, WED], 14, 17], [[FRI], 15, 22], [[MON], 18, 20]),
  },
  {
    id: "demo-jordan",
    name: "Jordan Ellis",
    role: "Consultant",
    why: "Late-morning classes, club practice Tuesday and Thursday evenings, a study group Wednesday night.",
    busy: weekOf([[MON, WED, FRI], 10, 12], [[TUE, THU], 9.5, 11], [[TUE, THU], 18, 21], [[WED], 19.5, 22]),
  },
  {
    id: "demo-priya",
    name: "Priya Nair",
    role: "Consultant",
    why: "Afternoon labs, an early Monday class and a Wednesday evening seminar.",
    busy: weekOf([[MON, WED, FRI], 13, 15], [[TUE, THU], 14, 15.5], [[WED], 18, 20], [[MON], 8, 9.5]),
  },
  {
    id: "demo-sam",
    name: "Sam Okafor",
    role: "Consultant",
    why: "Midday classes, the gym late Tuesday afternoon, shifts Friday morning and Monday night, tutoring Thursday evening.",
    busy: weekOf([[TUE, THU], 12.5, 14], [[MON, WED], 15.5, 17], [[TUE], 16.5, 18], [[FRI], 9, 12], [[THU], 17, 19], [[MON], 20, 22]),
  },
  {
    id: "demo-lena",
    name: "Lena Ruiz",
    role: "Consultant",
    why: "Joined the schedule but has not filled in a week yet, so the map leaves her out.",
    busy: null,
  },
  {
    id: "demo-theo",
    name: "Theo Grant",
    role: "Analyst",
    why: "Invited and has not joined yet. Nobody sees an invited person's times.",
    busy: null,
    invited: true,
  },
];

/** The demo schedule for the week that starts on `monday`, as the server would send it. */
export function demoSchedule(monday) {
  return {
    id: "demo",
    name: "Northwind Outfitters kickoff",
    maker: { id: "demo-maya", name: "Maya Chen" },
    mine: false,
    link: "",
    startSlot: 16,
    endSlot: 44,
    weekend: false,
    week: monday,
    people: DEMO_PEOPLE.map((person) => {
      const covered = !person.invited && person.busy !== null;
      return {
        id: person.id,
        name: person.name,
        state: person.invited ? "invited" : "joined",
        covered,
        usualAt: covered ? "2026-12-01T15:00:00.000Z" : null,
        usualSemester: null,
        busy: covered ? person.busy : null,
      };
    }),
  };
}

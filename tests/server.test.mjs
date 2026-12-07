// The server's rules: whose week is kept, and who is sent whose. Every refusal is tested here.
// The server code runs as scripts/local-slice.mjs describes: built as Slice OS builds it, with a
// SQLite database in memory, one per test.
import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_WEEK, setBusy } from "../app/parts/week.js";
import { asMember, loadServer, localDatabase } from "../scripts/local-slice.mjs";

const server = await loadServer();

const GONE = "This schedule is gone, or you are not in it.";
const MAKER_ONLY = "Only the person who made this schedule can change it.";
const LINK_GONE = "This link no longer works. Ask whoever sent it for a new one.";
const WEEK = "2026-12-07";

/** A week busy in these blocks and free in the rest. */
const busyAt = (...slots) => slots.reduce((week, slot) => setBusy(week, slot, true), EMPTY_WEEK);

/** A database of its own and the four members asking of it. */
function start() {
  const db = localDatabase();
  const member = (id, name) => asMember(server, db, { id, name });
  return {
    db,
    ana: member("m-ana", "Ana"),
    ben: member("m-ben", "Ben"),
    cy: member("m-cy", "Cy"),
    dee: member("m-dee", "Dee"),
  };
}

/** A schedule Ana made, and its link. */
async function made(ana, name = "Client team", more = {}) {
  const { id } = (await ana("POST", "/api/schedules", { name, ...more })).body;
  const { link } = (await ana("GET", `/api/schedules/${id}?week=${WEEK}`)).body;
  return { id, link };
}

const person = (schedule, id) => schedule.people.find((one) => one.id === id);

test("a usual week is saved and read back", async () => {
  const { ana } = start();
  assert.deepEqual((await ana("GET", "/api/me")).body, {
    id: "m-ana",
    name: "Ana",
    usual: null,
    usualAt: null,
    usualSemester: null,
  });
  assert.deepEqual(await ana("PUT", "/api/me/usual", { week: "0101" }), {
    status: 400,
    body: { error: "Send the week as 336 zeros and ones." },
  });
  const saved = await ana("PUT", "/api/me/usual", { week: busyAt(16, 17), semester: "Fall 2026" });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.usual, busyAt(16, 17));
  assert.equal(saved.body.usualSemester, "Fall 2026");
  assert.match(saved.body.usualAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal((await ana("GET", "/api/me")).body.usual, busyAt(16, 17));
  // A semester that is not a short piece of text is dropped, and the week is still saved.
  assert.equal((await ana("PUT", "/api/me/usual", { week: EMPTY_WEEK, semester: "x".repeat(41) })).body.usualSemester, null);
});

test("one week's changes need a usual week, a Monday, and vanish when empty", async () => {
  const { db, ana } = start();
  assert.deepEqual(await ana("PUT", `/api/me/weeks/${WEEK}`, { changes: busyAt(3) }), {
    status: 409,
    body: { error: "Fill in your usual week first." },
  });
  await ana("PUT", "/api/me/usual", { week: busyAt(5) });
  for (const notMonday of ["2026-12-08", "2026-02-30", "next-week"]) {
    assert.deepEqual(await ana("PUT", `/api/me/weeks/${notMonday}`, { changes: busyAt(3) }), {
      status: 400,
      body: { error: "That is not the Monday of a week." },
    });
    assert.equal((await ana("GET", `/api/me/weeks/${notMonday}`)).status, 400);
  }
  assert.equal((await ana("PUT", `/api/me/weeks/${WEEK}`, { changes: "1" })).status, 400);
  assert.deepEqual((await ana("PUT", `/api/me/weeks/${WEEK}`, { changes: busyAt(3) })).body, {
    week: busyAt(3, 5),
    changes: busyAt(3),
  });
  assert.deepEqual((await ana("GET", `/api/me/weeks/${WEEK}`)).body, { week: busyAt(3, 5), changes: busyAt(3) });
  await ana("PUT", `/api/me/weeks/${WEEK}`, { changes: EMPTY_WEEK });
  assert.deepEqual((await ana("GET", `/api/me/weeks/${WEEK}`)).body, { week: busyAt(5), changes: EMPTY_WEEK });
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM week_changes").first()).n, 0);
});

test("people in a schedule see each other's week for the week asked", async () => {
  const { ana, ben } = start();
  await ana("PUT", "/api/me/usual", { week: busyAt(16) });
  await ben("PUT", "/api/me/usual", { week: busyAt(20) });
  await ben("PUT", `/api/me/weeks/${WEEK}`, { changes: busyAt(20, 30) }); // frees 20, adds 30
  const { id, link } = await made(ana);
  assert.match(link, /^[0-9a-f]{32}$/);
  assert.deepEqual((await ben("GET", `/api/join/${link}`)).body, {
    id,
    name: "Client team",
    maker: { id: "m-ana", name: "Ana" },
    people: 1,
    state: "none",
  });
  assert.equal((await ben("POST", `/api/join/${link}`)).body.id, id);
  assert.equal((await ben("GET", `/api/join/${link}`)).body.state, "joined");
  const seen = (await ana("GET", `/api/schedules/${id}?week=${WEEK}`)).body;
  assert.equal(person(seen, "m-ben").busy, busyAt(30));
  assert.equal(person(seen, "m-ana").busy, busyAt(16));
  assert.equal(
    person((await ana("GET", `/api/schedules/${id}?week=2026-12-14`)).body, "m-ben").busy,
    busyAt(20),
  );
  assert.deepEqual([seen.startSlot, seen.endSlot, seen.weekend, seen.mine, seen.week], [16, 44, false, true, WEEK]);
  // Ben sees the same, is not the maker, and can copy the link.
  const bens = (await ben("GET", `/api/schedules/${id}?week=${WEEK}`)).body;
  assert.deepEqual([bens.mine, bens.link, person(bens, "m-ana").busy], [false, link, busyAt(16)]);
  for (const week of ["", "?week=2026-12-09", "?week=soon"])
    assert.deepEqual(await ana("GET", `/api/schedules/${id}${week}`), {
      status: 400,
      body: { error: "That is not the Monday of a week." },
    });
});

test("someone outside a schedule is told it is gone, and so is someone asking for one that never was", async () => {
  const { db, ana, cy } = start();
  const { id } = await made(ana, "Private");
  for (const path of [`/api/schedules/${id}?week=${WEEK}`, `/api/schedules/nothing?week=${WEEK}`])
    assert.deepEqual(await cy("GET", path), { status: 404, body: { error: GONE } });
  const manager = asMember(server, db, { id: "m-cy", name: "Cy", manager: true, powers: ["everything"] });
  assert.deepEqual(await manager("GET", `/api/schedules/${id}?week=${WEEK}`), { status: 404, body: { error: GONE } });
  assert.deepEqual((await cy("GET", "/api/schedules")).body, { schedules: [] });
  // Nobody is signed in: Slice OS's kit refuses before the app's code runs.
  const nobody = await server.fetch(new Request(`https://overlap.test/api/schedules/${id}?week=${WEEK}`), { DB: db });
  assert.equal(nobody.status, 401);
});

test("an invited person's week is sent to nobody until they accept", async () => {
  const { ana, cy, dee } = start();
  await cy("PUT", "/api/me/usual", { week: busyAt(10) });
  await dee("PUT", "/api/me/usual", { week: busyAt(40), semester: "Fall 2026" });
  const { id } = (await cy("POST", "/api/schedules", { name: "Trap", invite: [{ id: "m-dee", name: "Dee D." }] })).body;
  const before = person((await cy("GET", `/api/schedules/${id}?week=${WEEK}`)).body, "m-dee");
  assert.deepEqual(before, {
    id: "m-dee",
    name: "Dee D.",
    state: "invited",
    covered: false,
    usualAt: null,
    usualSemester: null,
    busy: null,
  });
  // And Dee, invited, is sent nobody's week.
  assert.deepEqual(await dee("GET", `/api/schedules/${id}?week=${WEEK}`), { status: 404, body: { error: GONE } });
  const listed = (await dee("GET", "/api/schedules")).body.schedules;
  assert.deepEqual(listed, [
    { id, name: "Trap", maker: { id: "m-cy", name: "Cy" }, mine: false, state: "invited", people: 1, covered: 1 },
  ]);
  assert.deepEqual(await dee("POST", `/api/schedules/${id}/accept`), { status: 200, body: { ok: true } });
  const after = person((await cy("GET", `/api/schedules/${id}?week=${WEEK}`)).body, "m-dee");
  assert.deepEqual(
    [after.name, after.state, after.covered, after.usualSemester, after.busy],
    ["Dee", "joined", true, "Fall 2026", busyAt(40)],
  );
  assert.equal(person((await dee("GET", `/api/schedules/${id}?week=${WEEK}`)).body, "m-cy").busy, busyAt(10));
  // Someone never invited cannot accept their way in.
  assert.deepEqual(await ana("POST", `/api/schedules/${id}/accept`), { status: 404, body: { error: GONE } });
  assert.equal((await ana("GET", `/api/schedules/${id}?week=${WEEK}`)).status, 404);
});

test("a joined person who has saved nothing is not covered", async () => {
  const { ana, ben } = start();
  await ana("PUT", "/api/me/usual", { week: busyAt(16) });
  const { id, link } = await made(ana);
  await ben("POST", `/api/join/${link}`);
  const bens = person((await ana("GET", `/api/schedules/${id}?week=${WEEK}`)).body, "m-ben");
  assert.deepEqual([bens.state, bens.covered, bens.usualAt, bens.busy], ["joined", false, null, null]);
  const [listed] = (await ana("GET", "/api/schedules")).body.schedules;
  assert.deepEqual([listed.people, listed.covered, listed.mine, listed.state], [2, 1, true, "joined"]);
});

test("only the maker changes a schedule", async () => {
  const { ana, ben, cy } = start();
  const { id, link } = await made(ana);
  await ben("POST", `/api/join/${link}`);
  const changes = [
    ["PATCH", `/api/schedules/${id}`, { name: "Mine now" }],
    ["DELETE", `/api/schedules/${id}`],
    ["POST", `/api/schedules/${id}/invite`, { people: [{ id: "m-cy", name: "Cy" }] }],
    ["POST", `/api/schedules/${id}/link`],
    ["DELETE", `/api/schedules/${id}/people/m-ana`],
  ];
  for (const change of changes) {
    assert.deepEqual(await ben(...change), { status: 403, body: { error: MAKER_ONLY } }, change.join(" "));
    assert.deepEqual(await cy(...change), { status: 404, body: { error: GONE } }, change.join(" "));
  }
  const still = (await ana("GET", `/api/schedules/${id}?week=${WEEK}`)).body;
  assert.deepEqual([still.name, still.link, still.people.map((one) => one.id)], ["Client team", link, ["m-ana", "m-ben"]]);
});

test("a person can leave, the maker cannot", async () => {
  const { ana, ben, cy, dee } = start();
  const { id, link } = await made(ana, "Client team", { invite: [{ id: "m-dee", name: "Dee" }] });
  await ben("POST", `/api/join/${link}`);
  assert.deepEqual(await ben("DELETE", `/api/schedules/${id}/people/m-ben`), { status: 200, body: { ok: true } });
  assert.equal((await ben("GET", `/api/schedules/${id}?week=${WEEK}`)).status, 404);
  assert.deepEqual(await ana("DELETE", `/api/schedules/${id}/people/m-ana`), {
    status: 400,
    body: { error: "The person who made a schedule cannot leave it. Delete it instead." },
  });
  // Dee declines an invitation the same way, and cannot remove anyone else while invited.
  assert.equal((await dee("DELETE", `/api/schedules/${id}/people/m-ana`)).status, 404);
  assert.deepEqual(await dee("DELETE", `/api/schedules/${id}/people/m-dee`), { status: 200, body: { ok: true } });
  assert.deepEqual((await dee("GET", "/api/schedules")).body, { schedules: [] });
  // Someone who was never in it has nothing to leave.
  assert.equal((await cy("DELETE", `/api/schedules/${id}/people/m-cy`)).status, 404);
  // The maker removes someone else.
  await ben("POST", `/api/join/${link}`);
  assert.equal((await ana("DELETE", `/api/schedules/${id}/people/m-ben`)).status, 200);
  assert.deepEqual((await ana("GET", `/api/schedules/${id}?week=${WEEK}`)).body.people.map((one) => one.id), ["m-ana"]);
});

test("a replaced link stops working", async () => {
  const { ana, ben } = start();
  const { id, link } = await made(ana);
  const replaced = (await ana("POST", `/api/schedules/${id}/link`)).body.link;
  assert.match(replaced, /^[0-9a-f]{32}$/);
  assert.notEqual(replaced, link);
  for (const method of ["GET", "POST"])
    assert.deepEqual(await ben(method, `/api/join/${link}`), { status: 404, body: { error: LINK_GONE } });
  assert.equal((await ben("GET", "/api/join/never-a-link")).status, 404);
  assert.deepEqual(await ben("POST", `/api/join/${replaced}`), { status: 200, body: { id } });
});

test("the maker can rename, change the hours and delete", async () => {
  const { db, ana, ben } = start();
  const { id, link } = await made(ana);
  await ben("POST", `/api/join/${link}`);
  assert.deepEqual(await ana("PATCH", `/api/schedules/${id}`, { name: "  Board  ", startSlot: 18, endSlot: 40, weekend: true }), {
    status: 200,
    body: { ok: true },
  });
  const changed = (await ben("GET", `/api/schedules/${id}?week=${WEEK}`)).body;
  assert.deepEqual([changed.name, changed.startSlot, changed.endSlot, changed.weekend], ["Board", 18, 40, true]);
  // One thing changed leaves the rest, and what is sent is checked as it is for a new schedule.
  await ana("PATCH", `/api/schedules/${id}`, { weekend: false });
  const again = (await ana("GET", `/api/schedules/${id}?week=${WEEK}`)).body;
  assert.deepEqual([again.name, again.startSlot, again.endSlot, again.weekend], ["Board", 18, 40, false]);
  assert.equal((await ana("PATCH", `/api/schedules/${id}`, { startSlot: 40 })).status, 400);
  assert.equal((await ana("PATCH", `/api/schedules/${id}`, { name: "" })).status, 400);
  assert.deepEqual(await ana("DELETE", `/api/schedules/${id}`), { status: 200, body: { ok: true } });
  assert.deepEqual(await ana("GET", `/api/schedules/${id}?week=${WEEK}`), { status: 404, body: { error: GONE } });
  assert.equal((await ben("GET", `/api/join/${link}`)).status, 404);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM schedule_people").first()).n, 0);
});

test("names, hours and sizes are checked", async () => {
  const { ana } = start();
  const NAME = "Give the schedule a name of up to 80 characters.";
  const HOURS = "The hours shown must start before they end.";
  assert.deepEqual(await ana("POST", "/api/schedules", { name: " ".repeat(3) }), { status: 400, body: { error: NAME } });
  assert.deepEqual(await ana("POST", "/api/schedules", { name: "x".repeat(81) }), { status: 400, body: { error: NAME } });
  assert.deepEqual(await ana("POST", "/api/schedules", {}), { status: 400, body: { error: NAME } });
  assert.deepEqual(await ana("POST", "/api/schedules", { name: "Late", startSlot: 44, endSlot: 16 }), {
    status: 400,
    body: { error: HOURS },
  });
  assert.equal((await ana("POST", "/api/schedules", { name: "Half", startSlot: 16.5, endSlot: 20 })).status, 400);
  assert.equal((await ana("POST", "/api/schedules", { name: "Long", startSlot: 0, endSlot: 49 })).status, 400);
  const sixty = Array.from({ length: 60 }, (_, n) => ({ id: `m-${n}`, name: `Member ${n}` }));
  assert.deepEqual(await ana("POST", "/api/schedules", { name: "Crowd", invite: sixty }), {
    status: 400,
    body: { error: "A schedule holds up to 60 people." },
  });
  assert.equal((await ana("POST", "/api/schedules", { name: "Odd", invite: [{ id: 7 }] })).status, 400);
  assert.deepEqual((await ana("GET", "/api/schedules")).body, { schedules: [] });
  // The whole day and an eighty-character name are allowed.
  assert.equal((await ana("POST", "/api/schedules", { name: "x".repeat(80), startSlot: 0, endSlot: 48 })).status, 200);
});

test("inviting skips people already in the schedule, and the maker", async () => {
  const { ana, ben } = start();
  const { id, link } = await made(ana);
  await ben("POST", `/api/join/${link}`);
  const people = [
    { id: "m-ana", name: "Ana" },
    { id: "m-ben", name: "Ben" },
    { id: "m-cy", name: "Cy" },
    { id: "m-cy", name: "Cy again" },
  ];
  assert.deepEqual(await ana("POST", `/api/schedules/${id}/invite`, { people }), { status: 200, body: { invited: 1 } });
  assert.deepEqual(await ana("POST", `/api/schedules/${id}/invite`, { people }), { status: 200, body: { invited: 0 } });
  const states = (await ana("GET", `/api/schedules/${id}?week=${WEEK}`)).body.people.map((one) => [one.id, one.state]);
  assert.deepEqual(states, [
    ["m-ana", "joined"],
    ["m-ben", "joined"],
    ["m-cy", "invited"],
  ]);
});

test("a full schedule is read without a statement binding more than 100 values, and refuses one more", async () => {
  const { db, ana, ben } = start();
  const invite = Array.from({ length: 59 }, (_, n) => ({ id: `m-${n}`, name: `Member ${n}` }));
  const { id, link } = await made(ana, "Everyone", { invite });
  for (const one of invite) {
    const joining = asMember(server, db, one);
    await joining("PUT", "/api/me/usual", { week: busyAt(16) });
    assert.equal((await joining("POST", `/api/join/${link}`)).status, 200);
  }
  const full = await ana("GET", `/api/schedules/${id}?week=${WEEK}`);
  assert.equal(full.status, 200);
  assert.equal(full.body.people.length, 60);
  assert.equal(full.body.people.filter((one) => one.busy === busyAt(16)).length, 59);
  assert.deepEqual(await ben("POST", `/api/join/${link}`), { status: 409, body: { error: "This schedule is full." } });
  assert.deepEqual(await ana("POST", `/api/schedules/${id}/invite`, { people: [{ id: "m-ben", name: "Ben" }] }), {
    status: 400,
    body: { error: "A schedule holds up to 60 people." },
  });
  assert.equal((await ana("GET", "/api/schedules")).body.schedules[0].people, 60);
});

test("a person can have made 50 schedules", async () => {
  const { ana, ben } = start();
  for (let n = 0; n < 50; n++) assert.equal((await ana("POST", "/api/schedules", { name: `Schedule ${n}` })).status, 200);
  assert.deepEqual(await ana("POST", "/api/schedules", { name: "One more" }), {
    status: 409,
    body: { error: "You have made 50 schedules, which is the most. Delete one first." },
  });
  const listed = (await ana("GET", "/api/schedules")).body.schedules;
  assert.equal(listed.length, 50);
  assert.equal(listed[0].name, "Schedule 49"); // newest first
  // The limit is each maker's own.
  assert.equal((await ben("POST", "/api/schedules", { name: "Ben's" })).status, 200);
});

test("a member with no name is still listed", async () => {
  const { db, ana } = start();
  const { id, link } = await made(ana);
  const nameless = asMember(server, db, { id: "m-zed", name: "" });
  assert.equal((await nameless("POST", `/api/join/${link}`)).status, 200);
  assert.equal((await nameless("PUT", "/api/me/usual", { week: busyAt(1) })).status, 200);
  const listed = person((await ana("GET", `/api/schedules/${id}?week=${WEEK}`)).body, "m-zed");
  assert.deepEqual([listed.name, listed.state, listed.busy], ["", "joined", busyAt(1)]);
});

test("what was painted for one week stays as painted when the usual week later changes", async () => {
  const { ana, ben } = start();
  // Ana's usual week is busy at block 5. For one week she is also busy at 3, and free at 5.
  await ana("PUT", "/api/me/usual", { week: busyAt(5) });
  await ana("PUT", `/api/me/weeks/${WEEK}`, { changes: busyAt(3, 5) });
  assert.equal((await ana("GET", `/api/me/weeks/${WEEK}`)).body.week, busyAt(3));
  // Later her usual week gains 3 (the same time she had marked for that week), loses 5, gains 9.
  await ana("PUT", "/api/me/usual", { week: busyAt(3, 9) });
  // That week: 3 is still busy and 5 still free, as she painted them; 9 follows the usual week.
  // Neither painted block differs from the usual week any more, so neither is a change.
  assert.deepEqual((await ana("GET", `/api/me/weeks/${WEEK}`)).body, { week: busyAt(3, 9), changes: EMPTY_WEEK });
  // The usual week changes again, away from what she painted: her painting holds.
  await ana("PUT", "/api/me/usual", { week: busyAt(5) });
  assert.deepEqual((await ana("GET", `/api/me/weeks/${WEEK}`)).body, { week: busyAt(3), changes: busyAt(3, 5) });
  // The people in her schedules are sent the same week.
  const { id, link } = await made(ana);
  await ben("POST", `/api/join/${link}`);
  assert.equal(person((await ben("GET", `/api/schedules/${id}?week=${WEEK}`)).body, "m-ana").busy, busyAt(3));
  assert.equal(person((await ben("GET", `/api/schedules/${id}?week=2026-12-14`)).body, "m-ana").busy, busyAt(5));
  // Painting that week again replaces what was kept for it.
  await ana("PUT", `/api/me/weeks/${WEEK}`, { changes: busyAt(7) });
  assert.deepEqual((await ana("GET", `/api/me/weeks/${WEEK}`)).body, { week: busyAt(5, 7), changes: busyAt(7) });
});

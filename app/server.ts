// Overlap's server code: each person's weeks, the schedules, and who is sent whose week.
//
// Slice OS runs this file with a database of the app's own, and tells it who is asking on every
// request. It can import "@slice/server" and nothing else, not even the app's own files, so the
// two checks at the top repeat the rules of parts/week.js.
//
// The rules (the design, under "Rules"):
//   - A person's busy blocks are sent only to someone who has joined a schedule that the person
//     has also joined, and only through that schedule.
//   - An invited person's blocks are sent to nobody, and an invited person is sent nobody's.
//   - Someone who has saved no usual week has no blocks to send: `busy` is null, never a free week.
//   - Only the maker changes a schedule. Anyone can remove themself, except the maker.
//   - Being a manager at Slice changes nothing here.
// Every address below asks what the person is to the schedule before it reads or writes.
import { refuse, serve } from "@slice/server";

const WEEK_SLOTS = 336;
const EMPTY_WEEK = "0".repeat(WEEK_SLOTS);
const MOST_PEOPLE = 60;
const MOST_SCHEDULES = 50;
const MOST_LISTED = 200;

const GONE = "This schedule is gone, or you are not in it.";
const MAKER_ONLY = "Only the person who made this schedule can change it.";
const LINK_GONE = "This link no longer works. Ask whoever sent it for a new one.";
const NOT_A_WEEK = "Send the week as 336 zeros and ones.";
const NOT_A_MONDAY = "That is not the Monday of a week.";
const FULL = `A schedule holds up to ${MOST_PEOPLE} people.`;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isWeek = (value: unknown): value is string => typeof value === "string" && /^[01]{336}$/.test(value);

/** A week is named by its Monday, written 2026-12-07. */
function isMonday(text: unknown): text is string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof text === "string" ? text : "");
  if (!parts) return false;
  const date = new Date(Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])));
  // A day that does not exist, such as February 30, comes back as another date.
  return date.toISOString().slice(0, 10) === text && date.getUTCDay() === 1;
}

/** Block by block, busy where the two differ: a usual week and one week's changes make that week. */
function mixWeeks(a: string, b: string): string {
  let mixed = "";
  for (let index = 0; index < WEEK_SLOTS; index++) mixed += a[index] === b[index] ? "0" : "1";
  return mixed;
}

/**
 * A person's week for one Monday: their usual week, except in the blocks they painted for that
 * week, which stay as painted. `painted` marks those blocks and `busy` is the week as it was
 * painted. So a later change to the usual week carries into every block of that week the person
 * did not touch, and never undoes one they did.
 */
function weekWith(usual: string, painted: string | null, busy: string | null): string {
  if (!isWeek(painted) || !isWeek(busy)) return usual;
  let week = "";
  for (let index = 0; index < WEEK_SLOTS; index++) week += painted[index] === "1" ? busy[index] : usual[index];
  return week;
}

const now = () => new Date().toISOString();

// The tables are made the first time each database is seen. Slice OS hands the same one to every
// request, so this runs once each time the code starts.
const made = new WeakSet<object>();
async function ready(db: any) {
  if (made.has(db)) return;
  await db.batch([
    db.prepare(
      "CREATE TABLE IF NOT EXISTS people (member_id TEXT PRIMARY KEY, name TEXT NOT NULL, usual TEXT, usual_at TEXT, usual_semester TEXT)",
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS week_changes (member_id TEXT NOT NULL, week TEXT NOT NULL, changes TEXT NOT NULL, busy TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (member_id, week))",
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS schedules (id TEXT PRIMARY KEY, name TEXT NOT NULL, maker_id TEXT NOT NULL, link TEXT NOT NULL UNIQUE, start_slot INTEGER NOT NULL, end_slot INTEGER NOT NULL, weekend INTEGER NOT NULL, made_at TEXT NOT NULL)",
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS schedule_people (schedule_id TEXT NOT NULL, member_id TEXT NOT NULL, name TEXT NOT NULL, state TEXT NOT NULL, added_by TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (schedule_id, member_id))",
    ),
    db.prepare("CREATE INDEX IF NOT EXISTS schedule_people_member ON schedule_people (member_id)"),
  ]);
  made.add(db);
}

/** Keeps the name Slice OS gives for a person, whenever they save, make, join or accept. */
const named = (db: any, me: { id: string; name: string }) =>
  db
    .prepare("INSERT INTO people (member_id, name) VALUES (?, ?) ON CONFLICT (member_id) DO UPDATE SET name = excluded.name")
    .bind(me.id, me.name);

async function mine(db: any, me: { id: string; name: string }) {
  const row = await db.prepare("SELECT usual, usual_at, usual_semester FROM people WHERE member_id = ?").bind(me.id).first();
  return {
    id: me.id,
    name: me.name,
    usual: row?.usual ?? null,
    usualAt: row?.usual_at ?? null,
    usualSemester: row?.usual_semester ?? null,
  };
}

async function myWeek(db: any, memberId: string, monday: string) {
  const row = await db
    .prepare(
      "SELECT p.usual, c.changes, c.busy FROM people p LEFT JOIN week_changes c ON c.member_id = p.member_id AND c.week = ? WHERE p.member_id = ?",
    )
    .bind(monday, memberId)
    .first();
  const usual = row?.usual ?? EMPTY_WEEK;
  const week = weekWith(usual, row?.changes ?? null, row?.busy ?? null);
  // What is sent as the week's changes is where it differs from the usual week as that now is.
  return { week, changes: mixWeeks(usual, week) };
}

type Standing = "maker" | "joined" | "invited" | null;

/**
 * What this person is to this schedule, and the schedule. Used by every schedule address: a
 * schedule that does not exist and one the person is not in look the same from here on.
 */
async function standing(db: any, memberId: string, scheduleId: string): Promise<{ schedule: any; role: Standing }> {
  const row = await db
    .prepare(
      "SELECT s.id, s.name, s.maker_id, s.link, s.start_slot, s.end_slot, s.weekend, p.state FROM schedules s LEFT JOIN schedule_people p ON p.schedule_id = s.id AND p.member_id = ? WHERE s.id = ?",
    )
    .bind(memberId, scheduleId)
    .first();
  if (!row) return { schedule: null, role: null };
  const role: Standing =
    row.state === "joined" ? (row.maker_id === memberId ? "maker" : "joined") : row.state === "invited" ? "invited" : null;
  return { schedule: row, role };
}

/** The schedule, for someone who has joined it. Anyone else is told it is gone. */
async function asJoined(db: any, memberId: string, scheduleId: string) {
  const { schedule, role } = await standing(db, memberId, scheduleId);
  if (role !== "maker" && role !== "joined") throw refuse(404, GONE);
  return { schedule, role };
}

/** The schedule, for the person who made it. */
async function asMaker(db: any, memberId: string, scheduleId: string) {
  const { schedule, role } = await asJoined(db, memberId, scheduleId);
  if (role !== "maker") throw refuse(403, MAKER_ONLY);
  return schedule;
}

function nameSent(value: unknown): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name || name.length > 80) throw refuse(400, "Give the schedule a name of up to 80 characters.");
  return name;
}

function hoursSent(start: unknown, end: unknown): [number, number] {
  if (!Number.isInteger(start) || !Number.isInteger(end) || (start as number) < 0 || (end as number) > 48 || (start as number) >= (end as number))
    throw refuse(400, "The hours shown must start before they end.");
  return [start as number, end as number];
}

/** The people sent to invite: each once, without the person asking. */
function peopleSent(value: unknown, me: { id: string }): { id: string; name: string }[] {
  if (value === undefined || value === null) return [];
  const wrong = refuse(400, "Each person invited needs an ID and a name.");
  if (!Array.isArray(value) || value.length > 500) throw wrong;
  const people = new Map<string, { id: string; name: string }>();
  for (const one of value) {
    if (!isObject(one) || typeof one.id !== "string" || !one.id || one.id.length > 100 || typeof one.name !== "string") throw wrong;
    if (one.id !== me.id && !people.has(one.id)) people.set(one.id, { id: one.id, name: one.name.trim().slice(0, 100) });
  }
  return [...people.values()];
}

const inviting = (db: any, scheduleId: string, person: { id: string; name: string }, by: string, at: string) =>
  db
    .prepare("INSERT INTO schedule_people (schedule_id, member_id, name, state, added_by, at) VALUES (?, ?, ?, 'invited', ?, ?)")
    .bind(scheduleId, person.id, person.name, by, at);

function newLink(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The schedule a link is for, with its maker's name and how many have joined. */
async function byLink(db: any, link: string, memberId: string) {
  const row = await db
    .prepare(
      `SELECT s.id, s.name, s.maker_id, COALESCE(m.name, '') AS maker_name, p.state,
        (SELECT COUNT(*) FROM schedule_people x WHERE x.schedule_id = s.id AND x.state = 'joined') AS people
      FROM schedules s
      LEFT JOIN people m ON m.member_id = s.maker_id
      LEFT JOIN schedule_people p ON p.schedule_id = s.id AND p.member_id = ?
      WHERE s.link = ?`,
    )
    .bind(memberId, link)
    .first();
  if (!row) throw refuse(404, LINK_GONE);
  return row;
}

export default serve({
  api: {
    "GET /api/me": async ({ me, db }) => {
      await ready(db);
      return mine(db, me);
    },

    "PUT /api/me/usual": async ({ me, db, body }) => {
      await ready(db);
      const sent = isObject(body) ? body : {};
      if (!isWeek(sent.week)) throw refuse(400, NOT_A_WEEK);
      const semester = typeof sent.semester === "string" && sent.semester.length <= 40 && sent.semester.trim() ? sent.semester.trim() : null;
      await db
        .prepare(
          "INSERT INTO people (member_id, name, usual, usual_at, usual_semester) VALUES (?, ?, ?, ?, ?) ON CONFLICT (member_id) DO UPDATE SET name = excluded.name, usual = excluded.usual, usual_at = excluded.usual_at, usual_semester = excluded.usual_semester",
        )
        .bind(me.id, me.name, sent.week, now(), semester)
        .run();
      return mine(db, me);
    },

    "GET /api/me/weeks/:monday": async ({ me, db, params }) => {
      await ready(db);
      if (!isMonday(params.monday)) throw refuse(400, NOT_A_MONDAY);
      return myWeek(db, me.id, params.monday);
    },

    "PUT /api/me/weeks/:monday": async ({ me, db, params, body }) => {
      await ready(db);
      if (!isMonday(params.monday)) throw refuse(400, NOT_A_MONDAY);
      const changes = isObject(body) ? body.changes : null;
      if (!isWeek(changes)) throw refuse(400, NOT_A_WEEK);
      const person = await db.prepare("SELECT usual FROM people WHERE member_id = ?").bind(me.id).first();
      if (!person?.usual) throw refuse(409, "Fill in your usual week first.");
      // The blocks sent are the ones painted for this week; the week as painted is kept with them.
      const week = mixWeeks(person.usual, changes);
      const saving = changes.includes("1")
        ? db
            .prepare(
              "INSERT INTO week_changes (member_id, week, changes, busy, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (member_id, week) DO UPDATE SET changes = excluded.changes, busy = excluded.busy, at = excluded.at",
            )
            .bind(me.id, params.monday, changes, week, now())
        : db.prepare("DELETE FROM week_changes WHERE member_id = ? AND week = ?").bind(me.id, params.monday);
      await db.batch([named(db, me), saving]);
      return { week, changes };
    },

    "GET /api/schedules": async ({ me, db }) => {
      await ready(db);
      const { results } = await db
        .prepare(
          `SELECT s.id, s.name, s.maker_id, COALESCE(m.name, '') AS maker_name, mine.state,
            (SELECT COUNT(*) FROM schedule_people x WHERE x.schedule_id = s.id AND x.state = 'joined') AS people,
            (SELECT COUNT(*) FROM schedule_people x JOIN people p ON p.member_id = x.member_id
              WHERE x.schedule_id = s.id AND x.state = 'joined' AND p.usual IS NOT NULL) AS covered
          FROM schedule_people mine
          JOIN schedules s ON s.id = mine.schedule_id
          LEFT JOIN people m ON m.member_id = s.maker_id
          WHERE mine.member_id = ?
          ORDER BY (mine.state = 'joined') DESC, s.made_at DESC, s.rowid DESC
          LIMIT ${MOST_LISTED}`,
        )
        .bind(me.id)
        .all();
      return {
        schedules: results.map((row: any) => ({
          id: row.id,
          name: row.name,
          maker: { id: row.maker_id, name: row.maker_name },
          mine: row.maker_id === me.id,
          state: row.state,
          people: row.people,
          covered: row.covered,
        })),
      };
    },

    "POST /api/schedules": async ({ me, db, body }) => {
      await ready(db);
      const sent = isObject(body) ? body : {};
      const name = nameSent(sent.name);
      const [startSlot, endSlot] = hoursSent(sent.startSlot ?? 16, sent.endSlot ?? 44);
      const invite = peopleSent(sent.invite, me);
      if (invite.length + 1 > MOST_PEOPLE) throw refuse(400, FULL);
      const { n } = await db.prepare("SELECT COUNT(*) AS n FROM schedules WHERE maker_id = ?").bind(me.id).first();
      if (n >= MOST_SCHEDULES)
        throw refuse(409, `You have made ${MOST_SCHEDULES} schedules, which is the most. Delete one first.`);
      const id = crypto.randomUUID();
      const at = now();
      await db.batch([
        db
          .prepare("INSERT INTO schedules (id, name, maker_id, link, start_slot, end_slot, weekend, made_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
          .bind(id, name, me.id, newLink(), startSlot, endSlot, sent.weekend === true ? 1 : 0, at),
        named(db, me),
        db
          .prepare("INSERT INTO schedule_people (schedule_id, member_id, name, state, added_by, at) VALUES (?, ?, ?, 'joined', ?, ?)")
          .bind(id, me.id, me.name, me.id, at),
        ...invite.map((person) => inviting(db, id, person, me.id, at)),
      ]);
      return { id };
    },

    "GET /api/schedules/:id": async ({ me, db, params, url }) => {
      await ready(db);
      const week = url.searchParams.get("week");
      if (!isMonday(week)) throw refuse(400, NOT_A_MONDAY);
      const { schedule, role } = await asJoined(db, me.id, params.id);
      // Everyone in the schedule, each with their usual week and that week's changes, in one
      // statement. Whose blocks go out is decided just below, row by row.
      const { results } = await db
        .prepare(
          `SELECT sp.member_id, sp.name AS listed_name, sp.state, p.name, p.usual, p.usual_at, p.usual_semester, c.changes, c.busy
          FROM schedule_people sp
          LEFT JOIN people p ON p.member_id = sp.member_id
          LEFT JOIN week_changes c ON c.member_id = sp.member_id AND c.week = ?
          WHERE sp.schedule_id = ?
          ORDER BY sp.at, sp.rowid`,
        )
        .bind(week, schedule.id)
        .all();
      const maker = results.find((row: any) => row.member_id === schedule.maker_id);
      return {
        id: schedule.id,
        name: schedule.name,
        maker: { id: schedule.maker_id, name: maker?.name ?? "" },
        mine: role === "maker",
        link: schedule.link,
        startSlot: schedule.start_slot,
        endSlot: schedule.end_slot,
        weekend: schedule.weekend === 1,
        week,
        people: results.map((row: any) => {
          // Covered means joined and a usual week saved. Nothing of an invited person's is sent.
          const joined = row.state === "joined";
          const covered = joined && isWeek(row.usual);
          return {
            id: row.member_id,
            name: joined ? (row.name ?? row.listed_name) : row.listed_name,
            state: joined ? "joined" : "invited",
            covered,
            usualAt: covered ? row.usual_at : null,
            usualSemester: covered ? row.usual_semester : null,
            busy: covered ? weekWith(row.usual, row.changes, row.busy) : null,
          };
        }),
      };
    },

    "PATCH /api/schedules/:id": async ({ me, db, params, body }) => {
      await ready(db);
      const schedule = await asMaker(db, me.id, params.id);
      const sent = isObject(body) ? body : {};
      const name = sent.name === undefined ? schedule.name : nameSent(sent.name);
      const [startSlot, endSlot] = hoursSent(sent.startSlot ?? schedule.start_slot, sent.endSlot ?? schedule.end_slot);
      const weekend = typeof sent.weekend === "boolean" ? (sent.weekend ? 1 : 0) : schedule.weekend;
      await db
        .prepare("UPDATE schedules SET name = ?, start_slot = ?, end_slot = ?, weekend = ? WHERE id = ?")
        .bind(name, startSlot, endSlot, weekend, schedule.id)
        .run();
      return { ok: true };
    },

    "DELETE /api/schedules/:id": async ({ me, db, params }) => {
      await ready(db);
      const schedule = await asMaker(db, me.id, params.id);
      await db.batch([
        db.prepare("DELETE FROM schedule_people WHERE schedule_id = ?").bind(schedule.id),
        db.prepare("DELETE FROM schedules WHERE id = ?").bind(schedule.id),
      ]);
      return { ok: true };
    },

    "POST /api/schedules/:id/invite": async ({ me, db, params, body }) => {
      await ready(db);
      const schedule = await asMaker(db, me.id, params.id);
      const sent = peopleSent(isObject(body) ? body.people : null, me);
      const { results } = await db.prepare("SELECT member_id FROM schedule_people WHERE schedule_id = ?").bind(schedule.id).all();
      const there = new Set(results.map((row: any) => row.member_id));
      const fresh = sent.filter((person) => !there.has(person.id));
      if (there.size + fresh.length > MOST_PEOPLE) throw refuse(400, FULL);
      const at = now();
      if (fresh.length) await db.batch(fresh.map((person) => inviting(db, schedule.id, person, me.id, at)));
      return { invited: fresh.length };
    },

    "POST /api/schedules/:id/link": async ({ me, db, params }) => {
      await ready(db);
      const schedule = await asMaker(db, me.id, params.id);
      const link = newLink();
      await db.prepare("UPDATE schedules SET link = ? WHERE id = ?").bind(link, schedule.id).run();
      return { link };
    },

    "POST /api/schedules/:id/accept": async ({ me, db, params }) => {
      await ready(db);
      const { schedule, role } = await standing(db, me.id, params.id);
      if (!role) throw refuse(404, GONE);
      if (role === "invited")
        await db.batch([
          named(db, me),
          db
            .prepare("UPDATE schedule_people SET state = 'joined', name = ?, at = ? WHERE schedule_id = ? AND member_id = ? AND state = 'invited'")
            .bind(me.name, now(), schedule.id, me.id),
        ]);
      return { ok: true };
    },

    "DELETE /api/schedules/:id/people/:memberId": async ({ me, db, params }) => {
      await ready(db);
      const { schedule, role } = await standing(db, me.id, params.id);
      if (params.memberId === me.id) {
        // Leaving, or declining an invitation.
        if (!role) throw refuse(404, GONE);
        if (role === "maker") throw refuse(400, "The person who made a schedule cannot leave it. Delete it instead.");
      } else {
        if (role !== "maker" && role !== "joined") throw refuse(404, GONE);
        if (role !== "maker") throw refuse(403, MAKER_ONLY);
      }
      await db.prepare("DELETE FROM schedule_people WHERE schedule_id = ? AND member_id = ?").bind(schedule.id, params.memberId).run();
      return { ok: true };
    },

    "GET /api/join/:link": async ({ me, db, params }) => {
      await ready(db);
      const row = await byLink(db, params.link, me.id);
      return {
        id: row.id,
        name: row.name,
        maker: { id: row.maker_id, name: row.maker_name },
        people: row.people,
        state: row.state === "joined" || row.state === "invited" ? row.state : "none",
      };
    },

    "POST /api/join/:link": async ({ me, db, params }) => {
      await ready(db);
      const row = await byLink(db, params.link, me.id);
      if (row.state === "joined") return { id: row.id };
      const at = now();
      await db.batch([
        named(db, me),
        // Someone invited is already counted. Anyone else is added only while there is room, in
        // the one statement, so two people joining at once cannot both take the last place.
        row.state === "invited"
          ? db
              .prepare("UPDATE schedule_people SET state = 'joined', name = ?, at = ? WHERE schedule_id = ? AND member_id = ?")
              .bind(me.name, at, row.id, me.id)
          : db
              .prepare(
                `INSERT INTO schedule_people (schedule_id, member_id, name, state, added_by, at)
                SELECT ?, ?, ?, 'joined', ?, ?
                WHERE (SELECT COUNT(*) FROM schedule_people WHERE schedule_id = ?) < ${MOST_PEOPLE}
                ON CONFLICT (schedule_id, member_id) DO UPDATE SET state = 'joined', name = excluded.name, at = excluded.at`,
              )
              .bind(row.id, me.id, me.name, me.id, at, row.id),
      ]);
      const { role } = await standing(db, me.id, row.id);
      if (role !== "maker" && role !== "joined") throw refuse(409, "This schedule is full.");
      return { id: row.id };
    },
  },
});

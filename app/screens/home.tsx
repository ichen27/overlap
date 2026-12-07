// Schedules: the ones a person is in, the ones they are invited to, and making a new one.
import { useEffect, useState } from "react";
import type { MouseEvent } from "react";
import { Button, Dialog, Empty, Field, Link, Notice, Page, Section, Select, go } from "@slice/kit";
import { ask, shownName } from "../parts/api.js";
import { teamsFrom } from "../parts/teams.js";
import { slotLabel } from "../parts/week.js";
import { JOIN_MEANS, scheduleAddress } from "../parts/words.js";

type Listed = {
  id: string;
  name: string;
  maker: { id: string; name: string };
  mine: boolean;
  state: "joined" | "invited";
  people: number;
  covered: number;
};
type Team = { id: string; label: string; people: { id: string; name: string }[] };

const FROM = Array.from({ length: 24 }, (_, hour) => ({ value: String(hour * 2), label: slotLabel(hour * 2) }));
const TO = Array.from({ length: 24 }, (_, hour) => ({
  value: String(hour * 2 + 2),
  label: hour === 23 ? "12 AM, the end of the day" : slotLabel(hour * 2 + 2),
}));

/** A card that is a link to a schedule, moving inside the app on a plain click. */
function ScheduleCard({ schedule }: { schedule: Listed }) {
  const address = scheduleAddress(schedule.id);
  const open = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    go(address);
  };
  const { people, covered } = schedule;
  return (
    <a className="ov-card ov-card-link" href={address} onClick={open}>
      <strong>{schedule.name}</strong>
      <span className="ov-soft">{schedule.mine ? "You made this" : `Made by ${shownName(schedule.maker.name)}`}</span>
      <span className="ov-meter" aria-hidden="true">
        <span style={{ width: `${people ? Math.round((covered / people) * 100) : 0}%` }} />
      </span>
      <span className="ov-soft">
        {people === 1
          ? covered === 1
            ? "Only you so far, and your week is filled in"
            : "Only you so far, and you have not filled in your week"
          : `${covered} of ${people} people have filled in their week`}
      </span>
    </a>
  );
}

export default function Home() {
  const [me, setMe] = useState<{ id: string; usual: string | null } | null>(null);
  const [schedules, setSchedules] = useState<Listed[] | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);

  // Read when the screen opens, and again when the person comes back to this tab, since
  // invitations and other people's weeks change without them.
  useEffect(() => {
    let showing = true;
    Promise.all([ask("GET", "/api/me"), ask("GET", "/api/schedules")]).then(
      ([mine, listed]) => {
        if (!showing) return;
        setMe(mine);
        setSchedules(listed.schedules);
        setError(null);
        // The teams to invite from. Without them a schedule is still made, and joined by link.
        fetch("/__slice/organization")
          .then((response) => (response.ok ? response.json() : null))
          .then((firm) => showing && setTeams(teamsFrom(firm, mine.id)))
          .catch(() => {});
      },
      (failed) => showing && setError(failed.message),
    );
    return () => {
      showing = false;
    };
  }, [tries]);
  useEffect(() => {
    const again = () => document.visibilityState === "visible" && setTries((count) => count + 1);
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, []);

  // The dialog for a new schedule.
  const [making, setMaking] = useState(false);
  const [name, setName] = useState("");
  const [from, setFrom] = useState("16");
  const [to, setTo] = useState("44");
  const [weekend, setWeekend] = useState(false);
  // The teams ticked, and under them the people unticked, each as "team/person".
  const [teamsOn, setTeamsOn] = useState<string[]>([]);
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [refused, setRefused] = useState<string | null>(null);

  // A refusal is about what was sent. Once that changes it no longer applies.
  useEffect(() => setRefused(null), [name, from, to]);

  const toggle = (list: string[], set: (next: string[]) => void, item: string) =>
    set(list.includes(item) ? list.filter((one) => one !== item) : [...list, item]);

  const invite = new Map<string, { id: string; name: string }>();
  for (const team of teams)
    if (teamsOn.includes(team.id))
      for (const person of team.people) if (!leftOut.includes(`${team.id}/${person.id}`)) invite.set(person.id, person);

  function begin() {
    setName("");
    setFrom("16");
    setTo("44");
    setWeekend(false);
    setTeamsOn([]);
    setLeftOut([]);
    setRefused(null);
    setMaking(true);
  }

  async function make() {
    setBusy(true);
    setRefused(null);
    try {
      const { id } = await ask("POST", "/api/schedules", {
        name,
        startSlot: Number(from),
        endSlot: Number(to),
        weekend,
        invite: [...invite.values()],
      });
      setMaking(false);
      go(scheduleAddress(id));
    } catch (failed: any) {
      setRefused(failed.message);
    } finally {
      setBusy(false);
    }
  }

  async function answer(schedule: Listed, join: boolean) {
    if (!me) return;
    setBusy(true);
    try {
      if (join) {
        await ask("POST", `/api/schedules/${schedule.id}/accept`);
        go(scheduleAddress(schedule.id));
      } else {
        await ask("DELETE", `/api/schedules/${schedule.id}/people/${encodeURIComponent(me.id)}`);
        setTries((count) => count + 1);
      }
    } catch (failed: any) {
      setError(failed.message);
      setTries((count) => count + 1);
    } finally {
      setBusy(false);
    }
  }

  const invitations = (schedules ?? []).filter((schedule) => schedule.state === "invited");
  const joined = (schedules ?? []).filter((schedule) => schedule.state === "joined");

  return (
    <Page fill title="Schedules" actions={<Button onClick={begin}>New schedule</Button>}>
      {error && (
        <Notice kind="error">
          <span className="ov-notice-row">
            <span>{error}</span>
            <Button kind="secondary" onClick={() => setTries(tries + 1)}>
              Try again
            </Button>
          </span>
        </Notice>
      )}
      {me && me.usual === null && (
        <Notice>
          You have not filled in your week yet, so schedules leave you out. <Link to="/mine">Fill in my week</Link>
        </Notice>
      )}

      {invitations.length > 0 && (
        <>
          <h2 className="ov-heading">Invitations</h2>
          <div className="ov-cards">
            {invitations.map((schedule) => (
              <div className="ov-card" key={schedule.id}>
                <strong>{schedule.name}</strong>
                <span className="ov-soft">{shownName(schedule.maker.name)} invited you</span>
                <span>{JOIN_MEANS}</span>
                <span className="ov-row">
                  <Button disabled={busy} onClick={() => answer(schedule, true)}>
                    Join
                  </Button>
                  <Button kind="secondary" disabled={busy} onClick={() => answer(schedule, false)}>
                    Decline
                  </Button>
                </span>
              </div>
            ))}
          </div>
          <h2 className="ov-heading">Your schedules</h2>
        </>
      )}

      {schedules === null ? (
        !error && <p className="ov-status">Loading your schedules…</p>
      ) : joined.length === 0 ? (
        <Empty title="No schedules yet">
          <p>Make one with New schedule, or open a link someone sent you.</p>
        </Empty>
      ) : (
        <div className="ov-cards">
          {joined.map((schedule) => (
            <ScheduleCard key={schedule.id} schedule={schedule} />
          ))}
        </div>
      )}

      <Dialog open={making} title="New schedule" onClose={() => setMaking(false)}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            make();
          }}
        >
          <Field label="Name" value={name} onChange={setName} maxLength={80} required placeholder="Client team, fall" />
          <div className="ov-pair">
            <Select label="Show from" value={from} onChange={setFrom} options={FROM} />
            <Select label="to" value={to} onChange={setTo} options={TO} />
          </div>
          <label className="ov-check">
            <input type="checkbox" checked={weekend} onChange={(event) => setWeekend(event.target.checked)} />
            Show the weekend
          </label>

          <Section title="Invite a team">
            {teams.length === 0 ? (
              <p className="ov-soft">
                Slice OS has not told this app about any of your teams. Make the schedule and send its link.
              </p>
            ) : (
              <>
                {teams.map((team) => (
                  <div key={team.id}>
                    <label className="ov-check">
                      <input
                        type="checkbox"
                        checked={teamsOn.includes(team.id)}
                        onChange={() => toggle(teamsOn, setTeamsOn, team.id)}
                      />
                      {team.label}
                      <span className="ov-soft">{team.people.length} besides you</span>
                    </label>
                    {teamsOn.includes(team.id) && (
                      <div className="ov-nested">
                        {team.people.map((person) => (
                          <label className="ov-check" key={person.id}>
                            <input
                              type="checkbox"
                              checked={!leftOut.includes(`${team.id}/${person.id}`)}
                              onChange={() => toggle(leftOut, setLeftOut, `${team.id}/${person.id}`)}
                            />
                            {shownName(person.name)}
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                <p className="ov-soft">
                  {invite.size === 0
                    ? "Nobody is invited yet. You can also send the schedule's link once it is made."
                    : `${invite.size} invited. Each is asked to join, and their week is shown to nobody until they do.`}
                </p>
              </>
            )}
          </Section>

          {refused && <Notice kind="error">{refused}</Notice>}
          <span className="ov-row">
            <Button type="submit" disabled={busy}>
              Make schedule
            </Button>
            <Button kind="secondary" onClick={() => setMaking(false)}>
              Cancel
            </Button>
          </span>
        </form>
      </Dialog>
    </Page>
  );
}

// Schedules: the ones a person is in, the ones they are invited to, and making a new one.
import { useEffect, useState } from "react";
import type { MouseEvent } from "react";
import { Button, Dialog, Empty, Field, Link, Notice, Page, Section, go } from "@slice/kit";
import { ask, shownName } from "../parts/api.js";
import { Check, Hours, TeamPicker } from "../parts/form.tsx";
import type { Team } from "../parts/form.tsx";
import { chosenPeople, teamsFrom } from "../parts/teams.js";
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

  const invite = chosenPeople(teams, teamsOn, leftOut);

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
        invite,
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
          <p>
            New to Overlap? <Link to="/demo">See a demo schedule</Link> with made-up people first.
          </p>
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
          <Hours from={from} to={to} onFrom={setFrom} onTo={setTo} />
          <Check checked={weekend} onChange={setWeekend}>
            Show the weekend
          </Check>

          <Section title="Invite a team">
            {teams.length === 0 ? (
              <p className="ov-soft">
                Slice OS has not told this app about any of your teams. Make the schedule and send its link.
              </p>
            ) : (
              <>
                <TeamPicker teams={teams} teamsOn={teamsOn} leftOut={leftOut} onTeams={setTeamsOn} onLeftOut={setLeftOut} />
                <p className="ov-soft">
                  {invite.length === 0
                    ? "Nobody is invited yet. You can also send the schedule's link once it is made."
                    : `${invite.length} invited. Each is asked to join, and their week is shown to nobody until they do.`}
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

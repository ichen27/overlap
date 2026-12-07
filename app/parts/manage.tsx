// What the person who made a schedule can change, and how anyone else leaves it. Every change
// here is checked again by the server (server.ts): hiding a button is not what keeps a rule.
import { useEffect, useState } from "react";
import { Button, Dialog, Field, Notice, Section, go } from "@slice/kit";
import { ask, shownName } from "./api.js";
import { Check, Hours, TeamPicker } from "./form.tsx";
import type { Team } from "./form.tsx";
import { chosenPeople } from "./teams.js";

type Person = { id: string; name: string; state: string };
export type Shown = {
  id: string;
  name: string;
  startSlot: number;
  endSlot: number;
  weekend: boolean;
  people: Person[];
};

/** Runs one change: says when it is refused, and tells the screen when the schedule is gone. */
function useChange(onChanged: () => void, onGone: () => void) {
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  async function change(what: () => Promise<unknown>) {
    setBusy(true);
    setRefused(null);
    try {
      await what();
      onChanged();
      return true;
    } catch (failed: any) {
      if (failed.status === 404) onGone();
      else setRefused(failed.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, refused, change, clear: () => setRefused(null) };
}

export function Manage({
  open,
  schedule,
  teams,
  myId,
  onClose,
  onChanged,
  onGone,
}: {
  open: boolean;
  schedule: Shown;
  teams: Team[];
  myId: string;
  onClose: () => void;
  onChanged: () => void;
  onGone: () => void;
}) {
  const { busy, refused, change, clear } = useChange(onChanged, onGone);
  const [name, setName] = useState(schedule.name);
  const [from, setFrom] = useState(String(schedule.startSlot));
  const [to, setTo] = useState(String(schedule.endSlot));
  const [weekend, setWeekend] = useState(schedule.weekend);
  const [teamsOn, setTeamsOn] = useState<string[]>([]);
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [said, setSaid] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Each time it opens, the form starts from the schedule as it now is.
  useEffect(() => {
    if (!open) return;
    setName(schedule.name);
    setFrom(String(schedule.startSlot));
    setTo(String(schedule.endSlot));
    setWeekend(schedule.weekend);
    setTeamsOn([]);
    setLeftOut([]);
    setSaid(null);
    setDeleting(false);
    clear();
  }, [open]);

  const at = `/api/schedules/${encodeURIComponent(schedule.id)}`;
  const inIt = schedule.people.map((person) => person.id);
  // Teams, without the people already in the schedule.
  const toInvite = teams
    .map((team) => ({ ...team, people: team.people.filter((person) => !inIt.includes(person.id)) }))
    .filter((team) => team.people.length > 0);
  const invite = chosenPeople(toInvite, teamsOn, leftOut);
  const others = schedule.people.filter((person) => person.id !== myId);

  return (
    <Dialog open={open} title="Manage this schedule" onClose={onClose}>
      {/* What the last change did stays in view however far down the dialog the person is. */}
      <div className="ov-sticky">
        {refused && <Notice kind="error">{refused}</Notice>}
        {said && !refused && <Notice>{said}</Notice>}
      </div>

      <Section title="Name and hours">
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const saved = await change(() => ask("PATCH", at, { name, startSlot: Number(from), endSlot: Number(to), weekend }));
            if (saved) setSaid("Saved.");
          }}
        >
          <Field label="Name" value={name} onChange={setName} maxLength={80} required />
          <Hours from={from} to={to} onFrom={setFrom} onTo={setTo} />
          <Check checked={weekend} onChange={setWeekend}>
            Show the weekend
          </Check>
          <span className="ov-row">
            <Button type="submit" disabled={busy}>
              Save
            </Button>
          </span>
        </form>
      </Section>

      <Section title="Invite people">
        {toInvite.length === 0 ? (
          <p className="ov-soft">
            {teams.length === 0
              ? "Slice OS has not told this app about any of your teams. Send the schedule's link instead."
              : "Everyone on your teams is already in this schedule or invited. Anyone else can join with its link."}
          </p>
        ) : (
          <>
            <TeamPicker teams={toInvite} teamsOn={teamsOn} leftOut={leftOut} onTeams={setTeamsOn} onLeftOut={setLeftOut} />
            <span className="ov-row">
              <Button
                kind="secondary"
                disabled={busy || invite.length === 0}
                onClick={async () => {
                  const sent = await change(() => ask("POST", `${at}/invite`, { people: invite }));
                  if (!sent) return;
                  setSaid(`${invite.length} invited. Their week is shown to nobody until they join.`);
                  setTeamsOn([]);
                  setLeftOut([]);
                }}
              >
                {invite.length === 0 ? "Invite" : `Invite ${invite.length}`}
              </Button>
            </span>
          </>
        )}
      </Section>

      <Section title="People">
        {others.length === 0 ? (
          <p className="ov-soft">Nobody else is in this schedule yet.</p>
        ) : (
          <ul className="ov-list">
            {others.map((person) => (
              <li key={person.id} className="ov-line">
                <span>
                  {shownName(person.name)}
                  {person.state === "invited" && <span className="ov-soft"> · invited</span>}
                </span>
                <Button
                  kind="secondary"
                  disabled={busy}
                  aria-label={`Remove ${shownName(person.name)}`}
                  onClick={async () => {
                    const removed = await change(() => ask("DELETE", `${at}/people/${encodeURIComponent(person.id)}`));
                    if (removed) setSaid(`${shownName(person.name)} is no longer in this schedule.`);
                  }}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="The link">
        <p className="ov-soft">Anyone at Slice who has the link can join. Replace it if it went somewhere it should not have. The old link stops working.</p>
        <span className="ov-row">
          <Button
            kind="secondary"
            disabled={busy}
            onClick={async () => {
              const replaced = await change(() => ask("POST", `${at}/link`));
              if (replaced) setSaid("The link is replaced. Copy link now gives the new one.");
            }}
          >
            Replace the link
          </Button>
        </span>
      </Section>

      <Section title="Delete">
        {deleting ? (
          <>
            <p>Delete “{schedule.name}” for everyone in it? This cannot be undone. Nobody's own week is deleted.</p>
            <span className="ov-row">
              <Button
                disabled={busy}
                onClick={async () => {
                  const deleted = await change(() => ask("DELETE", at));
                  if (deleted) go("/");
                }}
              >
                Delete it
              </Button>
              <Button kind="secondary" onClick={() => setDeleting(false)}>
                Keep it
              </Button>
            </span>
          </>
        ) : (
          <span className="ov-row">
            <Button kind="secondary" onClick={() => setDeleting(true)}>
              Delete this schedule
            </Button>
          </span>
        )}
      </Section>
    </Dialog>
  );
}

/** Leaving, for someone who did not make the schedule. Asked once more before it happens. */
export function Leave({
  open,
  schedule,
  myId,
  onClose,
  onGone,
}: {
  open: boolean;
  schedule: Shown;
  myId: string;
  onClose: () => void;
  onGone: () => void;
}) {
  const { busy, refused, change } = useChange(() => {}, onGone);
  return (
    <Dialog open={open} title="Leave this schedule" onClose={onClose}>
      {refused && <Notice kind="error">{refused}</Notice>}
      <p>
        Leave “{schedule.name}”? The people in it will no longer see when you are busy, and you will no longer see them.
        You can join again with its link.
      </p>
      <span className="ov-row">
        <Button
          disabled={busy}
          onClick={async () => {
            const left = await change(() =>
              ask("DELETE", `/api/schedules/${encodeURIComponent(schedule.id)}/people/${encodeURIComponent(myId)}`),
            );
            if (left) go("/");
          }}
        >
          Leave
        </Button>
        <Button kind="secondary" onClick={onClose}>
          Stay
        </Button>
      </span>
    </Dialog>
  );
}

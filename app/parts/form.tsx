// The pieces of a schedule's form that Schedules (a new one) and Manage (an existing one) share.
import { Select } from "@slice/kit";
import type { ReactNode } from "react";
import { shownName } from "./api.js";
import { slotLabel } from "./week.js";

export type Team = { id: string; label: string; people: { id: string; name: string }[] };

// Whole hours. A schedule shows from one to another; 48 is the midnight that ends the day.
const FROM = Array.from({ length: 24 }, (_, hour) => ({ value: String(hour * 2), label: slotLabel(hour * 2) }));
const TO = Array.from({ length: 24 }, (_, hour) => ({
  value: String(hour * 2 + 2),
  label: hour === 23 ? "12 AM, the end of the day" : slotLabel(hour * 2 + 2),
}));
/** A schedule's hours can be half hours if made another way; such a one is listed as it is. */
const withValue = (options: { value: string; label: string }[], value: string) =>
  options.some((option) => option.value === value) ? options : [...options, { value, label: slotLabel(Number(value)) }];

/** The hours a schedule's map shows. */
export function Hours({ from, to, onFrom, onTo }: { from: string; to: string; onFrom: (value: string) => void; onTo: (value: string) => void }) {
  return (
    <div className="ov-pair">
      <Select label="Show from" value={from} onChange={onFrom} options={withValue(FROM, from)} />
      <Select label="to" value={to} onChange={onTo} options={withValue(TO, to)} />
    </div>
  );
}

/** A tick box with its words. The kit has none. */
export function Check({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children?: ReactNode }) {
  return (
    <label className="ov-check">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

const toggled = (list: string[], item: string) => (list.includes(item) ? list.filter((one) => one !== item) : [...list, item]);

/**
 * Teams to invite from: a tick a team, and under a ticked team its people, all ticked.
 * `teamsOn` are the teams ticked; `leftOut` the people unticked, each as "team/person"
 * (parts/teams.js, chosenPeople, turns the two into the people to invite).
 */
export function TeamPicker({
  teams,
  teamsOn,
  leftOut,
  onTeams,
  onLeftOut,
}: {
  teams: Team[];
  teamsOn: string[];
  leftOut: string[];
  onTeams: (next: string[]) => void;
  onLeftOut: (next: string[]) => void;
}) {
  return (
    <>
      {teams.map((team) => (
        <div key={team.id}>
          <Check checked={teamsOn.includes(team.id)} onChange={() => onTeams(toggled(teamsOn, team.id))}>
            {team.label} <span className="ov-soft">· {team.people.length} besides you</span>
          </Check>
          {teamsOn.includes(team.id) && (
            <div className="ov-nested">
              {team.people.map((person) => (
                <Check
                  key={person.id}
                  checked={!leftOut.includes(`${team.id}/${person.id}`)}
                  onChange={() => onLeftOut(toggled(leftOut, `${team.id}/${person.id}`))}
                >
                  {shownName(person.name)}
                </Check>
              ))}
            </div>
          )}
        </div>
      ))}
    </>
  );
}

// A schedule drawn: the line on who it covers, the map of the week, the half hour pointed at, the
// best times and the people. The schedule screen draws a real schedule with it and the demo
// draws a made-up one, so the two always look and work the same.
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Link, Notice, Person, Section, Select } from "@slice/kit";
import { heatStep } from "./best.js";
import { WeekGrid } from "./grid.tsx";
import { blockDetail, coverLine, mapOf, outlineClass, peopleLines, timeLine } from "./view.js";
import { DAY_LONG, isBusy, slotAt, slotLabel, weekLabel } from "./week.js";

const LENGTHS = [
  { value: "1", label: "30 min" },
  { value: "2", label: "1 hour" },
  { value: "3", label: "1.5 hours" },
  { value: "4", label: "2 hours" },
];

type Time = { day: number; start: number; end: number; without: { id: string; name: string } | null };
const keyOf = (time: Time) => `${time.day}/${time.start}/${time.end}/${time.without?.id ?? ""}`;

/**
 * `answer` is a schedule as GET /api/schedules/:id sends it. It is drawn only while `current`
 * says it is for the schedule and the week being shown; until then the map says it is loading
 * `monday`. `children` go under the line on who the map covers. `about` gives a line to show
 * under a person's name, by their ID, when there is more to say about them.
 */
export function ScheduleMap({
  answer,
  current,
  monday,
  myId,
  semester,
  about,
  children,
}: {
  answer: any;
  current: boolean;
  monday: string;
  myId: string;
  semester: string | null;
  about?: (id: string) => string | undefined;
  children?: ReactNode;
}) {
  const [length, setLength] = useState("2");
  const [who, setWho] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [pressed, setPressed] = useState<number | null>(null);
  const [pointed, setPointed] = useState<number | null>(null);

  // What was chosen on one week's map means nothing on another's.
  useEffect(() => {
    setTime(null);
    setPressed(null);
    setPointed(null);
  }, [monday, answer?.id]);

  const shown = current ? answer : null;
  const map = useMemo(() => (shown ? mapOf(shown, Number(length)) : null), [shown, length]);

  const whoPerson = map?.covered.find((person: any) => person.id === who) ?? null;
  const chosen: Time | null = map?.best.find((one: Time) => keyOf(one) === time) ?? null;
  const picked = new Set<number>();
  if (chosen) for (let slot = chosen.start; slot < chosen.end; slot++) picked.add(slotAt(chosen.day, slot));
  if (pressed !== null) picked.add(pressed);
  const pointedAt = pressed ?? pointed;
  const detail = map && pointedAt !== null ? blockDetail(map, pointedAt) : null;
  const rows = answer.endSlot - answer.startSlot;
  const leftOutMe = map && myId && map.notCovered.some((person: any) => person.id === myId && person.state === "joined");

  return (
    <>
      <p className="ov-cover">{map ? coverLine(map) : " "}</p>
      {children}
      {leftOutMe && (
        <Notice>
          You have not filled in your week, so this map leaves you out. <Link to="/mine">Fill in my week</Link>
        </Notice>
      )}

      <div className="ov-team">
        <div className="ov-main">
          <Section>
            {map ? (
              <div className={whoPerson ? "ov-map ov-dim" : "ov-map"}>
                <WeekGrid
                  label={`${answer.name}, ${weekLabel(monday).toLowerCase()}: how many people are busy in each half hour`}
                  days={map.days}
                  startSlot={answer.startSlot}
                  endSlot={answer.endSlot}
                  cellClass={(index) =>
                    `ov-heat-${heatStep(map.counts[index], map.covered.length)}${outlineClass(map, index, answer.startSlot, answer.endSlot)}${
                      whoPerson && isBusy(whoPerson.busy, index) ? " ov-who" : ""
                    }${picked.has(index) ? " ov-picked" : ""}`
                  }
                  cellLabel={(index) => {
                    const when = `${DAY_LONG[Math.floor(index / 48)]} ${slotLabel(index % 48)}`;
                    if (map.covered.length === 0) return `${when}, nobody covered`;
                    const count = map.counts[index];
                    return `${when}, ${count === 0 ? "nobody busy" : `${count} of ${map.covered.length} busy`}${
                      map.outlined.has(index) ? ", everyone free for the whole meeting" : ""
                    }${picked.has(index) ? ", chosen" : ""}`;
                  }}
                  onPoint={setPointed}
                  onPress={(index) => setPressed(index === pressed ? null : index)}
                />
              </div>
            ) : (
              <p className="ov-status" style={{ minHeight: rows * 20 + 26 }}>
                Loading the w{weekLabel(monday).slice(1)}…
              </p>
            )}
            <p className="ov-legend">
              <span className="ov-ramp" aria-hidden="true">
                {[0, 1, 2, 3, 4, 5].map((step) => (
                  <i key={step} className={`ov-sw ov-heat-${step}`} />
                ))}
              </span>
              <span>nobody busy to everyone busy</span>
              <i className="ov-sw ov-sw-free" aria-hidden="true" />
              <span>everyone free for the whole meeting</span>
            </p>
          </Section>

          <Section title="This half hour">
            {detail ? (
              <div className="ov-detail">
                <p>
                  <strong>{detail.when}</strong>
                </p>
                {map!.covered.length === 0 ? (
                  <p>Nobody in this schedule has filled in a week yet.</p>
                ) : (
                  <>
                    <p>{detail.busy.length ? `Busy: ${detail.busy.join(", ")}` : "Nobody is busy."}</p>
                    <p>{detail.free.length ? `Free: ${detail.free.join(", ")}` : "Nobody is free."}</p>
                  </>
                )}
                {map!.notCovered.length > 0 && (
                  <p className="ov-soft">Not covered: {peopleLines({ covered: [], notCovered: map!.notCovered }, { myId, semester }).map((line) => line.name).join(", ")}</p>
                )}
              </div>
            ) : (
              <p className="ov-soft">Point at a block of the map, or press one, to see who is busy and who is free then.</p>
            )}
          </Section>
        </div>

        <div className="ov-side">
          <Section title="Best times">
            <Select label="For a meeting of" value={length} onChange={setLength} options={LENGTHS} />
            {!map ? null : map.covered.length === 0 ? (
              <p className="ov-soft">Nobody in this schedule has filled in a week yet.</p>
            ) : map.best.length === 0 ? (
              <p className="ov-soft">No time this week has at most one person busy. Try a shorter meeting.</p>
            ) : (
              <ul className="ov-list">
                {map.best.map((one: Time) => {
                  const line = timeLine(one);
                  const key = keyOf(one);
                  return (
                    <li key={key}>
                      <button type="button" className="ov-pick" aria-pressed={key === time} onClick={() => setTime(key === time ? null : key)}>
                        <strong>{line.when}</strong>
                        <span className="ov-soft">{line.note}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          <Section title="People">
            {map && (
              <ul className="ov-list">
                {peopleLines(map, { myId, semester }).map((line) => {
                  const more = about?.(line.id);
                  const inside = (
                    <>
                      <span className="ov-name">
                        <Person name={line.person.name ?? ""} size={26} />
                        {line.name}
                      </span>
                      <span className={line.covered ? "ov-soft" : "ov-soft ov-warn"}>{line.note}</span>
                      {more && <span className="ov-soft ov-about">{more}</span>}
                    </>
                  );
                  return (
                    <li key={line.id}>
                      {line.covered ? (
                        <button type="button" className="ov-pick" aria-pressed={line.id === who} onClick={() => setWho(line.id === who ? null : line.id)}>
                          {inside}
                        </button>
                      ) : (
                        <span className="ov-pick ov-pick-none">{inside}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {whoPerson && <p className="ov-soft">The hatched blocks are when the person chosen is busy. Press their name again to clear.</p>}
          </Section>
        </div>
      </div>
    </>
  );
}

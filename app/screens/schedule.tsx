// A schedule: everyone's busy times laid over each other as a map of the week, the best times
// to meet, and the people in it.
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Empty, Field, Link, Notice, Page, Person, Section, Select, useMe } from "@slice/kit";
import { ask } from "../parts/api.js";
import { heatStep } from "../parts/best.js";
import type { Team } from "../parts/form.tsx";
import { WeekGrid } from "../parts/grid.tsx";
import { Leave, Manage } from "../parts/manage.tsx";
import { teamsFrom } from "../parts/teams.js";
import { blockDetail, coverLine, mapOf, outlineClass, peopleLines, timeLine } from "../parts/view.js";
import { DAY_LONG, isBusy, mondayOf, shiftWeek, slotAt, slotLabel, weekLabel } from "../parts/week.js";
import { joinAddress } from "../parts/words.js";

const GONE = "This schedule is gone, or you are not in it.";
const LENGTHS = [
  { value: "1", label: "30 min" },
  { value: "2", label: "1 hour" },
  { value: "3", label: "1.5 hours" },
  { value: "4", label: "2 hours" },
];

type Time = { day: number; start: number; end: number; without: { id: string; name: string } | null };
const keyOf = (time: Time) => `${time.day}/${time.start}/${time.end}/${time.without?.id ?? ""}`;
const idInAddress = () => new URLSearchParams(window.location.search).get("id") ?? "";

export default function Schedule() {
  const me = useMe();
  const [id, setId] = useState(idInAddress);
  const [monday, setMonday] = useState(() => mondayOf(new Date()));
  // The server's last answer. It is drawn only while it is for the week chosen.
  const [answer, setAnswer] = useState<any>(null);
  const [gone, setGone] = useState(!id);
  const [failed, setFailed] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [semester, setSemester] = useState<string | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);

  const [length, setLength] = useState("2");
  const [who, setWho] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [pressed, setPressed] = useState<number | null>(null);
  const [pointed, setPointed] = useState<number | null>(null);
  const [copied, setCopied] = useState<"no" | "yes" | "by hand">("no");
  const [managing, setManaging] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // Back and forward between two schedules keep this screen and change only the address.
  useEffect(() => {
    const moved = () => setId(idInAddress());
    window.addEventListener("popstate", moved);
    return () => window.removeEventListener("popstate", moved);
  }, []);

  useEffect(() => {
    if (!id) return setGone(true);
    let showing = true;
    ask("GET", `/api/schedules/${encodeURIComponent(id)}?week=${monday}`).then(
      (schedule) => {
        if (!showing) return;
        setAnswer(schedule);
        setGone(false);
        setFailed(null);
      },
      (error) => {
        if (!showing) return;
        // Removed, deleted, never there: the same words, and nothing of it stays on screen.
        if (error.status === 404) {
          setGone(true);
          setAnswer(null);
        } else setFailed(error.message);
      },
    );
    return () => {
      showing = false;
    };
  }, [id, monday, tries]);

  // Other people's weeks change without this person doing anything, so the schedule is read
  // again whenever they come back to this window.
  useEffect(() => {
    const again = () => document.visibilityState === "visible" && setTries((count) => count + 1);
    window.addEventListener("focus", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener("focus", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, []);

  // The current semester, and for the maker the teams to invite from. Neither is needed to draw.
  useEffect(() => {
    if (!me) return;
    let showing = true;
    fetch("/__slice/organization")
      .then((response) => (response.ok ? response.json() : null))
      .then((firm) => {
        if (!showing || !firm) return;
        if (typeof firm.semester === "string") setSemester(firm.semester);
        setTeams(teamsFrom(firm, me.id));
      })
      .catch(() => {});
    return () => {
      showing = false;
    };
  }, [me?.id]);

  // What was chosen on one week's map means nothing on another's.
  useEffect(() => {
    setTime(null);
    setPressed(null);
    setPointed(null);
  }, [monday, id]);

  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (copyTimer.current && clearTimeout(copyTimer.current)), []);

  const shown = answer && answer.week === monday && answer.id === id ? answer : null;
  const map = useMemo(() => (shown ? mapOf(shown, Number(length)) : null), [shown, length]);

  if (gone)
    return (
      <Page fill title="Schedule">
        <Empty title={GONE}>
          <p>
            <Link to="/">Go to Schedules</Link>
          </p>
        </Empty>
      </Page>
    );
  if (!answer)
    return (
      <Page fill title="Schedule">
        {failed ? (
          <>
            <Notice kind="error">{failed}</Notice>
            <Button onClick={() => setTries(tries + 1)}>Try again</Button>
          </>
        ) : (
          <p className="ov-status">Loading the schedule…</p>
        )}
      </Page>
    );

  const myId = me?.id ?? "";
  const joinLink = `${window.location.origin}${joinAddress(answer.link)}`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(joinLink);
      setCopied("yes");
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied("no"), 2000);
    } catch {
      // The browser would not: the link is shown, to copy by hand.
      setCopied("by hand");
    }
  }

  const whoPerson = map?.covered.find((person: any) => person.id === who) ?? null;
  const chosen: Time | null = map?.best.find((one: Time) => keyOf(one) === time) ?? null;
  const picked = new Set<number>();
  if (chosen) for (let slot = chosen.start; slot < chosen.end; slot++) picked.add(slotAt(chosen.day, slot));
  if (pressed !== null) picked.add(pressed);
  const about = pressed ?? pointed;
  const detail = map && about !== null ? blockDetail(map, about) : null;
  const rows = answer.endSlot - answer.startSlot;
  const leftOutMe = map && myId && map.notCovered.some((person: any) => person.id === myId && person.state === "joined");

  return (
    <Page
      fill
      title={answer.name}
      actions={
        <>
          <div className="ov-weeks">
            <Button kind="secondary" aria-label="Earlier week" onClick={() => setMonday(shiftWeek(monday, -1))}>
              Earlier
            </Button>
            <strong>{weekLabel(monday)}</strong>
            <Button kind="secondary" aria-label="Later week" onClick={() => setMonday(shiftWeek(monday, 1))}>
              Later
            </Button>
          </div>
          <Button kind="secondary" onClick={copy}>
            {copied === "yes" ? "Link copied" : "Copy link"}
          </Button>
          <span className="ov-hidden" role="status">
            {copied === "yes" ? "Link copied" : ""}
          </span>
          {answer.mine ? (
            <Button kind="secondary" onClick={() => setManaging(true)}>
              Manage
            </Button>
          ) : (
            <Button kind="secondary" onClick={() => setLeaving(true)}>
              Leave this schedule
            </Button>
          )}
        </>
      }
    >
      <p className="ov-cover">{map ? coverLine(map) : " "}</p>
      {failed && (
        <Notice kind="error">
          <span className="ov-notice-row">
            <span>{failed}</span>
            <Button kind="secondary" onClick={() => setTries(tries + 1)}>
              Try again
            </Button>
          </span>
        </Notice>
      )}
      {leftOutMe && (
        <Notice>
          You have not filled in your week, so this map leaves you out. <Link to="/mine">Fill in my week</Link>
        </Notice>
      )}
      {copied === "by hand" && (
        <Field
          label="Your browser would not copy it. Copy this link and send it."
          value={joinLink}
          onChange={() => {}}
          readOnly
          onFocus={(event) => event.target.select()}
        />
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
                  const inside = (
                    <>
                      <span className="ov-name">
                        <Person name={line.person.name ?? ""} size={26} />
                        {line.name}
                      </span>
                      <span className={line.covered ? "ov-soft" : "ov-soft ov-warn"}>{line.note}</span>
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

      {answer.mine ? (
        <Manage
          open={managing}
          schedule={answer}
          teams={teams}
          myId={myId}
          onClose={() => setManaging(false)}
          onChanged={() => setTries((count) => count + 1)}
          onGone={() => {
            setManaging(false);
            setGone(true);
          }}
        />
      ) : (
        <Leave open={leaving} schedule={answer} myId={myId} onClose={() => setLeaving(false)} onGone={() => setGone(true)} />
      )}
    </Page>
  );
}

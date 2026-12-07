// My week: the times a person is busy. One usual week, used by every schedule they are in, and
// changes for single weeks. Painting saves as it goes.
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Notice, Page, Section, Tabs } from "@slice/kit";
import { ask, createSaver, fontsIn } from "../parts/api.js";
import { WeekGrid } from "../parts/grid.tsx";
import { beginStroke, continueStroke } from "../parts/paint.js";
import {
  DAY_LONG,
  EMPTY_WEEK,
  hasBusy,
  hoursBusy,
  isBusy,
  mixWeeks,
  mondayOf,
  shiftWeek,
  slotLabel,
  weekLabel,
} from "../parts/week.js";

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const DAY_START = 16; // 8 AM
const DAY_END = 44; // 10 PM

type Saving = "idle" | "saving" | "saved" | { error: string };

const hours = (count: number) => `${count} ${count === 1 ? "hour" : "hours"}`;

export default function Mine() {
  // What the server last said of this person, or why it could not be asked.
  const [loaded, setLoaded] = useState<"loading" | "ready" | { error: string }>("loading");
  const [tries, setTries] = useState(0);
  // Whether a usual week is saved at all. Until one is, this person is covered by no schedule.
  const [filled, setFilled] = useState(false);
  // How things stood when the screen opened. A notice shown then keeps its place, with new
  // words, once it is dealt with: the grid must not move under someone who is painting.
  const [opened, setOpened] = useState<{ filled: boolean; semester: string | null }>({ filled: true, semester: null });
  const [usual, setUsual] = useState(EMPTY_WEEK);
  const [savedSemester, setSavedSemester] = useState<string | null>(null);
  const [semester, setSemester] = useState<string | null>(null);

  const [mode, setMode] = useState<"usual" | "week">("usual");
  const [monday, setMonday] = useState(() => mondayOf(new Date()));
  // One week's differences from the usual week, kept with the week they are for, so one week's
  // are never drawn or saved as another's. `changes` is null until the chosen week's are read.
  const [read, setRead] = useState<{ monday: string; changes: string } | null>(null);
  const changes = read && read.monday === monday ? read.changes : null;
  const setChanges = (next: string) => setRead({ monday: now.current.monday, changes: next });
  const [weekError, setWeekError] = useState<string | null>(null);
  const [allHours, setAllHours] = useState(false);
  const [saving, setSaving] = useState<Saving>("idle");

  // The newest of each, for handlers that outlive a drawing of the screen.
  const now = useRef({ usual, changes, mode, monday, semester });
  now.current = { usual, changes, mode, monday, semester };

  useEffect(() => {
    let showing = true;
    setLoaded("loading");
    ask("GET", "/api/me").then(
      async (me) => {
        // The grid is not drawn until the font is in: a notice above it that re-wraps when the
        // font arrives would move the grid under someone already painting.
        await fontsIn();
        if (!showing) return;
        setFilled(me.usual !== null);
        setOpened({ filled: me.usual !== null, semester: me.usualSemester });
        setUsual(me.usual ?? EMPTY_WEEK);
        setSavedSemester(me.usualSemester);
        setLoaded("ready");
      },
      (error) => showing && setLoaded({ error: error.message }),
    );
    // Which semester it is comes from Slice OS. Without it, nothing is said about semesters.
    fetch("/__slice/organization")
      .then((response) => (response.ok ? response.json() : null))
      .then((firm) => showing && typeof firm?.semester === "string" && setSemester(firm.semester))
      .catch(() => {});
    return () => {
      showing = false;
    };
  }, [tries]);

  // One week's changes are read when that week is chosen. An answer for a week the person has
  // already left is dropped.
  useEffect(() => {
    if (mode !== "week" || !filled) return;
    let showing = true;
    setWeekError(null);
    ask("GET", `/api/me/weeks/${monday}`).then(
      (answer) => showing && setRead({ monday, changes: answer.changes }),
      (error) => showing && setWeekError(error.message),
    );
    return () => {
      showing = false;
    };
  }, [mode, monday, filled, tries]);

  // Saves go one at a time, the newest painting last (parts/api.js). The usual week has one
  // line of saves and each single week its own, so leaving a week never drops what was painted.
  const savers = useRef<Record<string, (value: string) => void>>({});
  function save(key: string, value: string) {
    savers.current[key] ??=
      key === "usual"
        ? createSaver(
            (week: string) => ask("PUT", "/api/me/usual", { week, ...(now.current.semester ? { semester: now.current.semester } : {}) }),
            (state: Saving) => {
              setSaving(state);
              if (state === "saved") {
                setFilled(true);
                setSavedSemester(now.current.semester);
              }
            },
          )
        : createSaver((sent: string) => ask("PUT", `/api/me/weeks/${key}`, { changes: sent }), setSaving);
    savers.current[key](value);
  }
  const saveUsual = (week: string) => save("usual", week);
  const saveShown = () =>
    now.current.mode === "usual" ? saveUsual(now.current.usual) : save(now.current.monday, now.current.changes ?? EMPTY_WEEK);

  const week = mode === "usual" ? usual : changes === null ? null : mixWeeks(usual, changes);

  // Painting. The grid changes at once; the week is saved when the drag ends.
  const stroke = useRef<{ to: boolean; week: string } | null>(null);
  const show = (painted: string) =>
    now.current.mode === "usual" ? setUsual(painted) : setChanges(mixWeeks(now.current.usual, painted));
  const painter = useMemo(
    () => ({
      begin(index: number) {
        const { usual, changes, mode } = now.current;
        const from = mode === "usual" ? usual : changes === null ? null : mixWeeks(usual, changes);
        if (from === null) return;
        stroke.current = beginStroke(from, index);
        show(stroke.current.week);
      },
      over(index: number) {
        if (!stroke.current) return;
        const next = continueStroke(stroke.current, index);
        if (next === stroke.current) return;
        stroke.current = next;
        show(next.week);
      },
      end() {
        if (!stroke.current) return;
        const painted = stroke.current.week;
        stroke.current = null;
        if (now.current.mode === "usual") saveUsual(painted);
        else save(now.current.monday, mixWeeks(now.current.usual, painted));
      },
    }),
    [],
  );

  if (loaded === "loading")
    return (
      <Page fill title="My week">
        <p className="ov-status">Loading your week…</p>
      </Page>
    );
  if (loaded !== "ready")
    return (
      <Page fill title="My week">
        <Notice kind="error">{loaded.error}</Notice>
        <Button onClick={() => setTries(tries + 1)}>Try again</Button>
      </Page>
    );

  const startSlot = allHours ? 0 : DAY_START;
  const endSlot = allHours ? 48 : DAY_END;
  const within = week === null ? 0 : hoursBusy(week, startSlot, endSlot, ALL_DAYS);
  const outside = week === null ? 0 : hoursBusy(week, 0, 48, ALL_DAYS) - within;
  const which = mode === "usual" ? "a usual week" : `the w${weekLabel(monday).slice(1)}`;
  const where = allHours ? "over the whole day" : `between ${slotLabel(DAY_START)} and ${slotLabel(DAY_END)}`;
  // A usual week saved in an earlier semester than this one.
  const wasFrom = opened.filled && opened.semester && semester && opened.semester !== semester ? opened.semester : null;
  const stale = wasFrom !== null && savedSemester !== semester;

  const status =
    saving === "saving" ? "Saving…" : saving === "saved" ? "Saved" : typeof saving === "object" ? "Not saved" : "";

  return (
    <Page fill title="My week" actions={<span className="ov-status" role="status">{status}</span>}>
      {typeof saving === "object" && (
        <Notice kind="error">
          <span className="ov-notice-row">
            <span>{saving.error} What you marked is still on screen.</span>
            <Button kind="secondary" onClick={saveShown}>
              Try again
            </Button>
          </span>
        </Notice>
      )}
      {!opened.filled && (
        <Notice>
          <span className="ov-notice-row">
            {filled ? (
              <span>Your usual week is saved. Every change you make from here saves as you go.</span>
            ) : (
              <>
                <span>
                  You have not filled in a usual week. Drag across the times you are busy. If nothing repeats, choose
                  Nothing repeats.
                </span>
                <Button kind="secondary" onClick={() => saveUsual(usual)}>
                  Nothing repeats
                </Button>
              </>
            )}
          </span>
        </Notice>
      )}
      {wasFrom && (
        <Notice>
          <span className="ov-notice-row">
            {stale ? (
              <>
                <span>Your usual week is from {wasFrom}. Check it still holds.</span>
                <Button kind="secondary" onClick={() => saveUsual(usual)}>
                  It still holds
                </Button>
              </>
            ) : (
              <span>Your usual week now counts for {semester}.</span>
            )}
          </span>
        </Notice>
      )}

      <div className="ov-bar">
        {filled && (
          <Tabs
            label="Which week to mark"
            tabs={[
              { id: "usual", label: "My usual week" },
              { id: "week", label: "One week only" },
            ]}
            value={mode}
            onChange={(id) => setMode(id === "week" ? "week" : "usual")}
          />
        )}
        {mode === "week" && (
          <div className="ov-weeks">
            <Button kind="secondary" aria-label="Earlier week" onClick={() => setMonday(shiftWeek(monday, -1))}>
              Earlier
            </Button>
            <strong>{weekLabel(monday)}</strong>
            <Button kind="secondary" aria-label="Later week" onClick={() => setMonday(shiftWeek(monday, 1))}>
              Later
            </Button>
          </div>
        )}
        <div className="ov-bar-end">
          {mode === "week" && changes !== null && hasBusy(changes) && (
            <Button
              kind="secondary"
              onClick={() => {
                setChanges(EMPTY_WEEK);
                save(monday, EMPTY_WEEK);
              }}
            >
              Back to my usual week
            </Button>
          )}
          <Button kind="secondary" aria-pressed={allHours} onClick={() => setAllHours(!allHours)}>
            {allHours ? "Show 8 AM to 10 PM" : "Show all hours"}
          </Button>
        </div>
      </div>

      <Section>
        {weekError ? (
          <>
            <Notice kind="error">{weekError}</Notice>
            <Button onClick={() => setTries(tries + 1)}>Try again</Button>
          </>
        ) : week === null ? (
          <p className="ov-status">Loading the w{weekLabel(monday).slice(1)}…</p>
        ) : (
          <>
            <WeekGrid
              label={mode === "usual" ? "My usual week. Drag across the times you are busy." : `${weekLabel(monday)}. Drag across the times you are busy.`}
              days={ALL_DAYS}
              startSlot={startSlot}
              endSlot={endSlot}
              cellClass={(index) =>
                `${isBusy(week, index) ? "ov-busy" : ""}${mode === "week" && changes !== null && isBusy(changes, index) ? " ov-changed" : ""}`
              }
              cellLabel={(index) =>
                `${DAY_LONG[Math.floor(index / 48)]} ${slotLabel(index % 48)}, ${isBusy(week, index) ? "busy" : "free"}${
                  mode === "week" && changes !== null && isBusy(changes, index) ? ", changed for this week" : ""
                }`
              }
              onStroke={painter}
            />
            <p className="ov-under">
              {within === 0 ? `Nothing marked busy in ${which}, ${where}.` : `Busy ${hours(within)} in ${which}, ${where}.`}
              {outside > 0 && ` Another ${hours(outside)} outside those times: choose Show all hours to see them.`}
              {mode === "week" && " A dot marks a time that differs from your usual week."}
            </p>
          </>
        )}
      </Section>
    </Page>
  );
}

// A schedule: everyone's busy times laid over each other as a map of the week, the best times
// to meet, and the people in it.
import { useEffect, useRef, useState } from "react";
import { Button, Empty, Field, Link, Notice, Page, useMe } from "@slice/kit";
import { ask } from "../parts/api.js";
import type { Team } from "../parts/form.tsx";
import { Leave, Manage } from "../parts/manage.tsx";
import { ScheduleMap } from "../parts/map.tsx";
import { teamsFrom } from "../parts/teams.js";
import { mondayOf, shiftWeek, weekLabel } from "../parts/week.js";
import { joinAddress } from "../parts/words.js";

const GONE = "This schedule is gone, or you are not in it.";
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

  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (copyTimer.current && clearTimeout(copyTimer.current)), []);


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
      <ScheduleMap answer={answer} current={answer.week === monday && answer.id === id} monday={monday} myId={myId} semester={semester}>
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
        {copied === "by hand" && (
          <Field
            label="Your browser would not copy it. Copy this link and send it."
            value={joinLink}
            onChange={() => {}}
            readOnly
            onFocus={(event) => event.target.select()}
          />
        )}
      </ScheduleMap>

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

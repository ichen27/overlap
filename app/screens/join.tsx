// Joining a schedule by its link: what the schedule is, what joining shows to whom, and the choice.
import { useEffect, useState } from "react";
import { Button, Empty, Link, Notice, Page, Section, go } from "@slice/kit";
import { ask, shownName } from "../parts/api.js";
import { JOIN_MEANS, peopleCount, scheduleAddress } from "../parts/words.js";

type Found = { id: string; name: string; maker: { id: string; name: string }; people: number; state: string };

const NO_LINK = "This link no longer works. Ask whoever sent it for a new one.";

export default function Join() {
  const link = new URLSearchParams(window.location.search).get("t") ?? "";
  const [found, setFound] = useState<Found | null>(null);
  // What went wrong: a link that leads nowhere, or a request that failed and can be tried again.
  const [gone, setGone] = useState<string | null>(link ? null : NO_LINK);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!link) return;
    let showing = true;
    setFailed(null);
    ask("GET", `/api/join/${encodeURIComponent(link)}`).then(
      (answer) => {
        if (!showing) return;
        // Someone already in it has nothing to decide.
        if (answer.state === "joined") go(scheduleAddress(answer.id));
        else setFound(answer);
      },
      (error) => showing && (error.status === 404 ? setGone(error.message) : setFailed(error.message)),
    );
    return () => {
      showing = false;
    };
  }, [link, tries]);

  async function join() {
    setBusy(true);
    setFailed(null);
    try {
      const { id } = await ask("POST", `/api/join/${encodeURIComponent(link)}`);
      go(scheduleAddress(id));
    } catch (error: any) {
      if (error.status === 404) setGone(error.message);
      else setFailed(error.message);
    } finally {
      setBusy(false);
    }
  }

  if (gone)
    return (
      <Page fill title="Join a schedule">
        <Empty title={gone}>
          <p>
            <Link to="/">Go to Schedules</Link>
          </p>
        </Empty>
      </Page>
    );

  return (
    <Page fill title="Join a schedule">
      {failed && (
        <Notice kind="error">
          <span className="ov-notice-row">
            <span>{failed}</span>
            {!found && (
              <Button kind="secondary" onClick={() => setTries(tries + 1)}>
                Try again
              </Button>
            )}
          </span>
        </Notice>
      )}
      {found ? (
        <Section title={found.name}>
          <p className="ov-soft">
            Made by {shownName(found.maker.name)} · {peopleCount(found.people)}
          </p>
          <p>{JOIN_MEANS}</p>
          <span className="ov-row">
            <Button disabled={busy} onClick={join}>
              Join
            </Button>
            <Button kind="secondary" onClick={() => go("/")}>
              Not now
            </Button>
          </span>
        </Section>
      ) : (
        !failed && <p className="ov-status">Looking for the schedule…</p>
      )}
    </Page>
  );
}

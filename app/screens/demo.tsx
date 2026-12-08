// The demo: a made-up client team's schedule, drawn by the same parts as a real one, with what
// it shows and what to try. Nothing on this screen is read from or sent to the server.
import { useMemo } from "react";
import { Button, Link, Notice, Page, Section, go } from "@slice/kit";
import { DEMO_PEOPLE, demoSchedule } from "../parts/demo.js";
import { ScheduleMap } from "../parts/map.tsx";
import { mondayOf } from "../parts/week.js";

const ABOUT = new Map(DEMO_PEOPLE.map((person) => [person.id, `${person.role}. ${person.why}`]));

export default function Demo() {
  const monday = useMemo(() => mondayOf(new Date()), []);
  const answer = useMemo(() => demoSchedule(monday), [monday]);

  return (
    <Page
      fill
      title={`Demo: ${answer.name}`}
      actions={<Button onClick={() => go("/")}>Make a real schedule</Button>}
    >
      <Notice>Everyone on this screen is made up, and nothing you press here is saved or shown to anyone.</Notice>

      <div className="ov-demo-intro">
        <Section title="What you are looking at">
          <p>
            Maya Chen leads a made-up client team, Northwind Outfitters, and needs a one-hour kickoff with her team this week. Everyone is
            in classes, at jobs or at practice at different times, so she made this schedule in Overlap and invited her team.
          </p>
          <p>
            Four of them have painted the times they are busy under <strong>My week</strong>. Overlap lays those weeks over each other: the
            darker a half hour, the more people are busy then, and the outlined stretches are when all four are free for the whole meeting.
          </p>
          <p>
            Lena has joined but not filled in her week, and Theo was invited and has not joined. Overlap never guesses that someone is free, so
            it leaves them both out and says so under the title.
          </p>
        </Section>

        <Section title="Try this">
          <ol className="ov-steps">
            <li>
              Under <strong>Best times</strong>, press a time. It lights up on the map.
            </li>
            <li>
              Change <strong>For a meeting of</strong> to 2 hours. Fewer times suit all four, so Overlap adds times that leave one person
              out, and names who.
            </li>
            <li>
              Under <strong>People</strong>, press Jordan. The blocks when Jordan is busy are hatched on the map.
            </li>
            <li>Point at any half hour, or press it, to see who is busy and who is free then.</li>
          </ol>
          <p className="ov-soft">
            For real: fill in <Link to="/mine">My week</Link> once, then make a schedule under <Link to="/">Schedules</Link> and tick your
            team or send its link.
          </p>
        </Section>
      </div>

      <ScheduleMap answer={answer} current monday={monday} myId="" semester={null} about={(id) => ABOUT.get(id)} />
    </Page>
  );
}

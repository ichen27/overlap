# Overlap: design

Approved by the owner on December 7, 2026. A working mockup of the three main screens is in [`docs/mockup/index.html`](../../mockup/index.html), with pictures in [`docs/images/`](../../images/).

## What it is for

Finding a time a Slice team can meet. Each person marks when they are busy. A schedule lays the busy times of its people on top of each other as a map of the week: one color, darker where more people are busy. The app lists the best times for a meeting of a chosen length and outlines them on the map.

The owner's words: "each person puts in a schedule when they're busy week to week. And then there is gonna be an accumulated schedule where it'll sort of look like a heat map ... this will allow for easy clear visibility of what is the best time that works for everybody."

## Who uses it, and how

Active members of Slice Consulting, signed in to Slice OS.

1. **Mark your usual week, once.** Classes, work, anything that repeats. It is kept per person and used by every schedule the person is in.
2. **Make a schedule and add people.** The maker picks one of their Slice teams, which invites its members, or copies the schedule's link into a group chat. A member who opens the link is shown what joining means and asked to join.
3. **Open the schedule.** The map shows one week. The maker and every joined person see the same thing.
4. **When one week is different,** change that week only. The usual week stays as it was.

## Goals

- A team lead reads the best meeting time for the week in one look.
- Filling in a usual week takes under two minutes and is asked for once.
- A person's busy times are shown only to people in a schedule that person has joined.

## Not in the first version

- **People outside Slice.** Every Slice OS app answers only a signed-in member. Slice OS's open pages were merged on December 7, 2026 and are switched off; a guest screen can follow once they are on.
- **Reading a calendar.** A Slice app cannot call another service.
- **Reminders and invitations by email.** A Slice app cannot send email or run on a timer.
- **Booking the meeting.** The app finds the time and stops there.
- **A third level** between busy and free.
- **Reasons.** A block is busy or free; nobody types why.
- **Time zones.** Times are stored as written. Everyone is assumed to be in the same zone.
- **Tools for a member's AI.** A good second version ("find a time for my team").

## What would make it a failure even if it works

- Someone who has filled in nothing is shown, or counted, as free.
- A person's busy times reach someone who is not in a schedule with them, or reach a schedule the person never agreed to join.
- People have to type the same week into every schedule.

## Screens

The app is in Slice OS's app format. Its bar has two sections: **Schedules** (`home`) and **My week** (`mine`). Two more screens are reached from those: `schedule` and `join`. Every screen is a tool screen and fills the window.

### Schedules (`/`)

- The schedules the person has joined, each with how many of its people have filled in a week, and who made it.
- Invitations: schedules the person was added to and has not answered, each with **Join** and **Decline**. The card says what joining shows to whom.
- **New schedule** opens a dialog: a name; the hours the map shows (8 AM to 10 PM unless changed); whether it shows the weekend; and people to invite, chosen from the client teams Slice OS tells the app about. A team can be added whole. The maker is joined at once.
- A person who has not filled in a usual week is told so here, with a link to My week.

### My week (`/mine`)

- A grid of the week in half-hour blocks, Monday to Sunday. Dragging across blocks marks them busy; dragging from a busy block clears. It works with a mouse and with a finger.
- A switch between **My usual week** and **One week only**. One week only has a week picker and marks each block that differs from the usual week. **Back to my usual week** clears that week's changes.
- The grid shows 8 AM to 10 PM. **Show all hours** shows the whole day.
- Changes save as they are made. A failed save says so and keeps what was painted on screen.
- If the usual week was saved in an earlier Slice semester than the current one, a notice asks the person to check it.

### A schedule (`/schedule?id=…`)

- A heading with the schedule's name, how many people the map covers, and the names of those it does not.
- A week picker.
- **The map.** One column a day, one row a half hour, over the schedule's hours. A block's shade is how many of the covered people are busy then: none is white, and five steps of one color run to everyone. Blocks inside a time when everyone is free for the whole chosen meeting length are outlined.
- **Best times**, for a meeting of 30 minutes, 1 hour, 1.5 hours or 2 hours. Up to five. Times when everyone is free come first, longest first. If there are fewer than three, times with exactly one person busy are added, naming the person. Choosing one marks it on the map.
- **People**: each joined person and whether they have filled in a week; each invited person, marked as not yet joined. Choosing a person marks their busy blocks on the map.
- **This half hour**: pointing at or pressing a block lists who is busy and who is free then.
- **Copy link**, for every joined person.
- For the maker: rename, change the hours and the weekend, invite more people, remove a person, replace the link, delete the schedule. Anyone else can leave.

### Join (`/join?t=…`)

- The schedule's name, who made it and how many people are in it.
- One sentence saying that everyone in the schedule will see when the person is busy and free, every week, and never why.
- **Join** and **Not now**. Joining goes to the schedule.

## Rules

1. **Who is covered.** A schedule's map covers the people who have joined it and have saved a usual week. Everyone else in the schedule is named as not covered and is never counted.
2. **A week.** 336 half-hour blocks, Monday 12:00 AM first. A person's week for a given Monday is their usual week with that week's changes applied. A week's changes are kept as the blocks the person painted for that week, each as painted, so a later change to the usual week carries into every other block of a week already adjusted and never undoes a painted one. (Changed while building: kept only as "blocks that differ", a block marked busy for one week turned free when the same time was later added to the usual week.)
3. **Seeing.** A person's busy blocks are sent only to someone who has joined a schedule that the person has also joined, and only through that schedule. An invited person's blocks are sent to nobody, and an invited person is sent nobody's.
4. **Changing.** A person changes only their own weeks. Only the maker renames a schedule, changes its hours, invites, removes others, replaces the link or deletes it. Anyone can remove themself.
5. **Joining.** By the schedule's link, or by accepting an invitation. An invitation exists only because the maker added the person. Replacing the link stops the old one working.
6. **The app's owners and editors get no extra reach.** Slice OS tells the app who they are; the app does not use it.
7. **Limits.** A schedule's name is 1 to 80 characters. A schedule holds up to 60 people. A person can have made up to 50 schedules.

## How it is built

- **A Slice OS member app** in the app format: source under `app/`, built by Slice OS, with Slice OS's components and look (`@slice/kit`). App ID `overlap` if it is free at Slice OS; the ID is permanent.
- **Server code** in the one file Slice OS allows, `app/server.ts`, answering addresses of the app's own under `/api/`. Slice OS's built-in lists cannot say "only the people in this schedule", so the app keeps its own tables in its own database and checks every request itself.
- **Logic that can be tested without a page** (the week's blocks, dates, best times) lives in plain files under `app/parts/`, which the screens import and the tests run directly. `server.ts` cannot import the app's files, so the two checks it needs (a week is 336 zeros and ones; a date is a Monday) are written again there and tested through it.
- **The map is worked out in the browser** from each covered person's week. The server sends those weeks only under rule 3.
- **Local running.** An app's server code cannot run on a developer's computer the way it runs at Slice OS. The repository runs `server.ts` against a local SQLite database, with a copy of Slice OS's server kit (MIT), for tests and for the local preview. The preview can act as any of several made-up members.

## Risks

- **People do not fill it in.** The app cannot remind anyone. It relies on a usual week being quick and asked for once. To be tried with one real team.
- **Saving shared data on Slice OS is new** (switched on December 1, 2026; in the app format since December 7). Rules 3 to 5 are the app's own code, which Slice OS does not review.
- **Adding a whole team may not work for everyone.** Slice OS tells an app about the firm's teams in full only when the person, and everyone who runs the app, is shown the member directory. Anyone else is told only their own teams. The link always works.
- **Unverified at Slice OS:** whether a screen's address keeps its `?id=` under Slice OS's own bar, and whether a signed-out member who opens a join link lands back on it after signing in. Both are checked on the preview.

## Done means

- Two real member accounts in one schedule each see the other's busy blocks, and a third account outside it is refused.
- A person added from a team appears as invited, and their blocks are not sent, until they accept.
- A person with nothing filled in is never counted as free.
- Painting works on a phone.
- The best times listed match the map for meetings of 30 minutes to 2 hours.

## Decisions and who made them

The owner decided: a Slice OS member app; busy times entered per person and laid over each other as a heat map; schedules shared with people; Slice OS only; a public repository under MIT; the name Overlap; no announcement.

The owner approved these as proposed: a usual week plus changes for single weeks; leaving out and naming anyone who has not filled in; schedules with their own people inside the app; busy or free with no reason; half-hour blocks from 8 AM to 10 PM with weekdays first; one time zone; one color with best times outlined; no AI tools in the first version.

Made while planning, not yet seen by the owner: a person added from a team is invited and must accept (rule 5); the limits in rule 7; rule 6; weeks kept as 336 blocks covering the whole day; every joined person, not only the maker, can copy the link.

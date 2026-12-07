# Overlap

Find the time a team can meet. Each person marks when they are busy; Overlap lays everyone's busy times over each other as a map of the week and lists the best meeting times.

Overlap is a member app for [Slice OS](https://github.com/sliceconsultingsu/slice-launcher), the launcher of Slice Consulting.

![The team map in the mockup: a week of half-hour blocks, darker where more people are busy, with the times everyone is free outlined](docs/images/mockup-desktop.png)

## Status

**Designed, not built.** As of December 7, 2026 this repository holds the approved design, a working mockup and the build plan. There is no app to run yet.

| What | Where |
| --- | --- |
| The design | [`docs/superpowers/specs/2026-12-07-overlap-design.md`](docs/superpowers/specs/2026-12-07-overlap-design.md) |
| The build plan | [`docs/superpowers/plans/2026-12-07-overlap.md`](docs/superpowers/plans/2026-12-07-overlap.md) |
| A mockup you can click | [`docs/mockup/index.html`](docs/mockup/index.html) |
| Pictures of the mockup | [`docs/images/mockup-desktop.png`](docs/images/mockup-desktop.png), [`docs/images/mockup-phone.png`](docs/images/mockup-phone.png) |

## Try the mockup

The mockup is one HTML file with made-up people. It needs no install; it loads its typeface from Google Fonts and falls back to your system's.

```sh
git clone https://github.com/ichen27/overlap.git
open overlap/docs/mockup/index.html    # macOS; on another system, open the file in a browser
```

Choose **My week** and drag across the grid to mark busy times, then go back to **Schedules** and open the example team to see the map change.

## Run what is built so far

The app is being built on the `feat/overlap-app` branch. Its server code and a local preview work; the screens are still placeholders. Node 22.13 or newer.

```sh
npm ci
npm test       # the rules for who is sent whose week, and the map's numbers
npm run dev    # http://127.0.0.1:4176/ as a made-up member; /__local chooses which
```

## What it will do

- One usual week per person, used by every schedule they join, with changes for single weeks.
- Schedules with their own people, joined by link or by accepting an invitation.
- A map of the week in one color, darker where more people are busy, with the times everyone is free outlined.
- A ranked list of the best times for a meeting of 30 minutes to 2 hours.

## What it will not do

- Let in anyone who is not a signed-in member of Slice.
- Read a calendar, send reminders or book the meeting.
- Show why someone is busy.
- Handle more than one time zone.

The design says why for each.

## Requirements, once it is built

Node 22 or newer for the checks and the local preview. Running the real app needs an active Slice membership, because Slice OS builds and serves it.

## Contributing and reporting problems

Open an issue saying what you did, what you expected and what happened. For changes, work on a branch and open a pull request; [AGENTS.md](AGENTS.md) has the conventions.

## License

[MIT](LICENSE).

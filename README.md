# Overlap

Find the time a team can meet. Each person marks when they are busy; Overlap lays everyone's busy times over each other as a map of the week, darker where more people are busy, and lists the best meeting times.

Overlap is a member app for [Slice OS](https://github.com/sliceconsultingsu/slice-launcher), the launcher of Slice Consulting. Slice OS builds it, serves it, signs people in and keeps its data.

![A schedule of four people: a week of half-hour blocks shaded by how many are busy, the stretches everyone is free outlined, and a list of best times](docs/images/schedule-desktop.png)

## Status and limits

**Published to Slice OS as a preview; not live.** As of December 7, 2026 version 1 is a preview at <https://overlap.sliceos.app> that only the app's owner sees. Nobody else can open it until the owner makes it live and shares it.

Checked at Slice OS, signed in as the owner: the screens load at the app's own address and under Slice OS's bar; the server code answers on Slice OS's database; an address with `?id=` keeps it at the app's own address.

Not checked yet:

- saving a week and making a schedule at Slice OS (nothing has been saved there);
- that a join link opened by someone who is signed out comes back to the link after sign-in;
- the rules for who sees whose week, with real second and third accounts. Locally they are covered by tests against the same server code and a SQLite database standing in for Slice OS's.

Under Slice OS's own bar the app runs in a frame that starts at Schedules, so reloading there returns to Schedules; a schedule's own address is at `overlap.sliceos.app`.

Limits that are by design: signed-in Slice members only; one time zone; no calendar import, reminders, email or booking; a schedule holds up to 60 people, and a person can make up to 50 schedules.

## What it does

- **My week.** Drag across a grid of half hours to mark when you are busy, with a mouse or a finger. One usual week is used by every schedule you join. A single week that differs is kept as changes to the usual one.
- **Schedules.** Make one, invite a Slice team or send its link. An invited person must accept before anyone sees their week.
- **The map.** One color, from white (nobody busy) to dark (everyone busy). A stretch where everyone is free for the whole meeting is outlined.
- **Best times** for a meeting of 30 minutes to 2 hours: up to five, longest first, and times that leave out exactly one person when fewer than three suit everyone.
- **Nobody is assumed free.** Someone who has not filled in a week is left out of the count and named.
- **Private to the schedule.** People who joined the same schedule see each other's busy or free, never why. Managers see nothing extra.

More pictures, all with made-up people: [`docs/images/`](docs/images/README.md).

## What is here

| Path | What it is |
| --- | --- |
| [`app/`](app/) | The app as Slice OS takes it: screens, parts, `server.ts`, `app.json`, the members' guide and the icon |
| [`app/guide.md`](app/guide.md) | How to use it, as members read it inside Slice OS |
| [`scripts/`](scripts/) | The local preview, the checks Slice OS applies to an app's files, and the publisher |
| [`tests/`](tests/) | Tests for the rules, the map's numbers and the screens' logic; [`tests/browser/`](tests/browser/) runs the app in Chromium |
| [`vendor/slice-server/`](vendor/slice-server/) | A copy of Slice OS's server kit, so the server code can run here ([notice](THIRD-PARTY-NOTICES.md)) |
| [`docs/superpowers/specs/2026-12-07-overlap-design.md`](docs/superpowers/specs/2026-12-07-overlap-design.md) | The design, with the rules for who sees what |
| [`docs/superpowers/plans/2026-12-07-overlap.md`](docs/superpowers/plans/2026-12-07-overlap.md) | The plan it was built from |
| [`docs/mockup/index.html`](docs/mockup/index.html) | The clickable mockup the design was approved from. Open the file in a browser |

## Run it on your computer

You need Node 22.13 or newer and, the first time a page loads, a connection to GitHub: the preview fetches Slice OS's look (three files and two fonts) from the public Slice OS repository into `.kit/`.

```sh
git clone https://github.com/ichen27/overlap.git
cd overlap
npm ci
npm run dev
```

Open <http://127.0.0.1:4176/>. You are Ana, a made-up member. To be someone else, open <http://127.0.0.1:4176/__local> and choose Ben, Cy or Dee; use a second browser or a private window to be two people at once.

A first run to try:

1. As Ana, open **My week** and drag across a few times. Then on **Schedules**, choose **New schedule**, tick **Example client** and make it.
2. In a private window, open `/__local`, become Ben, and **Join** the invitation on Schedules. Mark Ben's week under **My week**.
3. Back as Ana, open the schedule. The map shows both weeks; Cy and Dee are named as not joined.

What you save is kept in `.local/overlap.sqlite`. Delete the `.local` folder to start again. The preview listens on your own computer only.

The preview stands in for Slice OS: it builds `app/` the way Slice OS does, says who is signed in, and runs `app/server.ts` against SQLite where Slice OS uses Cloudflare D1. It is not a way to host the app.

## Checks

```sh
npm test               # the rules, the numbers and the screens' logic
npm run check          # the app fits Slice OS's limits and every file builds
npm run test:browser   # four tests in Chromium; the first run needs: npx playwright install chromium
bash ci/run.sh         # all of the above and the publish bundle, as CI runs them
```

`tests/server.test.mjs` has a test for every refusal in the rules: someone outside a schedule, someone invited who has not accepted, someone who is not the maker.

## Publishing

A member app is published through Slice OS's own tools, as the member who runs it. You need an active Slice membership.

```sh
node scripts/slice.mjs connect      # once: sign in to Slice in your browser and allow the connection
node scripts/slice.mjs create       # once: reserves the ID in slice.json; it is permanent
npm run bundle
node scripts/slice.mjs publish --preview   # only the people who run the app see a preview
node scripts/slice.mjs publish             # live for everyone the app is shared with
```

The connection is kept under `~/.config/overlap/`, readable only by you, and never inside this repository. Disconnect it at any time under **AI connections** on your Slice account page.

Sharing the app, showing it to every member, taking it offline and deleting it are done by a person on the app's page in Slice OS, not by this script.

To publish your own copy under another address, change `id` in `slice.json` first.

## Contributing and reporting problems

Open an issue saying what you did, what you expected and what happened. For changes, work on a branch and open a pull request; the checks must pass before it is merged. [AGENTS.md](AGENTS.md) has the conventions, including the rule that every address in `server.ts` checks who is asking and has a test for its refusals.

## License

[MIT](LICENSE). `vendor/slice-server/` is Slice OS's, also MIT; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

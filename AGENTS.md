# Working on Overlap

Repository: <https://github.com/ichen27/overlap> (public, MIT). A member app for Slice OS. Read `README.md` first, then the design in `docs/superpowers/specs/2026-12-07-overlap-design.md`.

## What this is, and its hard limits

- An app in Slice OS's app format: source in `app/`, built by Slice OS. The app never contains an `index.html`, a bar, a settings or sharing screen, or React itself; Slice OS supplies them. The contract is `docs/member-apps.md` and `platform/src/app-shape/` in `sliceconsultingsu/slice-launcher`.
- Screens and parts may import only `react`, `@slice/kit` and the app's own files, by their whole name with the ending. No other library can be installed or loaded.
- Server code is one file, `app/server.ts`. It imports `@slice/server` and nothing else, not even the app's own files.
- The app cannot call another site, send email or run on a timer.
- Other people's busy times are private to the schedules they joined. The rules are in the design under "Rules". Every address in `server.ts` checks who is asking before it reads or writes, and every refusal has a test. Do not add an address without one.
- A person who has not saved a usual week is never counted or shown as free.

## Layout

- `app/`: the app as Slice OS takes it.
  - `app.json` (name, the two sections of the bar), `guide.md` (members read it in Slice OS), `icon.svg`, `app.css` (classes prefixed `ov-`; layout and the map's colors only, the rest is the kit's look).
  - `server.ts`: every table and every rule about who is sent whose week. One file, by Slice OS's rule.
  - `screens/home.tsx` (`/`, Schedules and invitations), `mine.tsx` (`/mine`, My week), `schedule.tsx` (`/schedule?id=…`, the map), `join.tsx` (`/join?t=…`), `demo.tsx` (`/demo`, a made-up schedule with what it shows and what to try; it reads and sends nothing).
  - `parts/` with no page in them, each tested directly: `week.js` (a week of 336 blocks, Mondays, words for times), `best.js` (counts, shades, free stretches, best times), `paint.js` (what a drag does), `api.js` (asking the server, saves in order, names), `teams.js` (teams from Slice OS, who is ticked), `view.js` (from the server's answer to what the schedule screen draws and says), `words.js` (sentences and addresses shared by screens).
  - `parts/demo.js`: the demo's made-up team and their weeks, in the shape the server sends a schedule. Every ID starts `demo-`.
  - `parts/` that draw: `map.tsx` (a schedule drawn: cover line, map, best times, people; used by both `schedule.tsx` and `demo.tsx`, so the demo always matches the real thing), `grid.tsx` (the week grid, for painting and for the map), `form.tsx` (hours, tick box, team picker), `manage.tsx` (the maker's dialog, and leaving).
- `scripts/`: `app-files.mjs` (a copy of Slice OS's rules for an app's files, and its build), `check-app.mjs`, `bundle.mjs`, `slice.mjs` (the publisher), `local-slice.mjs` (runs `server.ts` here against SQLite), `dev-server.mjs` (the local preview).
- `vendor/slice-server/`: a copy of Slice OS's server kit, which `server.ts` imports as `@slice/server`. Never edited here; see `THIRD-PARTY-NOTICES.md` for where it is from and how to update it.
- `tests/`: `node --test`, one file per part or script. `tests/server.test.mjs` holds a test for every refusal.
- `tests/browser/`: Playwright, for what only a browser shows: painting with a mouse, painting with a finger, two people on one map, and the grid waiting for the font. They share one database and run in order. The finger test sends real touch input through the Chrome DevTools Protocol, so they are Chromium only.
- `docs/superpowers/specs/`: the approved design. `docs/superpowers/plans/`: the plan it was built from.
- `docs/mockup/`: the mockup the design was approved from. `docs/images/`: pictures, indexed in its README.

## Learned while building

- **Nothing above the grid may change height while someone paints.** A notice that vanished on the first save moved the grid under the pointer and the next drag missed. A notice shown when a screen opens keeps its place and changes its words.
- **The grid to paint on is not drawn until the font is in** (`fontsIn` in `parts/api.js`, at most two seconds). On Linux the stand-in font is wider, the notice above the grid took an extra line until the font arrived, and the grid then jumped up 32 pixels under the pointer. It passed on a Mac and failed on GitHub's computer.
- **What is read for one week is kept with that week.** One week's changes held on their own were drawn for a frame under the next week's name, and could have been saved to it. The same holds for a schedule's answer and the week it is for.
- **The outline goes around a free stretch, once.** Outlining each free block hid the shades, because in a real week most blocks are free.
- **Types are removed, not checked,** by Slice OS and by `npm run check`. An import that is only used as a type is dropped; one that is never used is dropped too, so a test of the import rules must use what it imports.
- **`useScreen()` gives the path only.** A screen reads `?id=` and `?t=` from `window.location.search` itself. Whether the query survives under Slice OS's own bar is not verified.
- **An invited person is told a schedule is gone,** like anyone outside it, until they accept. The server cannot say more without saying the schedule exists.

## Setup and checks

Node 22.13 or newer.

```sh
npm ci
bash ci/run.sh     # parse, tests, Slice OS's rules, bundle; the same as CI
npm run dev        # the app at http://127.0.0.1:4176/, saving to .local/overlap.sqlite
npm run test:browser   # four tests in Chromium against the preview, on port 4177
```

The preview (`scripts/dev-server.mjs`) acts as one of four made-up members, Ana, Ben, Cy and Dee. Open `/__local` to choose which one a browser is; use a second browser or a private window to be two at once. It fetches Slice OS's kit into `.kit/` the first time a page loads. Delete `.local/` to start with nothing saved. It listens on this computer only; from another computer, forward the port over SSH.

Write the test first for anything in `app/parts/`, `app/server.ts` or `scripts/`, and watch it fail. The server runs at Slice OS on Cloudflare D1: keep each request to a few database calls (use `db.batch`), bind at most 100 values in a statement, and read a schedule's people with joins, never a list of IDs. The local database refuses a statement with more than 100 values so a test catches it. `scripts/app-files.mjs` carries a copy of Slice OS's rules for an app's files; update it when Slice OS's change.

## Changes and publishing

- Work on a branch, small commits, open a pull request, merge only after the checks pass. Do not push changes straight to `main`.
- Publish only from `main`, after merging, as the owner and with the owner's connection to Slice OS. Publish a preview first and open it before publishing for real. Never commit the connection's pass or print it.
- Commits are the owner's alone, under the owner's GitHub identity (`ichen27`), with no co-author or tool credit lines.

## Shipping decisions

Recorded December 7, 2026, by the owner:

- **Where it runs:** Slice OS (`sliceos.app`) as a member app. Not deployed to Limelight Labs OS.
- **Repository:** public, MIT license.
- **Name:** a brand name, Overlap. Repository `ichen27/overlap`; app ID `overlap`, reserved at Slice OS on December 7, 2026 (permanent).
- **Announcement:** none.

## Published

- **December 7, 2026: version 1, a preview**, from commit `1b3966a` on `main`. Address <https://overlap.sliceos.app>; under Slice OS's bar at <https://sliceos.app/build/overlap>. Not live, not shared, Private.
- Checked at Slice OS as the owner, without saving anything: Schedules and My week draw; `/api/me` and `/api/schedules` answer from Slice OS's database (so the tables were made there); `/__slice/organization` answers; `/schedule?id=…` keeps its `?id=` at the app's own address and says a schedule that does not exist is gone; signed out, every address answers 401.
- Not checked: saving a week; making a schedule; a join link opened signed out; the rules with a second and third member; Copy link inside Slice OS's frame.
- **December 7, 2026: version 2, live and Public**, from commit `b29cbd1` on `main` (the same app files as version 1), on the owner's word. Every active Slice member can open it.
- Checked at Slice OS before going live: a throwaway schedule was made, read, renamed and deleted through the app's own addresses, each answering 200 and the deleted one 404 afterwards; the owner's own usual week, saved in the preview, was read back. After going live the app answered as the live version (`preview: false`).
- Still not checked at Slice OS: the rules with a second and third member; a join link opened signed out; Copy link inside Slice OS's frame.
- Slice OS's builder's guide and server kit were read that day and matched what the app was built against. Under Slice OS's bar the app is a frame that starts at `/`, so a reload there returns to Schedules.
- The connection used to publish is kept outside this repository, under `~/.config/overlap/`. Connecting from a computer the owner is not sitting at needs a return address the owner's browser can reach: `node scripts/slice.mjs connect --callback <address>`.

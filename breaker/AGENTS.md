# Rules for agents

Breaker is a game for a computer with a mouse and a keyboard, and for a phone that is tilted: a deterministic core
(`src/core`) that bots can ride without a screen, and the page around it (`src/app`, three.js with TSL). The README says
what is in it and what was measured, `docs/roadmap.md` what comes next.

## Why this exists

A game made for fun and for learning. It is meant to wow, and it does not yet (written down 2026-12-24).
`docs/roadmap.md` says what comes next and why the feel goes first.

## Commands

npm, and the Node in `.nvmrc`.

```sh
npm install
npm run dev                     # Vite's dev server; the README lists what the address takes
npm run check                   # types, lint and format check, tests: seconds
npm run verify                  # check, then the build: run it before every push
npm run fmt                     # formats in place; do not arrange anything by hand
npm run build && npm run ride   # opens the built page and rides for a moment, a minute; --shots <folder> keeps pictures
npm run ride -- --at <address>  # the same on a page that is already up, at its real address
npm run along -- <folder>       # a picture every 130 m of the course from a bot's eyes; --step, --from, --to, --back
npm run bot                     # one ride of each bot; add part of a name to follow one, crowd or tilt for the README's tables
```

You cannot see or feel the game. After a change to the picture, keep the pictures of `npm run ride` and open them. It
needs Chromium once (`npx playwright install chromium`) and draws in software: never quote a speed from it.

## How to work

- Work on a branch and open a pull request; never push to `main`. One concern per pull request, kept small.
- Pull requests are squash-merged and the title becomes the commit on `main`: write one a player can read. Start one a
  player never sees with `chore:`, `ci:`, `docs:`, `test:`, `refactor:` or `build:`.
- Say in it what changed, how you checked it and what you could not check. At most four pictures.
- Open it as a draft. A fresh reviewer (an agent that did not write it) reads the diff, and its findings are settled,
  before it merges. Leave merging to the owner unless they say otherwise.
- **A preview is built only when a pull request asks for one**, with the label `preview`:
  `gh api repos/eddieland/breaker/issues/<number>/labels -f 'labels[]=preview'`. Ask when the owner should look at or
  play something, not for a check that `npm run ride` can do here. The address is on the pull request about a minute
  later. The same label again gives the newest commit.
- CI has one required job, `ci-passed`, which needs all the others. Add each new job to its `needs`.
- Record in the repository what a future session needs (a decision, a trap, a measurement): nothing else is kept.

## Never

- **It is made for a computer, and not held back for a phone.** No touch controls, and no look or speed given up so that
  a phone could keep up. On a phone the wave rides itself until somebody taps "Tilt to play"; after that the phone's
  lean is the only thing that steers. What helps tilting goes into `src/core/lean.ts` and never into `stepRider`, which
  the mouse rides on too.
- **The rider and the picture read the same curves** (`SLICES` and `sliceAt` in `src/core/wave.ts`). Never give one of
  them a shape of its own: water that is not where it looks is felt at once.
- **No empty screen.** A scene that does not draw falls back to WebGL 2, or says in plain words that it cannot draw
  (`Watch` in `src/app/begin.ts`). A GPU refuses late and quietly, so look at the picture, not only for errors.
- **Every address you give to a person, you have opened yourself first**, at its real place: the deployed page, not a
  local copy of it. A page that builds can still be missing where it is served.
- **A fall says why, and the next try starts within half a second.** A gap that nobody could have seen coming is a
  mistake in the course, not in the player.
- **iPhones get WebGL 2** until WebGPU has been seen working on a real one (`openGfx` in `src/app/begin.ts`).
- **`noindex` stays** on every page (`index.html` and the header in `vercel.json`), until the owner says otherwise.
- **This repository is public.** Nothing in it, in its pull requests or in the game about the owner, their devices or
  their accounts, and no names of other games.

## Traps

- **`src/core` is deterministic**: no three, no page, no clock, no `Math.random`. Run `npm run bot -- crowd` before and
  after a change to the wave or the rider, and update the README's table.
- **Height does not make a wall look different.** From the board the angle to the lip depends on the curve and the turn
  only, so 48 m and 78 m look the same. A new stretch needs another curve, width, heading or light, and is judged in the
  pictures of `npm run along`, before and after, from the same distances.
- A curve hangs from its middle (`HANGS` in `src/core/wave.ts`), where one rides. Hung from its foot, every change of
  the turn threw the rider sideways.
- Where the wall bends, "along the wall" is not "along x": at a heading of -0.5 the lip comes toward the rider at more
  than 20 m/s. Whatever steers or chases in `src/core/rider.ts` has to use `headingAt`.
- Before a gap the wall bends toward the rider (`BENDS`), or it hides the gap. A test looks for the next peak from two
  seconds before each one.
- The bots correct themselves and know the course, so they hide what is unfair to a person who sees it for the first
  time.
- A best ride is kept as places along the course, four a second (`KEEP` and `KEEP_TILT` in `src/app/main.ts`). A change
  to the course or to how fast one rides makes the kept rides wrong: give the store a new name.
- A frame of the whole sea takes a second or two in software. `npm run ride` moves the game without drawing and draws
  only what it looks at.
- Chromium without a window puts a locked mouse back after every move, which cancels it out. Send `mousemove` events to
  turn the eyes, as `tools/ride.ts` does.
- Until the game has started, `globalThis.breaker` is the page's `<div id="breaker">`, since a browser names elements by
  their id. A script has to wait for `breaker.advance`.
- **Tilt.** An iPhone asks for the sensors only inside a tap: nothing may be awaited before `requestPermission`
  (`src/app/motion.ts`), and it needs https. Chromium has `requestPermission` as well, and says no without a window. No
  header blocks the sensors today; a `Permissions-Policy` would have to leave `accelerometer`, `gyroscope` and
  `screen-wake-lock` alone. Chrome sends no readings while a phone lies still, so silence is not a fault.
- Rides by tilt are bots' rides on invented readings (`tools/phone.ts`): nobody has felt one yet. After a change to it,
  run `npm run bot -- tilt` and update the README's second table.
- `?step=1` stops the game's clock but not the browser's: styles still move in real time.
- Look up a three symbol in `node_modules/three` before you use it: older releases differ.

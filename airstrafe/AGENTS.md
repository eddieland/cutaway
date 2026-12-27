# Rules for agents

Airstrafe is a surfing game in the browser: a deterministic core (`src/core`) that a bot can play without a screen, and
the picture, sound and menus around it (`src/app`, three.js).

## Why this exists

A game made for fun and for learning. The goal is to wow Eddie, and he says that this has not been met yet. It must
be good on a phone and may also need a computer. (His word, written down 2026-12-24.)

**The direction is pure surf, taught properly.** Shown three directions, he said: "I lean 1 for purity" (2026-12-25).
A session's reading of that, not his words: the ramp, the speed and the line are the game, and nothing goes in that
takes attention away from them. Hold every choice against it. The plan is in `README.md`, "Where it goes": a session's
proposal, not his decision, as is "Not built, in the order I would try it".

## Commands

npm, and the Node in `.nvmrc`.

```sh
npm install
npm run dev                        # http://localhost:5173; add ?course=long-water&bot=expert&at=17 to hold a picture
npm run check                      # type check, then tests: about 20 seconds
npm run verify                     # check, then the build: the gate, as CI runs it
node --test src/core/run.test.ts   # one test file; add --test-name-pattern "words" for one test
npm run measure -- --course first-light --preset easy --runs 20   # the bot's clean runs; README quotes 200 a row
npm run ladder -- --course first-light   # the same for the people on the ladder
npm run teach                      # what the help is worth to a hand that does only what it says: half a minute
npm run falls                      # how long a fall takes until the next ramp, before and after: half a minute
npm run listen                     # the sound of a run as numbers and as listen/ride.wav, which is not committed
npm run shots -- board             # one picture, taken again into shots/, which is committed
npm run phone -- small-iphone      # plays on emulated phones with that in their name; --shots <folder> keeps pictures
npm run home                       # the first screen on eight screens, now and grown, under a minute; CI runs it too
npm run finish                     # the end of a run on six screens and with every hand, about two minutes; CI runs it too
npm run frames -- watching         # what a frame costs the page, for before and after; watching, surfing or finish
npm run pause                      # every way to pause and to go on, about a minute; CI runs it too
```

You cannot see or feel the game. After a visual change run the shots and open them; after a change to touch, run the
phones. These and `pause` need Chromium once (`npx playwright install chromium`) and run on a software renderer: never
quote a speed from them.

## How to work

- Work on a branch and open a pull request; never push to `main`. One concern per pull request, kept small.
- **Title a pull request in words a player can read.** Pull requests are squash-merged, and the title (or a single
  commit's subject) becomes the commit on `main`: give both the same words. It goes into the message of the day in the
  menu as it is, without its number or a `feat(touch):` or `fix:` in front. Start one a player never sees with `chore:`,
  `ci:`, `docs:`, `test:`, `refactor:` or `build:`, which leaves it out.
- **The message of the day** (`src/app/notice.ts`) shows what the build read from git (`tools/changelog.ts`): merged pull
  requests only. `tools/changelog.json` says it better, by pull request number, where a title does not speak to a player,
  or leaves it out with `null`; an entry can be written before its pull request merges. The commits from before there
  were pull requests are named there by their short hash. No hash is ever shown. Vercel clones only the last commits, so
  the build fetches the rest, which works because this repository is public. A build with no git has no log and no way
  to one.
- Run `npm run verify` before every push. Say in the pull request what changed, how you checked it and what you could
  not check: how it feels, a real phone or controller, the sound, the speed on a real GPU.
- Open it as a draft. A fresh reviewer (an agent that did not write it) reads the diff, and its findings are settled,
  before it merges. Leave merging to Eddie unless he says otherwise.
- **Vercel builds a preview only when a pull request asks for one**, with the label `preview`:
  `gh api repos/eddieland/airstrafe/issues/<number>/labels -f 'labels[]=preview'`. Ask when Eddie should look at or play
  something, not for your own checks. The address is on the pull request about a minute later. The same label again
  gives the newest commit. Open the address yourself before you give it to anyone. Nothing happens while there is a
  merge conflict: solve it, take the label off, put it on again.
- Record in the repository what a future session needs (a decision, a trap, a measurement) in `README.md` or `docs/`:
  nothing else is kept.

## Never

- **While the board is open nothing may start a run.** Keys and presses stop at the dialog by themselves. Input that is
  read from a device, such as a controller, has to ask first: `document.querySelector('dialog[open]') === null`.
- **The core is deterministic**, to the last bit: a ghost is a list of inputs, played again. `src/core` has no
  rendering, no DOM, no clock of its own and no `Math.random`. A run's movement takes sines from `src/core/math.ts`
  (`sinSteps`, `cosSteps`): `Math.sin` can differ in the last bit between browsers. `src/input` has no DOM
  either. `src/ladder` keeps the core's rules.
- **The help does not play the game.** An assist, on a mouse or a thumb, may steady a player and never finish for one:
  the tests with an idle and a wiggling thumb stay.
- **A best run counts only for the exact course and settings it was made with** (`src/app/store.ts`).
- **The first screen gets no new row, and neither does the finish.** A course, a mode, a rival, a setting: each has a list to go on the end of.
  README, "The first screen, and how it grows", says which. `npm run home` fails when the screen moves.

## Traps

- The bot corrects itself, so it hides flaws in what the game tells a player. The test in `src/core/run.test.ts` that
  does just what the hints say guards that: keep it passing on Easy. Measure what teaches with `npm run teach`, and
  give that hand only what is on the screen, at a size and a place an eye would find.
- A change to movement, a preset, a course or an assist changes the README's tables and breaks Alien's stored runs
  (`src/ladder/plans`), which a test replays to the millisecond. Measure before and after with the same command
  (`npm run measure`, `npm run ladder`) and update the tables.
- To find new runs for Alien, delete the broken file in `src/ladder/plans` first, then
  `npm run alien -- --course <id> --preset <id> --minutes <n>`. The tool compares only times: it keeps a stored run that
  no longer replays until it finds a faster one.
- **An emulated iPhone is Chrome, and has what an iPhone lacks.** `document.pointerLockElement` is `undefined` there and
  not `null`, and a call to `exitPointerLock` threw: every pause froze the game, and every test passed. Ask whether a
  function exists before you call it, and add what else is missing to `tools/without.ts`.
- **A frame's cost is measured before and after, on one machine** (`npm run frames`), never quoted as a phone's speed.
- **A test can be too fast.** For 0.4 s after a screen changes, the game ignores a press where the last one was: it takes
  it for a double press. A test that presses there has to wait that out, or it fails only where drawing is quick. A
  controller plugged in with a button down has not pressed it: draw two frames before the first press. Close
  a failed test's page too: it goes on drawing and slows down every test after it.
- There is no linter or formatter. Match the file you are in: 4 spaces, single quotes, no semicolons; relative imports
  end in `.ts`.

## Where to look

- `README.md`: controls, the address's parameters, what is in the game, what was measured, what nobody has checked.
- `docs/RESEARCH.md`: where every movement number comes from, before you change one.
- `docs/SPARKS.md`: before you touch the lights to collect: what was measured, what was dropped, what to try next.
- `docs/SHORT.md`: the plan for short courses, daily ghosts and medals. Not built.

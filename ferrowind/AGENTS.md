# Rules for agents

FERROWIND is a single-player movement FPS in the browser: a headless, deterministic simulation (`src/sim/`) with
three.js on top (`src/game/`), built into one HTML file.

## Why this exists

A game made for fun and for learning. The goal is to wow Eddie, and he says that this has not been met yet. A game
may need a computer, as this one does. (His word, written down 2026-12-24.) `NOTES.md` has what he asked for in his
order of weight ("The job") and what comes next ("Phases").

## Commands

npm, and Node 26 (`.nvmrc`; 22.18 is the oldest that builds).

```sh
npm install
npm run dev                          # build, serve http://localhost:5173, reload on change
npm run check                        # type check, then tests: seconds, run it often
npm run verify                       # check, then the build: the gate, as CI runs it
node --test src/sim/player.test.ts   # one test file; add --test-name-pattern "words" for one test
npm run metrics -- --strict          # after a change to the simulation: fails when a FEEL number leaves its band
npm run capture                      # after a visual change: frames to .captures/; `-- --only NAME`, `-- --list`
npm run latency                      # after a change to input or the frame loop
```

You cannot see the canvas: open the PNGs from `npm run capture` and look at them. Capture and latency need Chromium once
(`npx playwright install chromium`) and run on software GL, so they show what is drawn, never how fast.

## How to work

- Work on a branch and open a pull request; never push to `main`. One concern per pull request, kept small.
- **Title a pull request in words a player can read.** Pull requests are squash-merged, and the title (or a single
  commit's subject) becomes the commit on `main`: give both the same words. It goes into the shift log on the title and
  pause screens as it is, without its number or a `feat:` or `fix:` in front. Start one a player never sees with
  `chore:`, `ci:`, `docs:`, `test:`, `refactor:` or `build:`, which leaves it out.
- **The shift log** (`src/game/hud/shiftlog.ts`) is written into the page by the build (`tools/changelog.ts`), from git:
  merged pull requests only. `tools/changelog.json` says it better, by pull request number, where a title does not speak
  to a player, or leaves it out with `null`; an entry can be written before its pull request merges. The commits from
  before there were pull requests are named there by their short hash. No hash is ever shown. Vercel clones only the last
  commits, so the build fetches the rest, which works because this repository is public. A build with no git has no log.
- Run `npm run verify` before every push. Say in the pull request what changed, how you checked it and what you could
  not check (nobody can hear the audio, feel a real mouse or judge the frame rate from here).
- Open it as a draft. A fresh reviewer (an agent that did not write it) reads the diff, and its findings are settled,
  before it merges. Leave merging to Eddie unless he says otherwise.
- **Vercel builds a preview only when a pull request asks for one**, with the label `preview`:
  `gh api repos/eddieland/ferrowind/issues/<number>/labels -f 'labels[]=preview'`. Ask when Eddie should look at or play
  something, not for your own checks. The address is on the pull request about a minute later. The same label again
  gives the newest commit. Open the address yourself before you give it to anyone. Nothing happens while there is a
  merge conflict: solve it, take the label off, put it on again.
- Record in the repository what a future session needs: a decision or a trap goes in `NOTES.md` ("Decisions",
  "Status"), kept short and current. Nothing else is kept.

## Never

- **No engine source.** The repository is MIT. Take ideas and published numbers from `docs/research/`, never code, names
  or structure from a game engine's source, and never paste any here. The collision code from before pull request 4
  followed GPL code: do not copy it back from the git history (`NOTES.md`, D12).
- **One file, no network request.** Whatever the page needs is in `dist/ferrowind.html`.
- **During play the HUD is lines and type.** Panels belong to the menus.
- **The simulation is headless and deterministic.** `src/sim/` and `src/bots/` use no three, no DOM, no `Math.random`
  and no clock. Randomness comes from the world's seed.
- Names, world and art are original.

## Conventions no tool checks

There is no linter and no formatter configuration, so do not run `npx oxfmt`: its defaults rewrite most of the tree.

- 4 spaces, no semicolons, single quotes, trailing commas, lines of at most 120 columns, American spelling.
- Relative imports end in `.ts`. Named exports only. Tests sit beside the code as `*.test.ts`.
- `src/sim/types.ts`, `src/sim/math.ts` and `src/game/api.ts` are the shared contract: add a field, never rename or
  remove one.
- Nothing allocates per tick in the simulation or per frame in the renderer: reuse scratch objects.
- Every `Object3D` gets a short, stable `.name`.
- Look up a three API in `node_modules/three` before you use it (r187, `WebGLRenderer` and GLSL, not WebGPU or TSL).

## Where to look

- `NOTES.md`: read it before you change code. The plan, what works and what does not, the module contracts, decisions.
- `docs/FEEL.md`: before you change a movement, weapon or feedback number; the metrics check against it.
- `docs/ART.md`, `docs/LEVEL.md`: the art bible and the level brief for Phase 2; `docs/research/` has their sources.
- `README.md`: controls, tool flags and URL parameters.

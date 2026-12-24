# AGENTS.md

Instructions for coding agents working in this repository.

Cutaway is a gallery of WebGPU exhibits for phone and desktop browsers, with phones as a primary audience. Each exhibit
teaches one real-time graphics or game technique by making it visible inside the scene. Agents write most of the code. A
human predicts, measures on real phones, and has to be able to understand what you wrote.

## Why this exists

For fun and for learning. The goal is to wow Eddie, and he says that this has not been met yet. He plays mostly on his
phone, but a game may need a computer. A prototype moves to a repository of its own once it shows promise. (His word,
written down 2026-12-24.) What comes next, and why in that order, is in `docs/ROADMAP.md`.

## Read before you start

| If the task is about...         | Read                                                            |
| ------------------------------- | --------------------------------------------------------------- |
| An exhibit                      | Its entry in `docs/EXHIBITS.md`, then its own `NOTES.md`        |
| A new exhibit, or a view of one | `.claude/skills/cutaway-exhibit/SKILL.md`: files, order of work |
| three.js, WebGPU or TSL code    | The matching skill in `.claude/skills/` (see its README)        |
| Packages, layers, the frame     | `docs/ARCHITECTURE.md`                                          |
| Config, commands, CI, phones    | `docs/TOOLING.md`                                               |
| A lint error you do not expect  | "What the linter taught us" in `docs/TOOLING.md`                |
| Why something is the way it is  | `docs/DECISIONS.md`                                             |
| What to build next              | `docs/ROADMAP.md`                                               |

## Commands

Needs Node 22.18 or newer, and `uv` for part of the lint.

```sh
npm ci                                              # install
npm run check                                       # format check, lint + type check, unit tests. Run it often
npm run verify                                      # check + production build: the gate, and what CI runs
npm run fmt                                         # remove unused imports, then format in place
npm run lint:fix                                    # apply safe lint fixes; read the diff
node --test packages/core/src/frustum.test.ts       # one test file
npx oxlint --type-aware --type-check -f agent       # terse diagnostics
npm run dev                                         # bake the art kit, then the dev server
npm run capture -- --only frustum                   # screenshots and checks of the exhibits whose id has "frustum"
npm run capture -- --since origin/main              # of those your changes can reach, as CI does; bare: all of them
npm run pass-check                                  # the device pass (/?pass) headless; run it after touching
                                                    # kit's mount or the pass
```

You cannot see the canvas. `npm run capture` is your eyes: it draws each shot in headless Chromium (get it with
`npx playwright install chromium`) and fails on a blank canvas, a console warning or error, or a counter out of range.
Run it after any change to a scene or to `gfx`, then open the PNGs in `.lab/captures/` with the Read tool and look at
them. It draws in software, and on WebGL 2 except for the `full` exhibits, so it proves what is drawn there: not the
WebGPU a phone uses, and never how fast.

## How to work

- Work on a branch and open a pull request; never push to `main`. One concern per pull request, kept small.
- Pull requests are squash-merged, so the title becomes the commit on `main`: write one a person can read.
- Before you open one, run `npm run verify`. Say in it what changed, how you checked it, what you could not check, and
  what still needs a phone.
- Open it as a draft. A fresh reviewer (an agent that did not write it) reads the diff, and its findings are settled,
  before it merges. Leave merging to Eddie unless he says otherwise.
- Record in the repository what a future session needs (a decision, a trap, a measurement): nothing else is kept.
- **Vercel builds a preview only when a pull request asks for one**, with the label `preview`:
  `gh api repos/eddieland/cutaway/issues/<number>/labels -f 'labels[]=preview'`. Ask when Eddie should look at or play
  something, not for your own checks. A prototype that he is meant to play gets it with each push he should try. The
  address is on the pull request about a minute later. The same label again gives the newest commit. Open the address
  yourself before you give it to anyone. Nothing happens while there is a merge conflict: solve it, take the label off,
  put it on again. Vercel deploys `main` to <https://cutaway.eddie.land>. Nothing deploys by hand.

## Hard rules

1. **No new dependencies without a strong reason.** Not runtime, not dev. If you believe one is needed, stop and ask
   first; if it is approved, the reason goes in the PR description and in `docs/DECISIONS.md`. See the dependency policy
   in `docs/TOOLING.md`.
2. **Respect the layers.** `core`, `sim` and `stream` are headless: no three, no DOM. `shell` is DOM only: no three.
   `gfx` is three only: no DOM beyond its canvas. Packages never import exhibits. The linter enforces this; do not route
   around it.
3. **Check three's API before you use it; do not rely on memory.** The WebGPU renderer and TSL change between releases,
   and what you remember is probably out of date. The installed package is the final word: search
   `node_modules/three/src` and `node_modules/three/examples/jsm`, and check signatures in `node_modules/@types/three`.
   Do not write a TSL function you have not found there. For how the API is meant to be used, read the official LLM
   docs, <https://threejs.org/docs/llms.txt> (index) and <https://threejs.org/docs/llms-full.txt> (everything). They
   describe the latest release, which may be newer than the one installed, so when the two disagree read the
   [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) for the releases in between.
4. **three is the canvas, not the lesson.** In an exhibit, never use three's built-in version of the thing being taught.
   Set `frustumCulled = false`; do not use `LOD` or `BatchedMesh` culling. We implement it so it can be shown.
5. **Stay deterministic.** No `Math.random()`, `Date.now()` or `performance.now()` in simulation or scheduling logic.
   Use the seeded generator and the clock from the context.
6. **Do not weaken a gate to get green.** No loosening `.oxlintrc.json` or `tsconfig.json`. No deleting or skipping a
   failing test. An inline lint suppression is `oxlint-disable-next-line` with the rule's name and a reason on the same
   line; a rule turned off in `.oxlintrc.json` carries a comment saying why.
7. **Assets.** Commit only CC0 assets. Never commit anything from `assets-src/` or `apps/lab/public/baked/`.
8. **The human's words are the human's.** Do not write or edit the Prediction or Explanation sections of any `NOTES.md`.
9. **Name what you add to the scene.** Every `Object3D` (mesh, group, line, light, camera) gets a short, stable `.name`
   when it is created, such as `town-ground` or `frozen-frustum-volume` (an exhibit's own start with its id, never its
   number), so that a scene dump or an inspection tool reads as a list of things and not of `(unnamed)`.
10. **YAGNI.** Build what the current exhibit needs and nothing for a later one. No options nobody sets, no abstraction
    with one user, no package before its first real code.
11. **The lesson is in the world.** An exhibit teaches its concept (culling, streaming, LOD) inside the scene: something
    you can see, a switch that breaks it, a number that moves. Text beside the canvas is not the lesson.

## Formatting

**Maximum line length is 120 characters, for every file type**: TypeScript, Markdown, JSON, YAML, CSS, shell.

- `.editorconfig` is the source of truth for whitespace. `.oxfmtrc.json` repeats the 120; keep the two in step.
  Introduce no other target.
- `npm run fmt` writes the rest. Do not arrange any of it by hand, and do not argue with it. It does not break a long
  string: split one that would pass 120, which the lint refuses. A Markdown table's row, a code block's line and a URL
  may be longer.
- A convention a tool can check or apply becomes a rule in `.oxlintrc.json` or `.oxfmtrc.json`, not a point for review.
  The lint is strict on purpose (`docs/TOOLING.md`, D18): fix the code, not the rule.

## Code conventions

The lint and `tsconfig.json` hold most of them. By hand:

- TypeScript that Node can run by deleting the types, so relative imports include the `.ts` extension.
- One `src/index.ts` per package is its public surface.
- Shader graphs go in `*.tsl.ts`. Tests sit beside the code as `*.test.ts`.
- Put units in names: `budgetMs`, `sizeBytes`, `radiusM`.
- Comments say why, not what.
- American spelling everywhere: prose, comments, captions, identifiers and file names (`color`, `center`, `meter`,
  `catalog`, `license`). Someone else's words keep their own spelling: a quotation, a title, a URL.
- `technique.ts` in an exhibit is written to be read by a learner: short, linear, and explained. Cleverness goes
  elsewhere.

## Performance rules

- Nothing allocates inside a per-frame loop. Preallocate typed arrays, reuse scratch objects, and avoid `map`, `filter`,
  spread and closures on hot paths.
- When you change something for speed, report the number before and after and how you measured it.
- Tests assert on counts (instances drawn, requests issued, chunks live). Never on milliseconds.
- Phones are a primary target and desktop is fully supported. The budgets are in `docs/ARCHITECTURE.md`: 16.7 ms a
  frame, 150 draw calls, pixel ratio capped at 2.
- You cannot measure a phone. Phone numbers come from the human running the device pass (`/?pass`, in
  `docs/TOOLING.md`), or from `.lab/device.ndjson`, where the dev server appends reports sent from devices.

## Definition of done

- `npm run verify` passes, and `npm run capture -- --since origin/main` where a scene or `gfx` changed.
- New logic in headless packages has tests.
- The exhibit checklist in `docs/EXHIBITS.md` is satisfied as far as you can check it; the rest is listed for the human.
- Docs are current: tick the roadmap item, add a decision if you chose between real alternatives, record device quirks
  in the exhibit's notes.
- Your report says what changed, what you verified and how, and what you could not verify. If something needs a phone or
  a GPU you do not have, say so plainly.

## Stop and ask when

- A dependency seems necessary.
- A layer rule blocks the obvious design.
- A spike's answer contradicts the plan.
- three cannot do what the exhibit needs without reaching for the raw device.
- The brief and the roadmap disagree.

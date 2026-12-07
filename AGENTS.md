# AGENTS.md

Instructions for coding agents working in this repository. If your agent reads a different file by default, make that
file a one-line pointer to this one.

## What this is

Cutaway is a gallery of WebGPU exhibits for phone and desktop browsers, with phones as a primary audience. Each exhibit
teaches one real-time graphics or game technique (rendering, streaming, simulation, procedural generation) by making it
visible inside the scene. Agents write most of the code. A human predicts, measures on real phones, and has to be able
to understand what you wrote.

## Layout

```text
apps/lab/      Vite app: boot, the exhibit registry, static files
exhibits/*/    one technique each: index, technique, scene, xray, lesson, NOTES.md
packages/      core, sim, stream (headless) · gfx (three) · shell (DOM) · kit (the API exhibits use)
tools/         bake (asset pipeline) · capture (Playwright screenshots and counter checks)
docs/          the plan: roadmap, exhibits, architecture, tooling, decisions
.claude/       skills and the command allowlist for Claude Code
```

npm workspaces, source-only packages, one runtime dependency: three, pinned exactly. Read the version from
`node_modules/three/package.json`; it is r187 as this is written.

## Read before you start

| If the task is about...        | Read                                                     |
| ------------------------------ | -------------------------------------------------------- |
| An exhibit                     | Its entry in `docs/EXHIBITS.md`, then its own `NOTES.md` |
| Packages, layers, the frame    | `docs/ARCHITECTURE.md`                                   |
| Config, commands, CI, phones   | `docs/TOOLING.md`                                        |
| Why something is the way it is | `docs/DECISIONS.md`                                      |
| What to build next             | `docs/ROADMAP.md`                                        |
| three.js, WebGPU or TSL code   | The matching skill in `.claude/skills/` (see its README) |
| Building a new exhibit         | `.claude/skills/cutaway-exhibit/SKILL.md`                |

## Commands

```sh
npm run check      # format check, lint + type check, unit tests. Run it often; it takes seconds
npm run verify     # check + production build. Must pass before you report done
npm run fmt        # remove unused imports, then format in place
npm run lint:fix   # apply safe lint fixes
npm run dev        # bake the art kit, then the dev server
npm run capture    # headless screenshots (desktop and phone), blank-canvas and counter checks
npm run pass-check # the device pass (/?pass) driven headless; run it after touching kit's mount or the pass
npx oxlint --type-aware --type-check -f agent   # terse diagnostics
```

## Seeing your work

You cannot see the canvas. `npm run capture` is your eyes: it opens every shot in headless Chromium at a desktop
viewport and each exhibit's first shot at a phone viewport, fails on a blank canvas, a console warning or error, or a
counter out of range, and prints draw calls and triangles from `renderer.info`. Run it after any change to a scene or to
`gfx`, then open the PNGs in `.lab/captures/` with the Read tool and look at them. `npm run capture -- --only frustum`
runs one exhibit, and `npm run capture -- --since origin/main` runs the exhibits your changes can reach, which is what
CI runs on a pull request. It runs on the WebGL 2 backend with a software renderer, so it proves what is drawn, never
how fast.

## Workflow

- Work on a branch and land through a pull request; never push to `main`. The PR description says what changed, what you
  verified and how, and what still needs a phone.
- CI runs `npm run verify` on every pull request.
- Vercel builds every pull request into a preview URL and deploys `main` to <https://cutaway.eddie.land>. The config is
  `vercel.json`; the build is `npm run build`. Nothing deploys by hand.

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

- `.editorconfig` is the source of truth for whitespace: 120 columns, UTF-8, LF, a final newline, four-space indent (two
  for JSON and YAML). `.oxfmtrc.json` repeats the 120; keep the two in step. Introduce no other target.
- `npm run fmt` writes the rest: single quotes, no semicolons, trailing commas, imports sorted in groups with unused
  ones removed, Markdown wrapped at 120. Do not arrange any of it by hand, and do not argue with it.
- The formatter does not break a long string, a Markdown table's row, a code block's line or a URL. Split a string that
  would pass 120, which the lint refuses; the other three are the exceptions.
- `npm run lint` is oxlint, then rumdl on Markdown, editorconfig-checker on everything else, and actionlint and zizmor
  on the workflow. The last three run through `uvx`. A workflow's action is pinned to a commit, with its version in a
  comment.
- A convention a tool can check or apply becomes a rule in `.oxlintrc.json` or `.oxfmtrc.json`, not a point for review.
  The lint is strict on purpose (`docs/TOOLING.md`, D18): fix the code, not the rule.

## Code conventions

- TypeScript that Node can run by deleting the types: no enums, no namespaces, no constructor parameter properties.
- Relative imports include the `.ts` extension. Type-only imports use `import type`.
- Named exports only. One `src/index.ts` per package is its public surface.
- No `as` casts to a narrower type. Write a type guard. No `!` outside a `technique.ts`.
- A promise you deliberately do not await is marked `void`.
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

## Order of work for an exhibit

1. Read or draft the brief (template in `docs/EXHIBITS.md`). Leave the Prediction for the human.
2. Run any spike the brief lists, and write down the answer.
3. Write the technique and its headless tests. Get them green before any scene code.
4. Build the scene.
5. Build the X-ray view: Lens output, observer view, HUD counters, the break-it switch.
6. Write the lesson steps.
7. Add the capture test.
8. Hand over for the device pass, with the list of checklist items only a phone can confirm.

## Definition of done

- `npm run verify` passes.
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

> ADR 0021 removed the plain page and `src/web`, which this change builds on.
> The owner decides whether to archive this change.

## Why

The harness is green: all twenty-three assertions pass on the committed
tuning, which is the condition AGENTS.md set before any web UI. Nothing in
the repo can yet show a human the game, and `docs/design.md` cannot be
written about a game nobody has sat with. The web client is also the first
piece of work where ADR 0005's answer does not apply: a screen is not a
distribution, and the agent building it cannot see it. This change is shaped
by that fact. It builds the client behind a pure, framework-free portal and a
text renderer the agent can read, and it lands every screen with three
goldens the agent can diff, so the human judges the look and the agent
judges the diff. `docs/research/web-client-ui.md` is the research this
proposal takes its structure from.

## What Changes

- **The sim gains three queries, and no field.** `applicability(state, action, content)`
  returns whether an action would apply and, when it would not, one reason
  from a closed enum; `isApplicable` becomes its boolean.
  `techniqueProspects(creature, content)` lists what the creature's breed
  may still learn, which drill teaches each, and the per-stat shortfall.
  `calendar(state, content)` lists every meet with the months until it next
  falls. Each is a pure function of `(state, content)`, exported from
  `src/sim/index.ts`, tested, and never a field of `State` (ADR 0011
  applied to the rest of the game). No action is added or changed.
- **The sim gains three more queries for the brief, and still no field.**
  `lifespanAccount(state)` returns the months a creature was born with,
  lived, lost, and has left. `advanceCost(state, content)` returns the months
  that the month's end removes, one field for each term of the decay.
  `generations(start, actions, content)` folds a log into the state in which
  each creature ended. The month view gains `born`, `lost`, and `cost`. The
  portal gains `lineageView(session)` and `renderLineage(session)`. Section
  13 of `docs/brief/web-client.md` names the three facts.
- **A portal layer, `src/portal`.** Pure and framework-free: the session
  (`State`, the `Action[]` that produced it, the `Content` it ran under;
  `dispatch` is `reduce` plus an append, `undo` is a replay of a shorter
  log), the save (the action log with a version, as ADR 0002 promised), the
  keyword canonicalisation, the enumeration of every move with its reason,
  the views a screen needs (the month, the moves, the calendar, the kit, the
  roster, the beats of a meet, the succession), and a text renderer that
  prints all of it. The portal imports the sim only through
  `src/sim/index.ts`, holds no game logic and no content literal, and is
  unit-tested with Vitest like the policies are. Layering becomes
  `web -> cli -> portal -> sim -> content` beside the existing chain, with a
  boundary rule in dependency-cruiser and an ADR.
- **Keyword canonicalisation, frozen.** The shrine hashes the code points it
  is given; the shrine change deferred any rule about what a player typed to
  the client. This change decides it, as an ADR: Unicode NFC and trimming of
  leading and trailing whitespace, no case folding, applied by clients to
  typed input and never to a flag or a saved log. The function lives in the
  portal, pure, pinned by a vector fixture.
- **Curated scenes.** Six committed action logs from the reference keyword
  and a fixed seed: the first month, a mid-life creature with a full kit, a
  meet month with a battle to pace, the month the purse runs out, a death,
  and a succession. A tool generates them; the text renderer's output for
  each is a committed golden, the way the battle log is.
- **An interactive play mode in the CLI.** `pnpm sim --play` reads commands
  from stdin, dispatches through the portal, and prints the text renderer
  after each. It is deterministic under a scripted stdin, so it is tested
  against a golden too, and it is the surface an LLM playtester would read
  later.
- **The React renderer.** Vite, React, and Tailwind v4, as AGENTS.md
  planned. One component per content kind, never per item; every move on
  screen comes from the portal's enumeration and the client writes no
  action literal; design tokens in one `@theme` file written from the
  brief; the lifespan chart, which draws one column of months for each life
  of the farm; a pacing table for battle beats that lives in the client as
  data, with reduced motion as the same storyboard at zero duration; an
  autosave of the action log; a URL that carries the seed and keyword of a
  farm; a gallery route with the parts that the brief lists.
- **Three goldens per scene, as gates.** Playwright aria snapshots (the
  accessibility tree must be complete: every fact the text renderer prints
  and every move it lists is in the tree), screenshot goldens in one pinned
  Chromium (a regression gate, judged by the human), and axe with zero
  violations. oxlint's `jsx-a11y` plugin joins lint. A test bans content ids,
  stat names, rank letters, and class names as literals in the client, and
  another renders the client against content with different counts. All of
  it runs in `pnpm check` and in CI, in the same order.
- **Rules.** ADR 0014 records that the client is a portal and not an owner:
  the sim is the store, the sim gains no field or action for a screen's
  sake, a derived game fact is the sim's and a derived arrangement is the
  portal's. ADR 0015 freezes the keyword canonicalisation. AGENTS.md gains
  the portal boundary, the client rules, and loses "no web UI until the
  harness is green", which is now met.

The brief is `docs/brief/web-client.md`. An agent drafted it, and the owner
chose its direction from three rendered directions. It holds every token,
the layout, and every word of the client. The Feel section of `docs/design.md` adopts it: a palette of four to six
named values, two typefaces with roles, a layout concept, the one memorable
element, and a sentence that adopts the brief. The agent wrote that section
at the owner's request, and the owner accepts both files in review. The
portal half needs none of it and landed first.

## Non-goals

A palette, a typeface, or a layout that no owner chose. An agent drafted the
brief, but the owner chose its direction, and the owner accepts it. Any
change to `docs/design.md` that the owner did not ask for. A state library, Storybook, Chromatic or
Percy, a headless primitive library (revisited when a dialog or menu is
needed; a succession is a section, not a modal), an LLM playtester (later,
reported not asserted, once the text renderer exists to read), multiplayer,
a server, accounts. A second shrine hash, or any canonicalisation beyond NFC
and trimming (case folding and whitespace collapsing are named and rejected
in ADR 0015). Save migration between state versions; a save is replayed
against the content it is loaded under, and the portal reports how many
actions no longer applied. Any new action, any new field of `State`, any
change to a tuning key or an assertion threshold, any content change; the
three snapshots must be byte-identical after this change. Animation of
anything but battle beats. A native or mobile build. Localisation.

## Capabilities

### New Capabilities

- `client-portal`: the session and the save, keyword canonicalisation, move
  enumeration with reasons, the views, the lineage view of a session, the
  text renderer, the curated scenes and their goldens, and the purity and
  boundary rules of the portal layer.
- `web-client`: the React renderer over the portal: rendering the session
  and dispatching moves, content-driven components, the shrine screen and
  the seed, autosave and restore, the pacing table and reduced motion,
  tokens as data from the brief, bundled assets, the lifespan chart and the
  Lives table, the complete accessibility tree, and the three goldens per
  scene with the gallery route.

### Modified Capabilities

- `raising-loop`: applicability is explained: a closed enum of reasons
  beside the boolean, each the clause `isApplicable` already checks. The
  delta also holds the account of a life (`lifespanAccount`) and the cost of
  the month's end (`advanceCost`). It holds `generations` too. No capability
  owns `replay`, and the raising loop is the nearest one.
- `techniques`: what a drill would still teach: the prospects query.
- `tournament-ladder`: the calendar ahead: months until each meet.
- `headless-cli`: the interactive play mode, its command grammar, and its
  determinism under a scripted stdin.
- `quality-gates`: the client gates (aria, screenshot, axe, a11y lint, the
  literal ban, the alternate-content render) join the local set and CI; the
  formatting gate covers the client's file types.

## Invariants touched (AGENTS.md)

1. **Replay determinism.** Preserved and relied on. The session is a replay:
   `dispatch` is `reduce`, `undo` is `replay` of a shorter log, and a save
   is the log. The client carries no RNG; a farm's seed is drawn once at
   creation, from the URL or the clock, and recorded in the save, so every
   later state is `replay(seed, keyword, actions)`. Canonicalisation is a
   pure function pinned by vectors. A scene is `(seed, keyword, actions)`
   and reproduces bit for bit, which is what makes its goldens stable.
2. **Lifespan is monotonically decreasing.** Untouched: no sim write changes.
   `lifespanAccount` and `advanceCost` read the lifespan and never write it.
   A property checks that the sum of `advanceCost` equals the lifespan that
   `advance_month` removes.
3. **Stats never exceed their cap.** Untouched.
4. **No unbounded currency growth.** Untouched.
5. **The reducer is total.** Preserved, and the refactor is checked: a
   fast-check property asserts `isApplicable(s, a, c) === applicability(s, a, c).ok`
   and that `reduce` returns its input by reference exactly when `ok` is
   false, over random states and actions, and the harness must leave every
   snapshot byte-identical. A move the portal marks `ok` is never the
   identity; one it marks otherwise always is.
6. **Death is absorbing.** Preserved: after death the portal enumerates
   successions and nothing else as applicable, because the sim says so.
7. **The ratchet is bounded.** Untouched.

ADR 0011 is extended rather than touched: the pacing table is client data,
`narrateTournament` is the only source of beats, and the client depends on
their order alone, which the reduced-motion golden proves.

## Impact

- `src/sim`: `actions.ts` (`applicability`, `InapplicableReason`;
  `isApplicable` delegates), `systems/techniques.ts` (`techniqueProspects`),
  `systems/tournament.ts` (`calendar`), `state.ts` (`lifespanAccount`),
  `systems/aging.ts` (`advanceCost`), `replay.ts` (`generations`), `index.ts`
  (the six exports and their types). No state, reducer, or tuning change.
- `src/portal` (new): `session.ts`, `save.ts`, `keyword.ts`, `moves.ts`,
  `views.ts`, `text.ts`, `scenes.ts` and `scenes.json`, `index.ts`, README.
- `src/cli`: `play.ts` (new), `index.ts` (`--play`, `--load`), README.
- `src/web`: `main.tsx`, `App.tsx`, `store.ts` (the `useReducer` over
  session and UI state), `seed.ts`, `pacing.ts`, `chart.ts`, `words.ts`,
  `theme.css`, `fonts/`,
  one component per content kind, `Gallery.tsx`, README. `index.html`,
  `vite.config.ts`, `tsconfig.web.json` (Vite client types, `src/web` and
  `src/portal`).
- `e2e/` (new): Playwright specs and committed goldens (`.aria.yml`,
  `.png`), `playwright.config.ts`.
- `tools/scenes.ts` (new): the scene generator. `test/`: portal tests, the
  applicability property, the prospects and calendar tests, the play-mode
  golden, the literal ban, the alternate-content render, the scene text
  goldens under `test/fixtures/scenes/`, the keyword vectors.
- `.dependency-cruiser.cjs` (the portal rules), `.oxlintrc.json`
  (the `react` and `jsx-a11y` plugins, the portal purity block, the one-file
  `Date` exception for `src/web/seed.ts`), `package.json` (scripts `dev`, `build`,
  `preview`, `e2e`; `check` gains `build` and `e2e`), `.github/workflows/ci.yml`
  (browser install, the same steps in the same order, screenshot diffs as an
  artifact), `.oxfmtrc.json` (it ignores `e2e/goldens`).
- `AGENTS.md` (boundary rules, YAGNI, toolchain), `docs/decisions/0014` and
  `0015` and the ADR index, `README.md` (roadmap item 9, running it),
  `src/sim/README.md`, `src/cli/README.md`, `src/web/README.md`.
- New dependencies: `react`, `react-dom`, `vite`, `@vitejs/plugin-react`,
  `tailwindcss`, `@tailwindcss/vite`, `@playwright/test`,
  `@axe-core/playwright`, `@types/react`, `@types/react-dom`. The `react`
  and `jsx-a11y` lint rules come with oxlint and add no dependency.
  `@playwright/test` is pinned to 1.63.0, whose Chromium is build 1243. The
  remote environment already carries that build.
- `docs/brief/web-client.md` (the brief, with its reference pictures), and
  one bullet in the "Specs: what goes where" section of `AGENTS.md`.

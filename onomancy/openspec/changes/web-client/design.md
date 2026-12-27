## Context

Everything below the client exists and is green. The sim is
`reduce(state, action, content)`, total and pure; `replay` folds it; the
public surface in `src/sim/index.ts` already exports `isApplicable`,
`coachBonus`, `contribution`, `offspringStats`, `learnTechniques`,
`narrateTournament`, `consultShrine`, and the rank and class tables. The
CLI dispatches actions and prints state month by month, and carries the
narrated logs in `--json` only. `src/web` is a stub that says it will be
Vite, React, and Tailwind, will import the sim only through the barrel, and
will contain no game logic. `tsconfig.web.json` adds the DOM and JSX to the
base config and includes `src/web` alone. dependency-cruiser enforces
`web -> cli -> harness -> policies -> sim -> content`, and oxlint
(`.oxlintrc.json`) gives `src/web` browser globals and nothing else. The Feel section of `docs/design.md` is written, and its other sections are
TBD. `docs/brief/web-client.md` is the brief that the Feel section adopts
(D17). `docs/research/web-client-ui.md` is the research this design follows;
see proposal.md for what it argues.

Numbers read off the committed snapshots that shape the scenes: the
reference creature under `balanced` lives about 62 months, fights about 52
bracket rounds, is rank C by month 2, and learns every technique its breed
can learn (three) inside its first ladder year. The economy fix in ADR 0013
means a policy-driven creature rarely goes broke, so the purse scene needs
a greedier generator than `balanced` (D11).

Constraints: no numeric literal in `src/sim` other than -1, 0, 1, 2; no
new `State` field and no new action (proposal, Non-goals); the three
snapshots byte-identical after the change; the agent cannot see a screen,
so every gate on the screen is a text diff or a pixel diff, never a
judgment; the owner chose the direction of the brief and accepts it in review (D17); one pinned Chromium is already in the remote environment
at `/opt/pw-browsers`.

## Goals / Non-Goals

**Goals:**

- The client is a portal into the sim and owns nothing the sim could own:
  no state library, no RNG, no game fact derived twice.
- Everything the screen shows is readable as text first, so the agent can
  build and verify the screen it cannot see, and a missing fact surfaces as
  a missing sim query rather than a client workaround.
- The React half is thin: views in, moves out, tokens from a file, pacing
  from a table.
- Every gate on the client is mechanical and diffs: an aria tree, a
  screenshot, an audit, a literal ban, a boundary rule.
- The portal half lands and is useful (the play mode, the scenes, the
  goldens) before any browser code exists.

**Non-Goals:**

- Choosing how the game looks. The tokens file is filled from the brief;
  where the brief is silent the task list stops.
- A general-purpose UI kit. Buttons, lists, meters, and sections are the
  whole vocabulary; `<meter>` and `<button>` are native.
- Performance work. The sim runs a month in microseconds and a replay of a
  whole life in milliseconds; nothing here needs memoisation beyond what a
  `useReducer` gives for free.
- Deciding whether the client is any good. That is the human's, from the
  scenes.

## Decisions

### D1. Actions and the state slices they touch

| Action | Payload | Writes |
| --- | --- | --- |
| every action | unchanged | unchanged |

No action is added, none changes shape, and `State` gains no field.
`STATE_VERSION` stays 6. This is the rule the research note states and ADR
0014 records: an action exists because the game has a move, never because
a screen has a button, and `selectedTab`, `seen`, and animation state live
in the client's UI object and nowhere near the sim. The one candidate,
`set_stance`, was rejected in the techniques change for the same reason
and stays rejected.

Alternatives considered: a `name` on the creature so the page can title it
(rejected: the keyword is its name, and the shrine spec says no keyword is
special); a `reviewing` month for time travel (rejected: the client replays
a prefix of the log in its own UI state and never writes it anywhere).

### D2. System ownership: six queries, six modules

| Module | Owns |
| --- | --- |
| `src/sim/actions.ts` | `applicability(state, action, content) -> { ok: true } \| { ok: false, reason }` with `InapplicableReason` the closed union in the raising-loop delta; `isApplicable` becomes `applicability(...).ok`. The reasons are the predicate's own clauses in the order it checks them, so this is a refactor of `canEnter`, `canSucceed`, and the switch, and the property `isApplicable === applicability.ok` plus a byte-identical harness are what prove no behaviour moved. |
| `src/sim/systems/techniques.ts` | `techniqueProspects(creature, content) -> readonly Prospect[]`, `Prospect = { technique, drill, shortfall: Stats }`, beside `learnTechniques`, which it must agree with (the techniques delta's property). Reads `Learner`, the same structural shape learning reads. |
| `src/sim/systems/tournament.ts` | `calendar(state, content) -> readonly CalendarEntry[]`, `CalendarEntry = { tournament, monthsUntil }`, beside `canEnter`'s month arithmetic, which it must agree with (the tournament-ladder delta's property). |
| `src/sim/state.ts` | `lifespanAccount(state) -> { born, lived, lost, left }`, beside `creatureAge`. `born` is the origin's `lifespanMonths`, `lived` is the age, `left` is the lifespan, and `lost` is the rest. The property is `born === lived + lost + left`. |
| `src/sim/replay.ts` | `generations(start, actions, content) -> readonly State[]`, beside `replayFrom`, which its last entry must equal. It folds the log once and keeps the state in which each creature ended. |
| `src/sim/systems/aging.ts` | `advanceCost(state, content) -> { natural, fatigue, stress, fullness }`, beside `monthlyDecay`. It judges the meters after the passive step. It charges the terms in that order against the lifespan that remains, because `applyAging` clamps at 0. The sum equals the lifespan that `advance_month` removes. |
| `src/sim/index.ts` | Exports the six and their types. Nothing else in the sim changes. |

The last three rows come from section 13 of `docs/brief/web-client.md`. The
lifespan chart and the cost block need them, and the views did not hold them.

Why sim and not portal: each of these is a *game fact*, a thing that is
true of a state under content, and the research note's line is that a
derived fact is game logic and belongs in the sim's surface while a
derived arrangement is presentation. A portal that computed "wrong month"
from `state.month` and the calendar would be the second copy of `canEnter`,
and the harness could never tell when the two drifted. Each query is a
pure function, tested, exported, and not a field (ADR 0011).

`monthsUntil` is game time, in the sim's own months. It is not timing in
ADR 0011's sense (how long a beat takes to draw) and the vocabulary test
does not cover `tournament.ts`, but the name is chosen so that it could.

Alternatives: a single `explain(state, content)` returning every fact a
screen could want (rejected: one function per fact keeps each one testable
against the mechanic it must agree with, and the barrel is the catalogue);
the reasons as strings the client formats (rejected: a closed enum is what
the portal, the play mode, and the tests can switch on exhaustively).

### D3. The portal is a layer, not a directory

`src/portal` sits between the clients and the sim, and the layering
becomes:

```
src/web  ->  src/cli  ->  src/portal  ->  src/sim  ->  src/content
                     \->  src/harness  ->  src/policies  ->  src/sim
```

The CLI imports the portal (for play mode) and the harness (for the
reference keyword); the harness and the policies never import the portal
and the portal never imports them. dependency-cruiser rules, added beside
the existing ones: `portal-imports-only-sim-barrel-and-content` (the
portal may import `src/portal`, `src/sim/index.ts`, `src/content/schema`,
and `zod`; never `src/sim/systems`, `reduce`, `state`, `rng`, or
`src/content/validate.ts`, because the portal receives content and never
loads it), `portal-no-node-builtins`, `portal-no-dom-or-react` (no `react`,
no `react-dom`; a portal file is `.ts`, never `.tsx`),
`nothing-below-cli-imports-portal`. `web-no-sim-internals` stays as it is;
the web client may import the sim barrel directly for types, but every
value it renders comes through the portal.

oxlint gives `src/portal` the sim's no-I/O block, as an override in
`.oxlintrc.json` (`Date`, `performance`, `crypto`, timers, `fetch`,
`process`, `console`, `async`), and not the numeric-literal rule: a renderer that pads a column to a width has a
number in it and it is not balance. The one boundary the research note
asks for and this does not add is "no game logic in the portal" as a lint
rule; that is the literal ban (D8) and review.

AGENTS.md's boundary section gains the portal and its rules in the same
commit as ADR 0014, before any portal code (task 0.2), per its own rule
that a boundary change is a separate commit with an ADR.

Why a layer and not a folder in `src/web`: the CLI's play mode and the
tests need the same session, moves, and text renderer the browser does,
and `cli-never-imports-web` is right. Why not in the sim: the portal holds
zod (for the save), a text formatter, and enumeration over content, none
of which is game logic and all of which would dilute what "pure sim" means.

### D4. The session is the log, and the save is the session minus content

```ts
interface Session { content; seed; keyword; actions: readonly Action[]; state: State }
startSession(seed, keyword, content): Session
dispatch(session, action): Session      // same session by reference on identity
undo(session): Session                  // same session by reference on empty log
toSave(session): Save                   // { version: SAVE_VERSION, seed, keyword, actions }
fromSave(save, content): { session: Session; skipped: number }
parseSave(value: unknown): Save | { error: string }
```

`dispatch` calls `reduce` once and appends only when the result is a new
reference, which is the sim's own definition of "applied" and the reason
the reducer returns its input by reference. `undo` is `replayFrom` of
the prefix, not a stack of states: a stack would be a second source of
truth, and a whole life replays in milliseconds. Time travel in the UI
(reviewing an earlier month) is the same replay of a prefix, held in UI
state and never dispatched.

`SAVE_VERSION` starts at 1 and lives in `src/portal/save.ts`. A save holds
the keyword the sim hashed and is never canonicalised on load (D5). It
holds no `stateVersion`, `tuningVersion`, or content hash: AGENTS.md says no
save-format speculation beyond a version field, and what a save under
other content *does* is already defined by the sim (an action content no
longer has is the identity), so `fromSave` reports how many actions were
skipped and the client shows the count. Save migration is a later change
with its own spec, as AGENTS.md anticipates.

`parseSave` is a zod schema whose inferred type is asserted mutually
assignable with `Action` at compile time (`Expect<Equal<...>>` in a type
test), so a seventh action added to the sim without a schema branch fails
`pnpm typecheck` rather than silently refusing saves. The portal may
import zod: it already imports the content schemas that are built on it.

Alternatives: a state library holding `State` (rejected: the sim is the
store, and every such library exists to hold state the reducer already
holds); persisting the `State` itself as the save (rejected: it is not
the log, cannot be undone, and ADR 0002 already named the log as the save
format); a `stateVersion` in the save (deferred to the migration change,
which will know what to do with it).

### D5. The canonical keyword: NFC and trim, frozen (ADR 0015)

`canonicalKeyword(raw) = raw.normalize('NFC').trim()`, in `src/portal/keyword.ts`,
pinned by `test/fixtures/keyword-vectors.json`, and frozen the way
`hash.ts` is: a different rule is `canonicalKeyword2` with
`KEYWORD_CANON_VERSION` 2 beside it.

Why these two and no others. NFC because the same glyph reaches the client
as different code points from different keyboards and platforms, with no
visible difference, and a keyword whose creature depends on which laptop
typed it is not shareable. Trim because a trailing space is invisible in a
text field and in a message to a friend. No case folding because case is
visible, `Fable` and `fable` are already two pinned creatures in the shrine
vectors, and folding is locale-dependent in ways NFC is not. No interior
whitespace collapsing because a double space is visible enough, and every
rule added is a rule frozen forever. The empty string after trimming is
still a keyword; the shrine accepts it and the client does not second-guess
the sim.

Where it applies: to text a player types, at the input boundary, by the
client calling the portal. Not to `--keyword` (the CLI's headless mode is
the sim's own door and the harness runs through it; a flag is exact), not
to a saved log (it holds what the sim hashed), not inside `startSession`
(the session takes what it is given, so the portal cannot canonicalise
twice or canonicalise a save). The play mode draws the same line: flags
exact, prompts canonical (headless-cli delta).

The stability risk: `String.prototype.normalize` follows the engine's
Unicode version, and NFC is stable for assigned characters under the
Unicode stability policy but a code point unassigned in one engine and
assigned in a later one could normalise differently. The ADR names this,
accepts it, and notes that the vectors would catch it. The alternative,
shipping a normalisation table, is a big-number library by another name and
AGENTS.md's YAGNI rule applies.

### D6. Moves are enumerated by the portal and judged by the sim

`moves(state, content)` walks content and the schema's tables in a fixed
order (drills × intensities, `rest`, foods, tournaments × classes,
`advance_month`) and asks `applicability` of each. `successions(state, content, keyword)`
does the same for the three legacies, expanding `coach` into one entry per
roster index when the roster is full, because `replace` is required then
and each slot is a different move. `Move = { action, applicability }`.

The enumeration is the one place a client-facing layer constructs actions,
and it is why the web client can be forbidden from writing an action
literal (D8): every button on screen is a `Move` the portal handed it. The
keyword for a succession is the client's input, canonicalised, passed in;
the portal does not hold it.

Why enumerate rather than expose a predicate: a screen wants the list, the
play mode's `moves` command wants the list, and the aria completeness test
wants the list to check the tree against. Why a fixed order: the text
golden and the aria golden are diffs, and an order that depended on
anything but content order would make them noisy.

### D7. Views, and the text renderer as the reference renderer

`src/portal/views.ts` exports one function per view named in the
client-portal spec, each `(state, content) -> View` or, for the meet,
`(state, action, content)`, each returning plain data with names joined from
content (a drill's name beside its id, a coach's contribution beside its
stats). Views hold no timing, position, colour, or layout; a view is what
the sim knows, arranged.

One view is a view of a session and not of a state. `lineageView(session)`
returns one entry for each life of the farm, oldest first. It reads
`generations` from the start of the session and `lifespanAccount` of each
entry. A state holds only the current creature, so the lives before it exist
only in the log. `renderLineage(session)` prints that view, one fact per
line. `renderText` does not print it, because `renderText` takes a state.
The month view gains `born`, `lost`, and `cost`.

`src/portal/text.ts` exports `renderText(state, content)` and
`renderMeet(state, action, content)`. Both are built by walking the views,
so completeness is structural: the renderer cannot print a fact a view
does not hold and cannot omit one without a test noticing, because the
completeness test collects every leaf of every view and searches the
output for it. Line-oriented, one fact per line, fixed column order, no
wrapping, so a diff of two renders is a diff of facts.

The text renderer is the reference renderer in three roles: the play mode
prints it, the scene goldens are it, and the aria completeness test for
the React renderer is the same leaf walk against the aria snapshot. That
last is what "the text renderer keeps the React one honest" means in a
test: a value the React page does not expose to the tree is a value the
agent could not have verified, and the gate says so.

Alternatives: a template per view (rejected: a template is a second
description of the view's shape); the CLI's existing month line as the
text renderer (rejected: it is a per-month log line, not a state, and it
prints no moves).

### D8. The literal ban and the action-literal ban

`test/client-literals.test.ts` reads every file under `src/portal` and
`src/web` with comments stripped and asserts no string literal equals any
id in the shipped content (breeds, drills, foods, tournaments, opponents,
techniques), any `STAT_IDS` entry, any `RANK_IDS` entry, any
`TECHNIQUE_CLASSES` entry, or any `INTENSITIES` entry. For `src/web` it
also asserts no object literal carries `type:` with any member of the
action union. The test is the same shape as the vocabulary ban in
`test/battle-log.test.ts`, and it is what "content drives the client" and
"the client never constructs an action" mean mechanically.

Word-level ids like `rest` will collide with prose: the ban is on string
literals in code, not on text content in JSX, and the test strips JSX text
nodes before matching. A message that must say "rest" says it in JSX text
or takes it from the move's action type at runtime.

Alongside it, `test/client-content.test.ts` renders the client to static
markup (`react-dom/server`, no DOM environment) against content built in
the test with different counts and asserts one control per item. Vitest
stays in the `node` environment; the browser suite is Playwright's.

### D9. The React client: one reducer, no library

`src/web/store.ts` is a `useReducer` over `{ session, ui }`. Session
actions are `dispatch(move)`, `undo`, `start(seed, keyword)`, `load(save)`;
UI actions are `cue(count)`, which records how many beats the ring has
revealed, `showAll`, which reveals every beat, and `type(text)`, which
records the text of an input (brief section 14). The session
half calls the portal and nothing else; the UI half never touches the
session. Persistence is an effect: after every session change,
`localStorage` receives `toSave(session)`. A session that a scene started is
never written. The restore rule is the rule of
the plain page, as brief section 14 states it. An address that names a farm
starts that farm, unless the stored save has the same seed and keyword. The
stored save then opens. An address that names no farm opens the stored save.
The store restores through `parseSave` and `fromSave` and shows the skipped
count when it is non-zero.

Components, one per content kind and one per view: `Shrine` (keyword
entry), `Farm` (the month view), `Moves`, `Chart` (the lifespan chart), `Lives`,
`Kit`, `Calendar`, `Roster`, `Meet`, `Succession`, `Gallery`. `Moves` renders
`moves(state, content)` as `<button>`s, `disabled` with the reason as the
accessible description. The stats table and the costs table use `<meter>`.
`Kit` uses tables of figures and no meter. `Chart` draws two SVGs from the
lineage view, one above the line and one below it, with its geometry
constants in `src/web/chart.ts` (brief section 6). `Lives` is
the table that carries every number of the chart as text (brief section 6).
`src/web/words.ts` holds every word of the brief as data. `Meet` shows a meet
in play while the month view's ledger holds a result. It derives that meet
from the log through the portal's `stateAt`, and UI state holds no session
(brief section 8). No primitive
library: nothing here is a dialog, a menu, or a tab set, and a succession is
a section of the farm, not a modal. The first component that needs
non-trivial keyboard semantics adds React Aria Components in its own commit
(Open Question 3).

`src/web/seed.ts` is the one file allowed `Date.now()`, by an override in
`.oxlintrc.json` scoped to it (task 7.2 adds the ban and the override), and it exports `drawSeed(): number`
(`Date.now() >>> 0`, or whatever the RNG's seed range wants). It runs only
when the URL carries no `seed`. The seed enters the session and the save,
so the only non-determinism in the client is one integer, recorded.

The URL carries `seed` and `keyword` after a farm starts (Vercel's "URL
reflects state", applied to the one state that is an input) and `scene` to
load a committed scene, which is how Playwright reaches each scene without
driving the UI to it. `?gallery` shows the gallery. Nothing else lives in the
URL; the log lives in storage.

Alternatives: Zustand, Jotai, Redux (rejected: the sim is the store);
React Router (rejected: four query parameters are a
`URLSearchParams` read); a Web Worker for the sim (rejected: a month
reduces in microseconds).

### D10. Pacing is a table in the client

`src/web/pacing.ts` holds `PACING: Record<Beat, { ms: number; easing: string }>`
and `pace(log, table) -> readonly Cue[]`, a pure function that assigns each
event a start offset by summing the durations of the events before it.
`REDUCED = mapValues(PACING, () => ({ ms: 0, easing }))`. The values of
`PACING` are the table in brief section 8. `Meet` renders the cue list and
reveals each beat at its offset. The reveal is opacity only: a beat that is
not yet revealed has opacity 0, and a revealed beat has opacity 1. No
element slides or scales, and no transform changes. Under
`prefers-reduced-motion` it uses `REDUCED`, every offset is 0, and the final
frame is rendered synchronously. The reduced-motion aria golden is therefore
the whole meet, and the spec's "same storyboard" scenario compares it against
the paced render after every cue has fired.

The table is client data in the sense ADR 0011 means: no number in it is
balance, none reaches the sim or `tuning.json`, and changing one changes
how long a beat takes to draw and nothing about what happened. The beat name
picks the duration, and the order is the storyboard. `pace` reads nothing
else off a log for timing. The magnitude of an `impact` is drawn as a bar and
is printed as a number. It scales no transform and changes no duration. The
full width of the bar is the `scale` of the tuning.

### D11. Scenes, and how the purse scene is made

`src/portal/scenes.json`, version 1, six entries, each
`{ id, title, seed, keyword, actions, entry? }`, generated by
`tools/scenes.ts` from the reference keyword under one fixed seed:

| id | Condition | Generator |
| --- | --- | --- |
| `first-month` | month 0, empty ledger, empty log | `startSession` |
| `full-kit` | `techniqueProspects` empty, alive | `balanced` until prospects are empty, then to the next month boundary |
| `meet-month` | an own-rank meet applicable this month; `entry` names it | `balanced` until the start of a month where `moves` marks an own-rank entry applicable |
| `purse-empty` | cheapest own-rank fee unaffordable, alive | a greedy driver: `hard` training every month, every affordable meet entered in stance `strike` including below rank, until the cheapest own-rank fee is unaffordable at a month boundary |
| `death` | lifespan 0, generation 0 | `balanced` to death |
| `succession` | generation 1, one month in | `death` plus `succeed(coach, keyword)` and one `balanced` month |

The tool lives in `tools/` where the generators for the other fixtures
live, imports the policies (tools are not cruised, and the scenes are
fixtures the way `battle-vectors.json` is), and writes the file. A test
replays each scene and asserts its condition, so a sim or content change
that breaks a scene's premise is a red test naming the scene, and the
answer is to regenerate and read the diff, as with the golden log. The
scenes live under `src/portal` rather than `test/fixtures` because the web
client loads them by `?scene=` and `src` must not import `test`.

If the greedy driver cannot reach an empty purse on the committed economy
within one life, that is a finding about ADR 0013's economy and the scene
is recorded as unreachable in the README rather than faked.

### D12. Play mode is a client of the portal

`src/cli/play.ts`: a line parser for the grammar in the headless-cli
delta, a loop over `readline` on stdin, and `process.stdout.write` of
`renderText` after each command. It resolves ids by prefix match against
content (so `train stone` works when unambiguous) and prints the sim's
reason on refusal. `--load` and `save`/`load` go through `parseSave` and
`fromSave` with `node:fs`. Keywords at the prompt are canonicalised; the
flag is not (D5). The parser holds no game logic: it builds an action from
words and hands it to `dispatch`, and it is the one place in the CLI that
builds an action, so the CLI is not under the action-literal ban.

`--play` on the existing entry point rather than a second script, so the
flags, the content load, and the exit codes are shared, and the headless
mode's contract does not change. Deterministic under a scripted stdin, so
`test/play.test.ts` spawns it with a fixed script and compares against a
file snapshot.

### D13. Tokens, fonts, and the brief

`src/web/theme.css` holds an `@theme` block with every token of brief
sections 2 to 4 as a CSS variable, and `@import 'tailwindcss'`. It declares
no radius token.
Components use Tailwind utilities that resolve to those variables and
nothing else: the "no colour outside the theme" test bans hex, `rgb(`,
`hsl(`, `oklch(`, and arbitrary-value utilities carrying any of them in
`src/web/**/*.tsx`, and oxlint bans the JSX `style` attribute in `src/web`
(task 7.2 adds the rule to `.oxlintrc.json`), so an inline colour has nowhere
to go. Fonts are woff2 files under
`src/web/fonts/`, declared in the theme file with `@font-face`, and
open-licensed (the brief names the five files and their byte sizes; the task
list checks the licence before bundling). Nothing is fetched at runtime, and a Playwright test
records every request on every scene and fails on any host but the page's
own, which also keeps the screenshot goldens free of the network.

The tokens come from `docs/brief/web-client.md`, sections 2 to 4. The brief
holds every token that the client needs, and section 4 lists the names that
Tailwind 4.3.5 accepts after `--*: initial`. A token that is missing from
the brief stops the task and goes to the owner. The agent does not add it. The Feel
section of `docs/design.md` adopts that file (D17). Task 7.1 checks that the Feel section names a
palette, two typefaces with roles, a layout concept, and the memorable element,
and that it adopts the brief. If it does not, the apply stops there and says
so. An agent that chose the tokens with no owner would choose the defaults
that the research note warns about. Everything up to task 6A is buildable
without the gate.

### D14. The three goldens and the pinned browser

`e2e/` holds `playwright.config.ts` and one spec per concern: `scenes.spec.ts`
(for each scene and the gallery: `toMatchAriaSnapshot` against
`e2e/goldens/<id>.aria.yml`, `toHaveScreenshot` against
`e2e/goldens/<id>.png`, and `@axe-core/playwright` with zero violations),
`completeness.spec.ts` (the leaf walk of D7 against the aria snapshot, by
the table in brief section 11, and one button per move), `keyboard.spec.ts`, `storage.spec.ts`,
`network.spec.ts`, `motion.spec.ts`. The values come from brief section 14:
viewport 1280 by 900, device scale factor 1, full-page screenshots,
`colorScheme: 'light'`, and `maxDiffPixelRatio` 0.002, set in the config and
nowhere else. The audit runs the tags `wcag2a`, `wcag2aa`, `wcag21a`,
`wcag21aa`, and `best-practice`. Also `reducedMotion: 'reduce'`,
`animations: 'disabled'`, and `caret: 'hide'`. The `webServer` is
`vite preview` over `pnpm build`, so the suite tests the bundle the user
would get.

`snapshotPathTemplate` drops the platform suffix, so there is one golden
set, taken in the Chromium build the pinned `@playwright/test` release
ships. The pin is `@playwright/test` 1.63.0, whose Chromium is build 1243.
The remote environment carries `chromium-1243`, so no download happens there
and CI installs the same build. The first CI run must reproduce the goldens
taken in the remote environment (task 10.1). A contributor on another platform regenerates nothing: the CI job
uploads the actual and diff images as an artifact, and the human reads
those. Regeneration is `pnpm e2e --update-snapshots`, run in that
browser, in a commit whose message says the goldens moved, never in the
default run. `e2e/**/*.spec.ts` is outside Vitest's include and Vitest's
`test/**/*.test.ts` is outside Playwright's, so neither runner collects the
other's files.

Why aria first and pixels second: the aria golden is text, deterministic,
and readable by the agent, and it is what an agent-driven browser reads;
the screenshot says only that the look changed, and the human decides
whether the change is good. Both are regression gates, neither is a taste
gate, and the audit is the mechanical half of accessibility.

### D15. Gates, scripts, and CI

`package.json` already holds `dev` (`vite`), `build` (`vite build`), and
`preview`, from the plain page. It gains `e2e` (`playwright test`); `check`
becomes
`typecheck && lint && boundaries && test && fmt:check && specs && build && e2e`
and CI runs the same steps in the same order, with
`pnpm exec playwright install --with-deps chromium` as setup before the
gates and an `actions/upload-artifact` of `test-results/` on failure. The
harness and the snapshot-clean check stay CI-only, as before. The formatter
is oxfmt. It formats every file it supports outside the `ignorePatterns` of
`.oxfmtrc.json`, so `src/**/*.tsx`, `e2e/**/*.ts`, and `src/web/**/*.css`
need no new entry. The `ignorePatterns` list gains `e2e/goldens`. `tsconfig.json` includes `e2e`; `tsconfig.web.json` includes
`src/web` and `src/portal` and adds `vite/client` types.

oxlint, in `.oxlintrc.json`: the `react` and `jsx-a11y` plugins join the
`plugins` list, and the categories that are already errors cover their
rules. The no-I/O block on `src/portal` exists. Task 7.2 adds the `Date` ban
on `src/web` with the override for `seed.ts`, and the ban of the JSX `style`
attribute in `src/web`. No ESLint or Prettier package is in the repository.

The run time budget: `pnpm build` plus the browser suite on seven pages
should stay under a minute; if it does not, the gallery and the scenes
share one browser context per spec file before anything is dropped.

### D16. The ADRs and AGENTS.md

ADR 0014, "The client is a portal, not an owner": the sim is the store;
the session is the log; the sim gains no field and no action for a
screen; a derived fact is the sim's and an arrangement is the portal's;
the portal layer and its boundary; the text renderer as the reference
renderer. ADR 0015, "The canonical keyword is NFC and trim, and it is
frozen": D5 with its stability note. Both land in one commit before any
code (task 0.2), with the AGENTS.md edits: the boundary rules gain the
portal and the two client bans, the layering line gains the portal branch,
the YAGNI entry "No web UI until the harness is green" is replaced by
"No second renderer until the first has played a life" (which is this
change's done condition), and the toolchain line drops "later".

### D17. The brief is a file beside `docs/design.md`

`docs/brief/web-client.md` holds the tokens, the layout, and the words of
the client. An agent drafted it. The owner chose its direction from rendered
alternatives. The owner then said that no human writes `docs/design.md`. The agent wrote
the Feel section from the brief, and that section adopts the brief. An agent
edits `docs/design.md` only when the owner asks, and the owner accepts the
text in review. Task 11.1 may move the brief's tokens after a human plays a
life, and the brief changes in the same commit.

Why a file and not the Feel section alone: the client needs more values than
a Feel section can hold, and a change to a file under `docs/brief/` is a
visible diff. AGENTS.md names `docs/brief/` in "Specs: what goes where".

## Risks / Trade-offs

- [The owner rejects the brief in review] → The portal half is complete and
  useful on its own: play mode, scenes, and goldens. The brief and the Feel
  section change together, and no React task starts before the review.
- [Screenshot goldens flake] → Deterministic scenes, one pinned browser,
  bundled fonts, animations disabled, no network, reduced motion, a fixed
  viewport. If a golden still moves without a code change, the diff image
  says where and the fix is in the client, never a wider tolerance.
- [The `applicability` refactor moves a snapshot] → It cannot if
  `isApplicable === applicability.ok` holds, and the property says so at
  a thousand runs; CI's snapshot-clean step is the backstop.
- [NFC differs between engines for some code point] → Named in ADR 0015;
  the vectors pin the cases that matter; the risk is confined to code
  points unassigned in the older engine.
- [The literal ban bites prose] → It bans literals in code, not JSX text;
  a message that must say a stat's name reads it from `STAT_IDS` or the
  content, which is what content-driven means anyway.
- [The purse scene is unreachable on the committed economy] → Recorded as
  a finding, not faked (D11).
- [React and Tailwind versions move under the pin] → Exact versions in
  `package.json`, as the repo already does for Vitest, and the goldens are
  what say whether an upgrade changed anything visible.
- [The gate gets slow] → D15's budget; the harness is the slow step and
  stays CI-only.

## Migration Plan

Nothing to migrate: there are no saves, no deployed client, and no state
change. The portal half lands first and the play mode and scene goldens
are usable at once; the React half lands after the brief. Rollback of
either half is a revert with no data to consider. `SAVE_VERSION` 1 is the
first save format there has been.

## Open Questions

Deferrable without changing the specs, the approach, or the task list.

1. **Where the gallery gets its synthetic states.** → From the scenes plus
   hand-built view fixtures in `src/web/Gallery.tsx` for states no scene
   reaches. Brief section 14 lists the parts. Alternative: a seventh
   scene per state, which is a fixture per component and too many.
2. **What the page calls a reason.** → A map from `InapplicableReason` to
   the page's words lives in `src/web/words.ts`, keyed by the enum so a new reason
   fails `pnpm typecheck` until it has words. Alternative: the portal
   carries the words, which would put English in the portal.
3. **When a primitive library comes in.** → With the first dialog or menu,
   in its own commit; none is expected in this change (D9).
4. **The seed's range.** → Whatever `initialState` accepts today; `seed.ts`
   masks to it. If the RNG's seed space is narrower than 32 bits, the mask
   is in that one file.
5. **An LLM playtester.** → After this change, reading the play mode's
   text, reported and never asserted (research note). Nothing here needs
   to know about it beyond keeping the text renderer complete.
6. **Whether the play mode's prefix matching belongs in the portal.** →
   The CLI, for now; if the web client grows a command palette it moves.

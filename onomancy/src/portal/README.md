# src/portal

The layer every client goes through. It is pure and framework-free. The same
code runs under the React renderer, the CLI's play mode, and the tests.

**The portal arranges. The sim derives.** A thing that is true of a state under
content is a game fact. It lives in `src/sim/index.ts`. Three examples are
whether an action would apply and why, what a drill would still teach, and when
a meet next falls. Arrangements live here instead. Joining a drill's name to
its id is one. Ordering a list for a screen, counting free roster seats, and
formatting a line are three more. A portal that computed "wrong month" from
`state.month` and the calendar would be the second copy of `canEnter`. Nothing
in the repo could then tell when the two drifted (ADR 0014).

`pnpm boundaries`, `pnpm lint`, and `test/client-literals.test.ts` enforce the
rules below. `AGENTS.md` restates them.

- The portal imports `src/sim/index.ts`, `src/content/schema`, and zod. It
  never imports `src/sim/systems`, `reduce`, `state`, `rng`, or
  `src/content/validate.ts`. The portal receives content. It does not load it.
- No DOM, no React, no Node built-in, no harness, no policy, and no CLI.
  Nothing below the CLI imports the portal. A portal file is `.ts`, never
  `.tsx`.
- No I/O, no `Date`, no `Math.random`, no timers, no `console`, and no
  `async`.
- No string literal equal to a content id, a stat id, a rank id, a technique
  class, or an intensity. Those values arrive from content and from the
  schema.
- Numeric literals are allowed, unlike in the sim. A renderer that pads a
  column to a width has a number in it, and that number is not balance.

| File | Responsibility |
| --- | --- |
| `session.ts` | `Session`, `startSession`, `dispatch`, `undo`, `stateAt`. The state is always the replay of the log. |
| `save.ts` | `SAVE_VERSION`, `toSave`, `fromSave`, `parseSave`. A save is the log and a version, and nothing else. |
| `link.ts` | `LINK_VERSION`, `toLink`, `fromLink`. A farm as a short text for the end of a link (ADR 0020). |
| `keyword.ts` | `canonicalKeyword`: NFC and trim, frozen (ADR 0015). |
| `moves.ts` | `moves`, `successions`. Enumerates every candidate action in content order, and asks the sim about each. |
| `views.ts` | One function per view: the month, the character, the pastimes, the kit, the calendar, the roster, the meet, the succession, the lineage. |
| `text.ts` | `renderText`, `renderMeet`, `renderLineage`, and the leaf walk they and every completeness test share. |

## The session is the log

A session is `{ content, seed, keyword, actions, state }`. At all times,
`state === replay(seed, keyword, actions, content)`. `dispatch` is `reduce`
plus an append. It appends only when the reducer returned a new reference. A
log therefore never carries an action that did nothing. A client can tell a
refused move from an applied one with `===`.

`undo` replays a shorter log rather than popping a stack of states. A stack
would be a second source of truth about a state the log already determines. A
whole life replays in milliseconds anyway. `stateAt` is the same shorter
replay. It serves a client that reviews an earlier month without writing
anything down.

There is no store here. `State` is the store.

## The creature's character

Four things on the portal tell a client what the creature is like and what the
player can do about it.

- `characterView(state, content)` holds `temper` (four axes, each
  `{ id, value, limit }`), `spirits` (`value`, `cap`, `resting`, and
  `training`), `bond`, `loves`, `hates`, `praiseWorth`, `scoldingCost`, and
  `habits`. `training` and `praiseWorth` are in thousandths. `habits` lists
  every habit in content order as `{ habit, name, strength, cap, effects }`.
  An effect is `{ kind, stat, full, now }`.
- `monthView(state, content).ledger.moment` is `null`, or
  `{ habit, name, strength, answer }`. `answer` is `none` while the moment is
  open. The month view also has `spirits` and `bond` as meters.
- `pastimesView(state, content)` lists every pastime, with `opensAt`, `open`,
  and the signed change to each meter.
- `successionView` has `temper`, `habits`, and `inherited`. `inherited` is
  what the successor holds when it arrives as an offspring.

`loves` and `hates` are `null` until the creature has eaten that food. A client
reads them here. It does not read `state.creature.origin`, because that object
holds the answer from the first month.

`moves` lists `play` for every pastime and `respond` for every answer. A
pastime that is not open yet is refused with `not_open_yet`.

## The lineage

`lineageView(session)` is the one view of a session. Its `past` holds one
entry for each creature the farm has replaced, oldest first: `generation`,
`keyword`, `breed`, `breedName`, `months`, `rank`, `legacy`, and `habit`.
`habit` is its strongest habit at death, or `null`. A state holds nothing about
a past creature (ADR 0008), so the view folds the log through the sim's
`generations`.

## Saves

`parseSave` refuses every `SAVE_VERSION` but its own. A change to the breeds or to
the rules adds 1, because an older log then replays to a different life.

## Links

`toLink` writes a session as letters, digits, and one hyphen. `fromLink` reads it
back, or returns `null`. The text holds the log as positions in the list of
allowed moves, so it means nothing without the content it was written under. It
also holds a check of the final state. A text that was cut, or one from before a
tuning change, returns `null`.

## The keyword

A client applies `canonicalKeyword` to text a player *typed*, at the input
boundary. It is not applied in three other places:

- to a keyword given as a command-line flag. The headless CLI is the sim's own
  door, the harness runs through it, and a flag is exact.
- to a keyword read from a save. That is the string the sim hashed.
- inside `startSession`, so the portal cannot canonicalise twice.

The rule is frozen. A different rule is a new function with a new version
beside it. It is never an edit to this one.

## The text renderer is the reference renderer

`renderText` walks the views rather than templating them. Completeness is
therefore structural. It cannot print a fact a view does not hold, because it
has nothing else to read. It cannot omit one, because the walk visits every
leaf. `leaves(view)` is that walk, and it is exported. Every completeness test
uses it, so "what the renderer prints" and "what the test looks for" are one
function. They cannot drift apart.

The format is one fact per line, `  path  value`. Each path is carried from
its section's name down. The prefix is not decoration. `keyword` is a leaf of
the month view *and* of the succession view. A test that searched for a bare
`keyword` line would pass with one of them missing.

The renderer has three roles. The play mode prints it. The scene goldens are
it. The completeness check for any later renderer is the same leaf walk,
against that renderer's accessibility tree. A value a renderer does not expose
is a value the agent could not have verified. The gate says so (ADR 0005, ADR
0014).

A screen that needs a fact `renderText` cannot print has found a missing sim
query. It has not found a missing line.

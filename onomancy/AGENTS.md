# AGENTS.md

Constraints for anyone, human or agent, working in this repo. Short on
purpose. The README holds the prose. The ADRs in `docs/decisions/` hold the
reasoning.

Onomancy raises creatures in a deterministic simulation without a screen. A
Monte Carlo harness measures its balance. The ranch is the web client.

## Why this exists

The owner wants more of the cute side of Onomancy. The game welcomes people who
do not know this kind of game. Nobody plays it yet, so everything may change.
[`docs/roadmap.md`](docs/roadmap.md) says what comes next and why.
Its section "Decided" holds the owner's decisions. The rest of that page is a
proposal.

## Commands

Node 22 (`.nvmrc`) and the pnpm version in `package.json`.

```sh
pnpm install
pnpm check                                 # every gate except the harness
pnpm exec vitest run test/money.test.ts    # one test file; -t "words" for one test
pnpm fmt                                   # format, and remove unused imports
pnpm harness                               # rewrites snapshots/; about two minutes
pnpm sim --seed 42 --policy balanced --until-death    # one life as text
pnpm sim --play                            # the game as text, from stdin
pnpm dev                                   # the ranch, on the address that it prints
pnpm shot '/' --out ranch --size phone     # a picture of the ranch, in .shots/
pnpm herd --words moon,toast               # the creatures of some words, in .shots/
```

You cannot see the ranch. Take a picture after a visual change and open it.
`pnpm shot` needs a global Playwright, or its folder in `PLAYWRIGHT_PATH`.
Feel is the owner's work (ADR 0005).

## Invariants

These must hold for every state reachable by any action sequence. They are
(or will be) property tests and harness assertions, not guidelines.

1. **Replay determinism.** `replay(seed, keyword, actions)` is bit-identical
   across runs and machines. The shrine is an integer function of the keyword
   and the content. It never touches the RNG, so the stream belongs to the
   seed alone (ADR 0010).
2. **Lifespan is monotonically decreasing.** No action, item, or system
   increases a creature's remaining lifespan. The property holds per
   creature. It compares consecutive states whose `generation` is equal. A
   successor starts at its own origin's `lifespanMonths`. That value is its
   breed's lifespan plus the shrine's offset (ADR 0008, ADR 0010). A
   creature's age is `month - arrival`, never `month` (ADR 0009).
3. **Stats never exceed their cap.** Caps come from `tuning.json`.
4. **No unbounded currency growth.** `tuning.json` defines the curve that
   bounds money. Every reachable state satisfies
   `0 <= money <= money.initial + month * money.boundPerMonth`. Content
   validation rejects a prize above `money.boundPerMonth`. It counts every coin
   that habits can find in the same month. A property test
   checks the curve over random action sequences. The harness asserts the
   bound on every run.
5. **The reducer is total.** Every `(state, action)` yields a state. `reduce`
   never throws. An inapplicable action returns the input state by reference.
6. **Death is absorbing.** Once a creature's lifespan reaches 0, every action
   other than `succeed` is the identity, including `advance_month`. `succeed`
   replaces the dead creature and never revives it. No reachable state holds
   a creature whose lifespan rose from 0. The dead creature persists only as
   an immutable coach entry, or as the surplus its offspring inherited
   (ADR 0008).
7. **The ratchet is bounded.** The coach bonus on any stat never exceeds
   `coach.totalCap`. An offspring's surplus over its own base never exceeds
   its parent's surplus over the parent's own base. Content validation
   rejects `combine.inheritance >= scale` and `coach.totalCap > scale`.
   Property tests check both bounds over random states. The harness asserts
   that the generational curve decelerates.

## Boundary rules

`pnpm lint` and `pnpm boundaries` enforce these rules. If you need to break
one, the rule is wrong. Change the rule in a separate commit with an ADR.

- `src/sim` imports only from `src/sim`, `src/content`, and `pure-rand`.
- `src/sim` does no I/O. It uses no `Date`, `Date.now`, `performance.now`,
  `Math.random`, `crypto`, `console`, `process`, `fetch`, timer, or `async`.
  Time is an input to the reducer.
- `src/sim` uses integer or fixed-point math. `Math.pow`, `Math.exp`,
  `Math.log`, and the trigonometric functions are banned. They are not
  bit-identical across engines.
- `src/sim` holds no numeric literal other than -1, 0, 1, and 2. There is
  exactly one exception: `src/sim/hash.ts`, whose constants belong to the
  frozen shrine hash's algorithm and not to balance (ADR 0010). Every balance
  constant lives in `src/content/data/tuning.json` and arrives as an
  argument.
- No sim value encodes timing, frames, or position. No field of `State` holds
  a battle log or an event. A log is a pure function of the state before an
  action and the action (ADR 0011). The sim narrates. The renderer paces.
- `src/ranch` is the web client (ADR 0016, ADR 0021). It holds no game logic.
  It dispatches actions and renders state. It imports the portal, content,
  `src/stage`, and the sim only through `src/sim/index.ts`. Nothing imports it.
- `src/portal` holds no game logic either. The portal arranges facts the sim
  derives and derives none of its own. A thing that is true of a state under
  content is a sim query. Only the arrangement belongs to the portal
  (ADR 0014). `src/portal` imports `src/sim/index.ts`, `src/content/schema`,
  and zod, and nothing else. It imports no DOM, no React, no Node built-in,
  no harness, no policy, and no CLI. It does no I/O. It holds no `Date`,
  `crypto`, timer, `fetch`, `console`, `process`, or `async`.
- `src/stage` draws and voices creatures and a place from plain data. It
  imports only itself and three. It knows no rule of the game (ADR 0016).
- No string literal in `src/portal` or `src/ranch` equals a content id, a stat
  id, a rank id, a technique class, or an intensity. Those values arrive from
  content and from the schema.
- `src/ranch` never constructs an action. Every move on screen is one the
  portal enumerated, so no object literal in the client carries a `type` from
  the action union.
- `src/content` imports nothing from the rest of `src/`.
- Layering is `cli -> harness -> policies -> sim -> content`, with
  `cli -> portal -> sim` and `ranch -> portal -> sim` beside it. The CLI's play
  mode and the ranch are clients of the portal. Nothing below the CLI imports
  the portal. A lower layer never imports a higher one.

## Workflow rules

- Work on a branch and open a pull request. Never push to `main`. One concern
  per pull request. Keep it small.
- Pull requests are squash-merged. The title, or the subject of a single
  commit, becomes the commit on `main`. Give both the same words. "The notice
  board" below has the rules for a title.
- Say in the pull request what changed, how you checked it, and what you could
  not check.
- Open it as a draft. A fresh reviewer is an agent that did not write it. The
  reviewer reads the diff, and its findings are settled, before the merge.
  Leave the merge to Eddie unless he says otherwise.
- **Vercel builds a preview only when a pull request asks for one**, with the
  label `preview`:
  `gh api repos/eddieland/onomancy/issues/<number>/labels -f 'labels[]=preview'`.
  Ask when Eddie should look at or play something, not for your own checks. The
  address is on the pull request about a minute later. The same label again
  gives the newest commit. Open the address yourself before you give it to
  anyone. A merge conflict stops the workflow. Resolve the conflict, remove the
  label, and add it again.
- Record in the repository what a future session needs: a decision, a trap, or
  a measurement. Nothing else is kept.
- **No tuning change lands without running the balance harness and committing
  the updated snapshot diff.** The snapshot is the review.
- Run `pnpm check` before pushing. CI runs the same gates in the same order. CI
  then runs the balance harness and checks that the harness left `snapshots/`
  unchanged. Those last two gates are CI-only, because `pnpm harness` writes to
  the working tree. Run it deliberately when tuning changes, per the rule
  above. A new gate goes in both sets or neither.
- The lint is strict. Fix the code, and do not loosen `.oxlintrc.json`. A rule
  that is off there carries a comment with the reason. A line that must break a
  rule carries `oxlint-disable-next-line`, the name of the rule, and the reason.
- Edit `docs/design.md` only when the owner asks. The owner accepts the text
  in review.
- Do not edit `src/sim/hash.ts`. The shrine hash is frozen (ADR 0010). A new
  hash is a new version beside it.
- Do not edit files in `snapshots/` by hand.
- Do not edit `canonicalKeyword`. It is frozen too (ADR 0015).
- An address, a storage key, and the format of a link are promises to players
  (ADR 0021). Do not break one. An older address and an older key still work.
  `test/stage-door.test.ts` holds the promises.
- A failing golden test is never a test to fix. `test/README.md` says when each
  fixture can move and how to regenerate it.
- Regenerate the generated files under `.claude/` with
  `pnpm exec openspec update`, never by hand.
- Use no Tecmo name, asset, breed, or term. All content is original.

## The notice board

The ranch shows players what changed. Its words are the titles of merged pull
requests (`tools/changelog.ts`). The page is for players, and most of them
never see this repository.

- **Title a pull request in words that a player can read.** The page shows the
  title as it is, without its number. Start a title that is not for a player
  with `chore:`, `ci:`, `docs:`, `refactor:`, `test:`, `build:`, or `web:`.
  Any prefix keeps it off the page, except `feat:`, `fix:`, `perf:`, and
  `ui:`, which the page removes. A title that starts with `Propose`,
  `Implement`, or `Archive` also stays off.
- `tools/changelog.json` replaces a title that does not speak to a player. Its
  key is the number of the pull request. `null` leaves the title out. An entry
  can exist before its pull request merges.
- The page shows a day and a line of text. Never put a link, a name of a real
  person, or a commit hash there. The code catches the common ones only, so
  read your title as a stranger does before you merge.
- A build on Vercel clones only ten commits. When the check says that the file
  is too far behind, run `pnpm changelog`. Read each line that it adds before
  you commit it.
- The check allows a pull request to be five merges behind. It allows `main` to
  be nine behind, so `main` fails before a line is lost. One green pull request
  therefore does not make `main` fail. Five that merge on old checks can.

## Specs: what goes where

- **OpenSpec** (`openspec/`, `/opsx:propose`) takes feature-shaped work with
  a clear done condition: battle resolver, combine system, save migration.
  OpenSpec reads this file. Keep it current.
- **`docs/design.md`** takes vision and feel. An agent edits it only when
  the owner asks.
- **`docs/brief/`** holds the client brief (tokens, layout, words). The Feel
  section of `docs/design.md` adopts it. An agent may draft it. The owner
  accepts it in review. A change to it is a visible diff.
- **Balance changes get no spec.** They get a `tuning.json` diff plus a
  harness snapshot diff.
- **ADRs** (`docs/decisions/`) take architectural decisions. Keep them short.

## Documentation style

This style applies to every piece of prose the project produces. That
includes documentation, docstrings, OpenSpec artifacts, commit messages, PR
titles and bodies, and review comments. It does not apply to code, to
identifiers, or to quoted tool output.

The rules below follow the principles of ASD-STE100 (Simplified Technical
English), applied informally. The rules are authoritative. Write for readers
whose first language is not English. Fix prose that breaks a rule when you
edit the file that holds it.

**Do:**

- Write one idea per sentence. Keep each sentence under 20 words.
- Use active voice and present tense.
- Use the same term for the same concept every time.
- Use concrete nouns. Name the file, the function, the table, or the service.

**Do not:**

- Use a dash (em dash, en dash, or hyphen) as punctuation between clauses.
  Use a period, a comma, or parentheses instead. A hyphen inside a compound
  word is fine.
- Use idioms. Write the literal meaning. A non-native speaker may not
  recognize the idiom.
- Use phrasal verbs. Write "start" instead of "spin up" and "remove" instead
  of "tear down". Write "deploy" instead of "roll out" and "use" instead of
  "fall back on".
- Use evaluative adjectives such as robust, elegant, seamless, comprehensive,
  powerful, significant, critical, or clean.
- Use the patterns "not just X, but Y" and "it's not X, it's Y".
- Write a three-item list for rhythm. Every item must carry content.
- Open with filler such as "This ticket aims to", "In order to", or "As part
  of our ongoing effort". State the point first.

Two kinds of file are records of a moment and keep the wording they were
accepted with. An ADR under `docs/decisions/` is never edited after
acceptance, so supersede it instead (`docs/decisions/README.md`). A dated
research note under `docs/research/` records what was known on its date. The
rule above, which says to fix prose when you edit the file, does not make
either file editable.

## Balance targets

`docs/balance.md` holds the table of targets. It is the source of truth for the
assertions of the harness. `src/harness/targets.ts` mirrors every asserted
threshold. Change the two together. Read that file before you change
`tuning.json`.

## What NOT to build (YAGNI)

- **No monorepo.** No pnpm workspaces, no project references, and no
  per-package tsconfigs. Directories plus dependency-cruiser are the
  boundary.
- **No big-number library** until f64 actually overflows in the harness.
- **No second renderer** until the first has played a life. The plan for a React
  client waits for the owner (ADR 0021).
- **No LLM at runtime.** It breaks determinism, replay, and the cost model.
  The shrine is a hash.
- **No multiplayer.**
- **No save-format speculation** beyond a `version` field on state and
  content.

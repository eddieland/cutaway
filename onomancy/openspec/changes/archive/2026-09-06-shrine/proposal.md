## Why

Every creature so far is the first breed in content order at its base stats:
`initialState(seed, defaultBreedId(content), content)`, a placeholder the
core-raising-loop change shipped so the harness had something to run. The
game's premise (README, ADR 0007) is that a creature comes from a keyword
entered at a shrine, and that the keyword decides, deterministically and
forever, what arrives. Nothing implements that.

Until it exists the most important question about it cannot be asked: do
different keywords produce different games, or is the shrine a costume on the
same creature? That question is answerable now and was not before. The
tournament ladder gives the harness a score (peak rank and the climb order),
so "this keyword's creature plays differently" is a measurable claim rather
than a stat-sum comparison. This change builds the smallest shrine that can
be measured and a harness mode that measures it.

## What Changes

- **A frozen hash.** `keywordDigest(keyword)` is a pure function of the
  keyword's Unicode code points, in 32-bit integer arithmetic, with a version
  constant mixed in. It lives in `src/sim/hash.ts`, which is never edited
  after it lands: a different hash is a new version alongside it. A pinned
  test fixes known keyword-to-creature mappings.
- **A reading.** `consultShrine(keyword, content) -> Origin` turns the digest
  into a breed (uniform over content order) plus bounded offsets to the
  breed's base stats, affinity, and lifespan. The bands are a `shrine` block
  in `tuning.json`; content validation guarantees every reading is a valid
  creature by construction. No lookup table, no keyword is special.
- **The creature carries its origin.** `Creature.breed` becomes
  `Creature.origin: { version, keyword, breed, base, affinity, lifespanMonths }`.
  Training reads the creature's own affinity; an offspring's surplus is
  measured over its parent's own base. `STATE_VERSION` becomes 5.
- **The shrine seats every creature.** `initialState(seed, keyword, content)`
  and `succeed(legacy, keyword, replace?)` replace the breed-id entry points;
  `replay` takes the first creature's keyword alongside the seed;
  `defaultBreedId` is removed from the public surface. The keyword decides
  who arrives and the seed decides how the dice fall; the shrine touches no
  RNG.
- **Harness keyword-sweep mode.** Samples keywords from the harness seed,
  runs each under the three cadence policies and four new drill-focus
  policies over paired seeds, and writes `snapshots/shrine/keyword-sweep.json`.
  Single and chained modes run on a fixed reference keyword instead of the
  default breed, so both existing snapshots regenerate once.
- **CLI** gains `--keyword` and prints the origin.
- **Rules.** ADR 0010 records that the hash constants are algorithm
  parameters, not balance, and AGENTS.md gains the matching exception to the
  numeric-literal rule for `src/sim/hash.ts`, a "do not edit" workflow rule
  for that file, rewordings of invariants 1, 2, and 7, and the sweep's rows
  in the balance targets table.
- `tuning.json` gains a `shrine` block; `tuning.version` becomes 4. All
  values are guesses.

## Design assertions

1. **The hash distributes uniformly across breeds.** A chi-square test at
   significance 0.01 on breed counts, over a large seeded sample of random
   keywords and over the enumerated set of one- and two-letter keywords.
2. **No dead draws.** Under `balanced`, every sampled keyword and every
   breed's floor corner (the weakest reading the bands allow) reaches rank C
   in at least half its runs.
3. **Different keywords play differently.** At least a quarter of sampled
   keyword pairs differ on the climb order at Cliff's delta 0.33 under
   `balanced` (rank ceilings differ); and at least a fifth of sampled
   keywords have a decided best drill that is not the population's modal
   best drill (optimal play differs). If every creature plays the same, the
   shrine is decorative, and the second row is the one that says so.

Assertion 3 is why this change follows the tournament ladder rather than
preceding it: "plays differently" is only testable once creatures can be
scored on rank.

**The hash must be stable forever.** Changing it invalidates every keyword
players have shared. The digest is versioned, the version is recorded in
every origin, and a pinned test fixes known keyword-to-creature mappings
against the committed content.

**If the harness says the shrine is decorative, that is the deliverable.**
The `shrine.*` bands get one tuning pass with every existing key and every
threshold frozen. If assertion 3 still fails, the failing snapshot is
committed with `passed: false`, the README says which row failed and what was
observed, and CI's harness step stays red until a human-directed change.
Assertion 1 is not tunable at all; a non-uniform hash is a bug in the frozen
file, found before it is frozen.

## Non-goals

Any UI. Techniques. Art, portraits, names, or flavour text derived from the
keyword. Anything that makes a specific keyword special: no reserved words,
no easter eggs, no curated results. Keyword canonicalisation in the sim
(trimming, case folding, Unicode normalisation): the sim hashes exactly the
code points it is given, and any canonicalisation is a client decision that
would itself have to be frozen. Deriving the RNG seed from the keyword.
Varying weight, names, or anything the shrine does not decide here.
Save migration from version 4 states (there are no saves). A taller ladder.
Running two shrine versions side by side. Any change to an existing tuning
key or an existing assertion threshold.

## Capabilities

### New Capabilities

- `shrine`: the frozen digest, the reading from digest to origin, the
  validity-by-construction rules, versioning, the pinned mappings, and the
  rule that every creature enters through it.

### Modified Capabilities

- `raising-loop`: the creature carries an origin instead of a breed id;
  `initialState` and `replay` take a keyword; `succeed` names a keyword;
  training reads the creature's own affinity; the content shape gains the
  `shrine` block and its validation rules; invariants 1 and 2 are restated
  over origins.
- `generational-ratchet`: `succeed(legacy, keyword, replace?)`; the
  successor is the shrine's reading of the keyword; an offspring's surplus is
  over its parent's own base and lands on its own base; invariant 7 is
  restated the same way.
- `balance-harness`: single and chained modes run on a reference keyword;
  dispositions keep the line's keyword; four drill-focus policies; a sweep
  mode with its own snapshot, sampling rules, four design assertions, and
  two reported rows.
- `headless-cli`: `--keyword`, an origin line, `origin` in the JSON document.

`battle-event-log`, `battle-resolution`, and `tournament-ladder` are
unchanged.

Note: `tooling-gates` is fully checked off but not archived. It touches no
spec this change modifies, so there is no ordering constraint between them.

## Invariants touched (AGENTS.md)

1. **Replay determinism.** Preserved, and restated: `replay(seed, keyword,
   actions)` is bit-identical. The digest and the reading are integer
   functions of the keyword and content; the shrine never reads or advances
   the RNG, so the RNG state is still derived from the seed alone. The replay
   property gains random keywords.
2. **Lifespan is monotonically decreasing.** Preserved, and restated: a
   successor starts at its own origin's `lifespanMonths` (the breed's plus
   the shrine's offset), not its breed's. `aging` stays the only writer.
3. **Stats never exceed their cap.** Preserved. Content validation rejects a
   base band that could reach above `stats.cap` or below 0, so every origin's
   base is inside the cap before any training happens.
4. **No unbounded currency growth.** Not touched. The shrine reads and
   writes no money.
5. **The reducer is total.** Preserved. Any string is a keyword, so the
   "unknown breed" identity case of `succeed` disappears; every other
   applicability rule is unchanged.
6. **Death is absorbing.** Preserved. `succeed` still replaces without
   reviving; the successor is a newborn of its origin.
7. **The ratchet is bounded.** Preserved, and restated: an offspring's
   surplus over its own base never exceeds its parent's surplus over the
   parent's own base. The inheritance fraction and the coach caps are
   untouched.

**Boundary rule touched.** "No numeric literals in `src/sim` other than -1,
0, 1, 2" gains one exception, `src/sim/hash.ts`, whose constants are the
frozen hash's parameters and not balance. ADR 0010 records why, and the
rule change lands in its own commit before any code, as ADR 0008 did.

## Impact

- `src/sim`: `hash.ts` (new, frozen), `systems/shrine.ts` (new),
  `state.ts` (`Origin`, `Creature.origin`, `newborn`, `initialState`),
  `actions.ts` (`succeed` payload), `reduce.ts`, `replay.ts`,
  `systems/training.ts` (own affinity), `systems/combine.ts` (own base),
  `index.ts`.
- `src/content`: `schema/tuning.ts` (`shrine` block), `validate.ts` (band
  cross-checks), `data/tuning.json` (version 4).
- `src/policies`: `focus.ts` (new), `cadence.ts` (drill override),
  `dispositions/*.ts` (keyword from state), `index.ts`, README.
- `src/harness`: `reference.ts` (new), `sweep.ts` (new), `run.ts`,
  `generations.ts`, `index.ts` (third mode and snapshot), `assertions.ts`,
  `targets.ts`, README.
- `src/cli/index.ts`: `--keyword`, origin line.
- `test/`: `shrine.test.ts`, `hash.test.ts`, `fixtures/shrine-vectors.json`,
  arbitraries gain keywords, every test that named a breed id now names a
  keyword.
- `snapshots/shrine/keyword-sweep.json`: new, committed.
  `snapshots/raising-loop.json` and `snapshots/generations/chained-runs.json`:
  regenerated on the reference keyword, versions 3 and 2.
- `AGENTS.md`, `docs/decisions/0010-the-shrine-hash-is-frozen.md` and the
  ADR index, `README.md`, `snapshots/README.md`, `src/sim/README.md`,
  `src/sim/systems/README.md`, `eslint.config.js` (one override block).
- No new dependencies.

## 0. Prerequisites and the rule change

- [x] 0.1 Verify `openspec/specs/` holds the raising-loop, generational-ratchet, balance-harness, and headless-cli text this change modifies (all three prior changes are archived) and that `pnpm specs` passes with this change's MODIFIED blocks resolving against them
- [x] 0.2 In its own commit, before any code: add `docs/decisions/0010-the-shrine-hash-is-frozen.md` (Context, Decision, Consequences; the ADR index row); in AGENTS.md add the `src/sim/hash.ts` exception to the numeric-literal boundary rule, add the workflow rule "Do not edit `src/sim/hash.ts`; the shrine hash is frozen (ADR 0010), a new hash is a new version beside it", and reword invariant 1 to `replay(seed, keyword, actions)`, invariant 2 to "its own origin's `lifespanMonths`", and invariant 7 to "over its own base ... over the parent's own base"; add an `eslint.config.js` block scoped to exactly `src/sim/hash.ts` that turns off `@typescript-eslint/no-magic-numbers` and nothing else; verify `pnpm lint` passes and the override matches one file

## 1. Content and schemas

- [x] 1.1 Extend `schema/tuning.ts` with the `shrine` block (`base.spread`, `affinity.spread`, `lifespan.spread`, all non-negative integers); verify the schema rejects a file missing `shrine`
- [x] 1.2 Add the block to `data/tuning.json` with the D16 values and bump `tuning.version` to 4; verify the file parses in the content unit test
- [x] 1.3 Extend `validate.ts` with the four band cross-checks from the shrine spec; verify a test shows the shipped data loads and that a base spread above Ashvane's poise, an affinity spread of 700, and a lifespan spread of 60 each throw

## 2. The frozen hash

- [x] 2.1 Implement `src/sim/hash.ts` per design D3 and D4 (`SHRINE_VERSION`, `keywordDigest`, `lane`, `laneToRange`, `LANE_MAX`) over code points via `for...of`, with a header comment stating the file is frozen and pointing at ADR 0010; verify `pnpm lint` passes and no other `src/sim` file gained a numeric literal
- [x] 2.2 Add `test/hash.test.ts`: same keyword same digest, `fable`/`Fable`/`fable ` distinct, empty string defined, an astral code point hashes as one code point (differs from the code-unit digest), `laneToRange` stays in `[lo, hi]`, is monotone in the lane, and is monotone in the spread per the two shrine-spec properties (fast-check, `numRuns: 1000`); verify all pass
- [x] 2.3 Before freezing, run the uniformity statistic as a unit test: chi-square at 0.01 over 20000 seeded keywords from the hash-sample alphabet and over the 702 short keywords, breed index by `laneToRange(lane_0, 0, 2)`; if either fails, change the constants now and record why in the file header, since this is the last moment that is allowed
- [x] 2.4 Compute and commit `test/fixtures/shrine-vectors.json` with at least the twelve entries the shrine spec lists, digests only for now; add the digest half of `test/shrine.test.ts`; verify it passes

## 3. Reading, state, actions, and the reducer

- [x] 3.1 Implement `systems/shrine.ts` (`consultShrine`, `readOrigin`, `laneCount`); fill the `origin` half of the vector fixture under the committed content and finish `test/shrine.test.ts`; verify the composition, within-bands, zero-bands-centre, and pinned-readings scenarios pass
- [x] 3.2 In `state.ts`: add `Origin`, replace `Creature.breed` with `Creature.origin`, make `newborn(origin, content, stats?)` read lifespan from the origin and weight from its breed, make `initialState(seed, keyword, content)` seat the shrine's reading, bump `STATE_VERSION` to 5, remove `defaultBreedId`; verify the "Initial state from a keyword", "The keyword decides who, the seed decides how", and JSON round-trip (non-ASCII keyword included) scenarios pass
- [x] 3.3 In `actions.ts`: `succeed` takes `keyword` in place of `breed` and applicability drops the breed lookup; verify the living-creature, full-roster, bad-index, `replace`-with-`offspring`, and "Any keyword is admissible" scenarios pass
- [x] 3.4 In `reduce.ts`, `succeed` seats `consultShrine(action.keyword, content)`; `combine.ts` measures surplus over `parent.origin.base` and lands on `child.base`; `training.ts` reads `creature.origin.affinity` and drops its `Breed` parameter; `replay.ts` takes `(seed, keyword, actions, content)`; verify the successor-is-a-newborn-of-the-named-breed, same-name-same-creature, a-new-name-is-a-new-creature, same-breed and cross-breed offspring, untrained-parent, coach-joins-a-free-slot, affinity-is-the-creature's-own, and zero-bands-reproduce-the-breed-formula scenarios pass, and that the shrine draws nothing
- [x] 3.5 Export `consultShrine`, `readOrigin`, `keywordDigest`, `laneCount`, `LANE_MAX`, `SHRINE_VERSION`, and `Origin` from `src/sim/index.ts`; update `src/sim/README.md` (a `hash.ts` row, the frozen rule) and `src/sim/systems/README.md`; verify `pnpm typecheck` and `pnpm boundaries` pass and the exhaustive switch compiles

## 4. Property tests

- [x] 4.1 Add a keyword arbitrary (Unicode strings including the empty string and astral code points) to `test/arbitraries.ts`; `succeed` actions and the dead-farm arbitrary draw keywords from it; verify it generates all six action types
- [x] 4.2 Re-run the replay property with random keywords, the lifespan property (successor at its origin's `lifespanMonths`), bounds, rank, money, and the coach-bonus and roster properties from the new arbitraries; verify all pass at their existing `numRuns`
- [x] 4.3 Re-scope the offspring bound in `test/ratchet.test.ts` to "surplus over own base never exceeds the parent's over its own base, strictly less when positive" over random parent stat blocks and keywords; add the version-is-recorded and reading-stays-within-its-bands properties; verify all pass at `numRuns: 500`

## 5. Policies

- [x] 5.1 Add an optional `drill` field to `Cadence` in `cadence.ts` and `src/policies/focus.ts` exporting `focus(drillIndex)`; verify a test drives each focus policy to death from three seeds and two keywords, every `train` names its drill, and no emitted action is a no-op while alive; verify `policyNames` contains no `focus:` name
- [x] 5.2 Make every disposition name `state.creature.origin.keyword`; verify a test shows each disposition's successor has an `origin` deeply equal to the predecessor's, and update `src/policies/README.md`

## 6. Harness

- [x] 6.1 Add `src/harness/reference.ts` with `REFERENCE_KEYWORD = 'reference'` and a comment saying it was fixed blind; make `run.ts` and `generations.ts` take a keyword and start from `initialState(seed, keyword, content)`; add `keyword` and `shrineVersion` to both snapshot headers and bump their versions to 3 and 2; verify the "Every single-mode run is the reference creature" and "Every generation is the reference creature" scenarios as tests
- [x] 6.2 Widen `climbKey` so `L` is the longest breed lifespan plus `shrine.lifespan.spread`; verify the climb-order-is-lexicographic test still passes and a test shows no excess up to `L` crosses a rank boundary
- [x] 6.3 Implement `src/harness/sweep.ts`: the three seeded keyword samples (D9), the per-keyword runs over the seven sweep policies on paired seeds, the six corners, and the statistics (chi-square in thousandths, floor share, pair share, noise floor, decided best with the tie rule, modal drill, contrarian share); verify unit tests on synthetic inputs for each, including that the short sample has exactly 702 entries and the hash sample contains an astral code point
- [x] 6.4 Add the D15 constants and the chi-square critical-value table to `targets.ts`, and the four sweep assertions to `assertions.ts` (uniformity on two samples, floor share over the sample, floor share over the corners, ceiling spread, contrarian share); verify unit tests feed synthetic distributions for every scenario in the four design-assertion requirements, the biased-hash and clustered-short-keywords cases included
- [x] 6.5 Extend `src/harness/index.ts`: `--mode sweep`, `--keywords`, `--keyword-runs`, `--hash-samples`, `--keyword` as a subset-run override that writes nothing, the `snapshots/shrine/keyword-sweep.json` writer with stable keys and keyword rows in sample order, and a combined exit code over three files; verify `pnpm harness` writes all three files, two consecutive runs are byte-identical, `--mode single` leaves the other two untouched, and `--keyword x --mode single` changes nothing under `snapshots/`
- [x] 6.6 Add the D15 rows to the AGENTS.md balance targets table (uniformity, floor rank, floor share, effect size, ceiling spread, contrarian share as asserted; noise floor and cadence preference as reported); verify `targets.ts` carries the same values

## 7. CLI

- [x] 7.1 Add `--keyword` (default `REFERENCE_KEYWORD`), the `origin:` line before the first month, the keyword on the succession line, and `origin` in the JSON document and in each `generations` entry; verify `pnpm sim --seed 42 --policy balanced --until-death` exits 0 with an origin line naming `reference`, two runs differing only in `--keyword` print different origin lines that each equal `consultShrine` of their keyword, `--keyword ""` runs, and two identical runs are byte-identical; update `src/cli/README.md`

## 8. First run and the finding

- [x] 8.1 Regression proof before the bands go live: with every `shrine.*.spread` temporarily 0, find a keyword in the sweep sample that reads to the first breed and run `pnpm harness --mode single --keyword <it>`; verify every printed summary equals the committed `snapshots/raising-loop.json` for that policy, then restore the D16 spreads. This is the proof that the shrine changed nothing about the raising game itself
- [x] 8.2 Run `pnpm harness`; read the two uniformity rows first; if either fails, the hash is wrong: fix `hash.ts`, recompute the digest vectors, and redo 2.3 and 2.4 before anything else is committed
- [x] 8.3 Read the existing single and chained assertions on the reference keyword's creature; if any fails, change no existing key, no threshold, and not the keyword; record the row and its observed value for 8.6
- [x] 8.4 Read the two no-dead-draws rows, then the ceiling-spread and contrarian-share rows; adjust only `shrine.*` spreads, in one pass, dead draws first; verify each prints `passed: true` or record the observed values for 8.6
- [x] 8.5 Measure `pnpm harness` wall time at the defaults; verify it stays within about fifteen seconds, otherwise lower `--keywords` in `snapshots/README.md` and the harness default before changing anything else
- [x] 8.6 Commit all three snapshots and the tuning diff together; if any assertion still fails, commit the snapshots with `passed: false` as-is, add a paragraph to README "Current status" naming each failing row and its observed value, and add a line to design.md Open Questions naming the lever the author would pull next; verify the paragraph quotes the committed snapshot

## 9. Docs

- [x] 9.1 Update `snapshots/README.md` (the third file and its blocks, per-keyword rows, the regeneration of the other two on the reference keyword, `--keywords` as the knob), `src/harness/README.md` (`sweep.ts`, `reference.ts`, the third mode), and README status, run examples (`--keyword`), and roadmap; verify no reference to "the default breed" or `defaultBreedId` remains anywhere but the archived changes
- [x] 9.2 pnpm check passes; if tuning.json changed, regenerate and commit snapshots/

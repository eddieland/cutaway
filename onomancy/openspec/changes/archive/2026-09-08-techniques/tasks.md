## 0. Prerequisites, the rule change, and the pin

- [x] 0.1 Archive `shrine` (or `opsx:sync` it) so `openspec/specs/` holds the raising-loop, generational-ratchet, balance-harness, headless-cli, and shrine text this change modifies; verify `pnpm specs` passes with this change's MODIFIED blocks resolving against them and no "archive would refuse" line remains
- [x] 0.2 In its own commit, before any code: add `docs/decisions/0011-the-sim-narrates-the-renderer-paces.md` (Context, Decision, Consequences; the ADR index row) stating that a battle log is a pure function of the state before an action and the action, never a field of the state, and that no sim value may encode timing, frames, or position; add the two asserted rows and the reported row from design D16 to the AGENTS.md balance targets table; verify the ADR index lists 0011 and `targets.ts` will carry the same values
- [x] 0.3 Before touching `systems/battle.ts`: write `test/fixtures/battle-vectors.json` with at least 40 entries of `(challenger stats, challenger fatigue, opponent stats, seed) -> (winner, draws)` computed by the current `resolveBattle`, covering guard walls, pace mismatches, fatigued challengers, and stalls, plus the generating script under `tools/`; verify a test replays every entry against the current resolver and passes before any other file changes

## 1. Content and schemas

- [x] 1.1 Add `src/content/schema/technique.ts` (`TECHNIQUE_CLASSES`, `TechniqueClass`, `techniqueClassSchema`, `techniqueSchema` with `id`, `name`, `class`, `innate`, `power`, `accuracy`, `tempo`, `counter`, `breeds`, optional `drill`, `requires`, and `techniquesFileSchema`), extend `opponentSchema` with `techniques` and `stance`, compose `techniques` into `Content` in `schema/index.ts`; verify `pnpm typecheck` passes and a unit test parses a valid technique and rejects one missing `requires`
- [x] 1.2 Populate `data/techniques.json` (version 2) with the eight techniques from design D17 and give every opponent in `data/tournaments.json` (version 3) its list and stance per D17; verify each file parses against its schema in the content unit test
- [x] 1.3 Extend `validate.ts` with the technique cross-checks from the techniques spec (duplicate ids, unknown breed or drill, `tempo` 0, ward `accuracy` or `power` rule, attack `counter` rule, innate iff no drill and zero thresholds, a class with no technique, a breed with no innate attack, opponent lists non-empty with an attack and known ids); verify tests show the shipped data loads and that a ward with `accuracy` 50, an opponent listing only `set-guard`, a breed removed from every innate technique, and a technique naming drill `nope` each throw

## 2. Techniques in the sim

- [x] 2.1 Implement `systems/techniques.ts`: `innateTechniques(breed, content)`, `learnTechniques(creature, drill, content)` returning the appended list, `selectTechnique(known, stance, warded)`; verify unit tests for the threshold-met, wrong-drill, threshold-after-gain, breed-gate, stance-first, ward-alternates, fallback-to-innate, and highest-power scenarios
- [x] 2.2 In `state.ts`: add `Creature.techniques`, `TournamentResult.stance`, `findTechnique`, seat the innate list in `newborn`, bump `STATE_VERSION` to 6; verify the "Newborn knows its innate techniques", "Successor starts over", and JSON round-trip (with learned techniques) scenarios pass
- [x] 2.3 In `actions.ts`: add `stance: TechniqueClass` to `EnterTournamentAction`; verify the "Any stance is admissible" scenario and that every existing applicability test still passes with a stance supplied
- [x] 2.4 In `reduce.ts`: append learned techniques in the `train` branch after the gain and the cost; verify the "Learning follows the gain" scenario shows every stat, meter, and the RNG state unchanged by the existence of a technique, and `pnpm lint` reports no new numeric literal in `src/sim`
- [x] 2.5 Export `narrateBattle`, `narrateTournament`, `selectTechnique`, `innateTechniques`, `TECHNIQUE_CLASSES`, and the `Technique`, `TechniqueClass`, `BattleSink` types from `src/sim/index.ts`; verify `pnpm typecheck` and `pnpm boundaries` pass and the exhaustive switch compiles

## 3. Battle resolver and narration

- [x] 3.1 Rewrite `systems/battle.ts` over `Combatant = { stats, fatigue, techniques, stance }`: per-technique damage, hit chance, and tempo cost per the battle-resolution delta, the ward state with block, counter, and knockout-before-counter, one draw per action wards included, and the loop parameterised by a `BattleSink`; verify unit tests for the power-scales, accuracy-moves, cheap-tempo, guard-glances, full-ward, counter-wounds, knockout-not-countered, miss-keeps-ward, ward-is-one-draw, knockout-by-counter, and unknown-technique-skipped scenarios
- [x] 3.2 Replay `test/fixtures/battle-vectors.json` with both sides knowing only `plain-blow`; verify every winner and draw count matches, bit for bit, and add the "Neutral multipliers are the identity" fast-check property
- [x] 3.3 Implement the emitter: `fatigue` beats before the first action, `wind_up` per action, `impact` and `reaction` per the grammar and magnitude rules of the battle-event-log delta, `BattleLog` with `winner`; `narrateBattle` as the collecting sink; verify unit tests for the ward-is-a-wind-up-alone, block-that-counters-is-two-reactions, clean-reaction-repeats-impact, and held-reaction-is-what-got-through scenarios
- [x] 3.4 Add `test/narrate.test.ts` fast-check properties: narration agrees with resolution on winner and RNG, the field set is closed and every magnitude is in `[0, scale]`, the grammar holds and `wind_up` count equals draws, and every named technique was in the acting side's list; verify all pass at `numRuns: 1000`
- [x] 3.5 Rewrite `test/battle-log.test.ts`: the types are exported, the only runtime producers are the two narrators, and the presentation-vocabulary ban covers `battle.ts`, `techniques.ts`, and `tournament.ts` with comments stripped; verify it passes and that inserting an identifier named `durationMs` into any of the three makes it fail

## 4. Tournaments

- [x] 4.1 In `systems/tournament.ts`: resolve the creature's technique ids and each opponent's list once per entry, pass stances through, record `stance` in the ledger result, and add `narrateTournament(state, action, content)` returning one log per battle fought or an empty list when inapplicable; verify unit tests for the loss-in-first-round (stance recorded), meters-only (techniques unchanged), stance-decides-the-fight, opponents-fight-in-their-own-style, narrating-a-meet-is-reading-the-ledger, and inapplicable-entry-narrates-nothing scenarios
- [x] 4.2 Verify the "Coaches stay out of the ring" and "Coaches teach nothing" scenarios as unit tests on two rosters, and that "Techniques never leave the ring" holds: `lifespan`, stats, `techniques`, fullness, and weight are untouched by any entry in any stance

## 5. The golden log and the property suite

- [x] 5.1 Write `test/fixtures/battle-log-golden.json` per design D18 (hand-fixed combatants covering a tired challenger, a raised and blocked ward, a counter, a glancing hit, and a miss; one event per line) with the generating script under `tools/`; verify the golden test passes and asserts that every beat and every outcome appears at least once
- [x] 5.2 Verify the golden test fails when `ram`'s `power` or `battle.hit.base` is changed without regenerating the fixture, then restore them; document the regeneration rule in `test/README.md`
- [x] 5.3 Extend the `Action` arbitrary so `enter_tournament` draws a stance from `TECHNIQUE_CLASSES`; add the append-only, no-duplicate technique-list property; verify it and the replay, lifespan, bounds, rank, money, ratchet, and version properties all pass from fresh and dead-farm states at their existing `numRuns`

## 6. Policies

- [x] 6.1 Add an optional `stance` to `Cadence` in `cadence.ts` (default `strike`) and pass it on every `enter_tournament`; add `src/policies/stance.ts` exporting `stance(class)` and `stanceName(class)`; verify a test drives each stance policy to death from three seeds and two keywords, every entry names its class, no emitted action is the identity, `stance:strike` and `balanced` return deeply equal actions on deeply equal states, and `policyNames` contains no `stance:` name
- [x] 6.2 Update `src/policies/README.md` (the reference stance, the stance policies beside the focus policies); verify the tables match `index.ts`

## 7. Harness

- [x] 7.1 Extend `src/harness/run.ts` (`RunResult.techniquesKnown` and the known ids at death) and `generations.ts` (`GenerationResult.techniquesKnown`); verify a test shows seed 42 under `balanced` matches the CLI summary including techniques known
- [x] 7.2 Add `TECHNIQUE_CLASS_LIVENESS` and `TECHNIQUE_ACCESS_EFFECT_SIZE` to `targets.ts` and `classLivenessAssertions` and `accessDifferentiationAssertions` to `assertions.ts`; verify unit tests feed synthetic inputs for every scenario in the two design-assertion requirements, the one-class-sweeps, noise-is-not-liveness, and list-that-changes-nothing cases included
- [x] 7.3 In `sweep.ts`: add the stance policies to `sweepPolicies` (ten in report order), `centreOrigin(breedIndex, breed, content)` using the midpoint lane, `accessCell(b, a, content)` assembling the swapped state from plain data, the per-cell stance race, and the per-breed maximum delta; verify unit tests for the centre-reading-is-the-breed, access-cell-swaps-only-the-list, and seeds-are-paired scenarios
- [x] 7.4 Extend `src/harness/index.ts`: single snapshot version 4 with `techniquesKnown` and `learned`, chained version 3 with `techniquesKnown`, sweep version 2 with `p50TechniquesKnown`, `bestStance`, `play.stance`, and the `access` block, plus the two new assertions; verify `pnpm harness` writes all three files, two consecutive runs are byte-identical, `--mode single` leaves the other two untouched, and the innate-techniques-are-always-known and access-cells-cover-every-pair scenarios hold on the committed output
- [x] 7.5 Verify `targets.ts` carries the values of the AGENTS.md rows added in 0.2, and update `src/harness/README.md` (ten sweep policies, the access experiment, the centre reading beside the corners)

## 8. CLI

- [x] 8.1 Extend `src/cli/index.ts`: innate techniques on the origin line, the stance on a `compete` regimen, a `learned` marker on the month line and `learned` in the JSON record, `techniques` in the summary, and `battles` from `narrateTournament` in each competing month's JSON record; verify `pnpm sim --seed 42 --policy balanced --until-death` exits 0, shows at least one learned technique and one `compete` line with a stance, its text contains no beat name, `--json` carries one log per battle fought, and two identical runs are byte-identical; update `src/cli/README.md`

## 9. First run and the finding

- [x] 9.1 Regression proof before the shipped techniques land: with `data/techniques.json` temporarily holding only `plain-blow` listing every breed and every opponent listing only `plain-blow`, run `pnpm harness`; verify every pre-existing block of `snapshots/raising-loop.json`, `snapshots/generations/chained-runs.json`, and `snapshots/shrine/keyword-sweep.json` equals the committed file number for number, then restore the D17 content
- [x] 9.2 Run `pnpm harness` on the real content; read the ten chained assertions first and record each observed value; verify none moved a threshold or an existing tuning key, and if the control drifts treat it as a harness bug per ADR 0009 before reading anything else
- [x] 9.3 Read the five single-mode and eight sweep assertions; if any row fails, adjust only technique fields, opponent lists, and opponent stances, in one pass, in design D19's order (dead draws, ratchet, rank A, liveness, access); verify each prints `passed: true` or record the observed values for 9.6
- [x] 9.4 Read the two new sweep assertions and the reported `learned` shares; verify every non-innate technique is learned by some share of `balanced` runs and that at least one is learned by fewer than all, otherwise note it as a threshold finding for 9.6
- [x] 9.5 Measure `pnpm harness` wall time at the defaults; verify it stays within about eighteen seconds, otherwise lower `--keywords` in `snapshots/README.md` and the harness default before changing anything else
- [x] 9.6 Commit all three snapshots, the content diff, and any tuning diff together; if any assertion still fails, commit the snapshots with `passed: false` as-is, add a paragraph to README "Current status" naming each failing row and its observed value, and add a line to design.md Open Questions naming the lever the author would pull next; verify the paragraph quotes the committed snapshot, and write a "What techniques did to the ratchet" paragraph in README reading the chained diff generation by generation

## 10. Docs and the gate

- [x] 10.1 Update `snapshots/README.md` (versions 4, 3, 2; the `learned`, `techniquesKnown`, `play.stance`, and `access` blocks; the note that stance races and access cells run on paired seeds), `src/sim/README.md` and `src/sim/systems/README.md` (`techniques.ts`, the emitter, derived logs, ADR 0011), `src/content/README.md` (`techniques.json` is real), and README status, run examples, and roadmap; verify no reference to "techniques are still empty", "type-only", or "no emitter" remains anywhere but the archived changes
- [x] 10.2 pnpm check passes; if tuning.json changed, regenerate and commit snapshots/

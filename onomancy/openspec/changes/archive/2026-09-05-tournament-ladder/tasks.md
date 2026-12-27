## 0. Prerequisite

- [x] 0.1 Archive `core-raising-loop` (or `opsx:sync` it) so `openspec/specs/` holds the raising-loop, balance-harness, and headless-cli specs this change modifies; verify `pnpm specs` passes with this change's RENAMED and MODIFIED blocks resolving against them

## 1. Content and schemas

- [x] 1.1 Add `src/content/schema/rank.ts` (`RANK_IDS`, `RankId`, `rankIndex`, `nextRank`) and `schema/tournament.ts` (opponent with a full stat block and positive pace; tournament with `id`, `name`, `rank`, `monthOfYear`, `entryFee`, `prize`, non-empty `opponents`); verify `pnpm typecheck` passes and a unit test parses a valid tournament and rejects an opponent missing a stat
- [x] 1.2 Extend `schema/tuning.ts` with `calendar`, `money`, and `battle` blocks per design D10, compose `tournaments` into `Content` in `schema/index.ts`; verify the tuning schema rejects a file missing `battle`
- [x] 1.3 Populate `data/tournaments.json` with the twelve-tournament calendar and opponents from D10 (original names), add the new blocks to `data/tuning.json`, bump `tuning.version` to 2; verify each file parses against its schema in a unit test
- [x] 1.4 Extend `validate.ts` cross-checks: duplicate tournament and opponent ids, `monthOfYear` in `[0, monthsPerYear)`, every rank has a tournament, every prize at most `money.boundPerMonth`, opponent pace positive; verify a test shows the shipped data loads and that removing every rank `B` tournament throws

## 2. Battle resolver

- [x] 2.1 Implement `systems/battle.ts` `resolveBattle(challenger, opponent, tuning, rng)`: effective stats with the fatigue penalty, derived hp, damage, and hit chance, tempo order with tick skipping, one draw per action, knockout and `maxActions` stall rules; verify unit tests for the effective-stats, guard-floor, hit-clamp, faster-side, draw-count, certain-hit-still-draws, knockout, and stall-tie scenarios
- [x] 2.2 Add a fast-check property that `resolveBattle` is a pure function of its inputs and that the RNG advances by exactly the action count; verify it passes at `numRuns: 1000`
- [x] 2.3 Leave the `BattleEvent` and `BattleLog` types unused and exported; verify `pnpm lint` reports no numeric literal in `systems/battle.ts` other than -1, 0, 1, 2

## 3. Sim state and actions

- [x] 3.1 Add `money` to `State`, `rank` to `Creature`, `'compete'` to `Regimen`, `tournament` to `Ledger`, bump `STATE_VERSION` to 2, and set them in `initialState`; verify the updated "Initial state from a breed" scenario passes and the JSON round-trip test still passes
- [x] 3.2 Add `EnterTournamentAction` to the `Action` union and its applicability (alive, slot free, id known, month matches, rank at or above, can pay); verify unit tests for the wrong-month, rank-too-low, cannot-pay, slot-spent, and unknown-id identity scenarios
- [x] 3.3 Implement `systems/tournament.ts` `runTournament`: fee, one effective-stat snapshot, round loop threading the RNG, per-battle meter costs clamped to caps, ledger result, prize, promotion with the rank A ceiling; verify unit tests for the first-round-loss, costs-scale-with-rounds, meters-only, promotion, no-promotion-below-rank, and rank-A-ceiling scenarios
- [x] 3.4 Wire `enter_tournament` into `reduce.ts` and clear `ledger.tournament` in `advance_month`; verify the exhaustive switch compiles and the updated "Ledger resets" scenario passes
- [x] 3.5 Export the new types and `RANK_IDS` helpers from `src/sim/index.ts`; verify `pnpm typecheck` and `pnpm boundaries` pass

## 4. Property tests

- [x] 4.1 Extend the `Action` arbitrary with `enter_tournament` over valid tournament ids; verify it generates all five action types
- [x] 4.2 Add `test/rank.test.ts` (rank ordinal non-decreasing across every consecutive state) and `test/money.test.ts` (`0 ≤ money ≤ money.initial + month × boundPerMonth` after every action); verify both pass
- [x] 4.3 Re-run the replay, lifespan, and bounds properties with the extended arbitrary; verify all pass at their existing `numRuns`

## 5. Policies

- [x] 5.1 Add the tournament step to `src/policies/cadence.ts`: with the regimen slot free, enter the first applicable tournament at the creature's own rank in content order, otherwise the cadence action; count cadence phase over non-tournament months; verify a test drives each policy to death from three seeds, no emitted action is a no-op while alive, and a tournament month emits `enter_tournament`
- [x] 5.2 Update `src/policies/README.md` with the tournament rule; verify the table matches `cadence.ts`

## 6. Harness

- [x] 6.1 Extend `src/harness/run.ts` `RunResult` with `peakRank`, `promotionMonth` per rank above E, and `finalMoney`, observing rank changes between reductions; verify a test shows seed 42 under `balanced` matches the CLI summary including promotion months
- [x] 6.2 Add `RANK_A_REACH_MIN` and `RANK_A_REACH_MAX` to `src/harness/targets.ts`; add the peak-rank trade-off assertion, the rank-A range assertion, and the money-bound assertion to `assertions.ts`; verify unit tests feed synthetic distributions for the rest-dominates-on-rank, indistinguishable-on-rank, trade-off-holds, ladder-unreachable, and ladder-guaranteed scenarios
- [x] 6.3 Extend `src/harness/index.ts`: `peakRank`, `finalMoney`, and `promotion` summaries (null when unreached), the rank comparison, snapshot `version` 2, stable key order; verify `pnpm harness` writes the file and two consecutive runs are byte-identical
- [x] 6.4 Update the AGENTS.md balance targets table: add "Fraction of balanced runs reaching rank A: 0.05 to 0.40, asserted" and "Train/rest trade-off effect size, peak rank (Cliff's delta): >= +0.33, asserted"; relabel the final-stat-total row as secondary; fill the "Months to first tournament win" and "Money at end of run" rows as reported, not asserted; add the invariant 4 curve to the invariants list; verify `targets.ts` carries the same values

## 7. CLI

- [x] 7.1 Add rank, money, and the tournament result with rounds won to the per-month line and the JSON record, and peak rank, promotion months, and final money to the summary; verify `pnpm sim --seed 42 --policy balanced --until-death` exits 0, shows at least one `compete` month, and two identical runs are byte-identical

## 8. First run and the finding

- [x] 8.1 Run `pnpm harness`; if the money-bound assertion or the rank-A range fails, adjust only new keys (`battle.*`, `money.*`, opponents, fees, prizes) with the spec-1 keys frozen, changing as few as possible; verify both print `passed: true`
- [x] 8.2 Read the peak-rank trade-off assertion; if it passes, commit the snapshot and tuning diff together; if it fails, do not touch any spec-1 key and do not move new keys to force it: commit the snapshot with `passed: false` as-is; verify the snapshot header records `runs: 5000` and `version: 2`
- [x] 8.3 (Not applicable: 8.2 passed.) If 8.2 failed, add a paragraph to README "Current status" stating that the spec-1 tuning does not survive rank scoring, which delta was observed, and that CI's harness step is red until a tuning change; verify the paragraph names the observed value from the committed snapshot

## 9. CI and docs

- [x] 9.1 Measure `pnpm harness` wall time at 5000 runs; verify it stays within a few seconds, otherwise note it in `snapshots/README.md` before changing anything
- [x] 9.2 Update `snapshots/README.md` (version 2 fields, `promotion` block, the note that battle tuning shifts downstream training rolls) and README status, run examples, and roadmap item 4; verify no stale reference to "no tournaments" remains
- [x] 9.3 pnpm check passes; if tuning.json changed, regenerate and commit snapshots/

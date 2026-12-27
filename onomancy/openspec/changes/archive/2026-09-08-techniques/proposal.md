## Why

A battle today is six stats and one generic blow: every action is the same
attack, nothing a creature learns changes how it fights, and the only thing
content can say about a breed is a row of numbers. The battle event log has
been a type stub since the first change, with no emitter and no consumer.
Techniques are the first feature where *how you raised it* decides *how it
fights* rather than only how strong it is, and they are the first feature
large enough to plausibly break a balance conclusion an earlier change
committed. The harness exists to catch exactly that, and this change is
written so that it has to.

## What Changes

- **Techniques are content.** `techniques.json` becomes real: each technique
  has an id, a name, a class (`strike`, `feint`, or `ward`), whether it is
  innate, a power, an accuracy, a tempo cost, a counter, the breeds that may
  learn it, the drill that teaches it, and the stat thresholds it requires.
  Every number on a technique is a content field, like a drill's gains; no
  new `tuning.json` key is needed.
- **Techniques are learned by training.** A `train` action teaches every
  technique the creature's breed may learn, that the drilled drill teaches,
  and whose thresholds the post-gain stats meet. Learning is deterministic
  and draws nothing. Innate techniques are known from arrival.
- **Battles use techniques.** Each action, a side picks a technique by its
  stance and what it knows; strikes and feints are attacks with their own
  damage, accuracy, and tempo; a ward absorbs the next landed hit and may
  counter. Opponents in `tournaments.json` gain a technique list and a
  stance, so a bracket has styles and not only shapes.
- **BREAKING: `enter_tournament(tournament, stance)`.** Entering names the
  stance the creature fights in that month. Reference policies fight in the
  innate class, `strike`; three `stance:<class>` policies fight in each.
- **The battle event log gets its emitter.** `narrateBattle` and
  `narrateTournament` produce the semantic log the stub promised: logical
  beats (`wind_up`, `impact`, `reaction`, `fatigue`), closed outcomes, and
  unitless magnitudes. The log is derived from `(state, action)` and never
  stored in state. It carries no timing, no frames, no positions, and no
  visual instruction, and the spec enforces that with a closed field set, a
  grammar property, and a vocabulary test.
- **State.** `Creature.techniques` (known ids, in the order learned) and the
  ledger's tournament result gains the stance fought. `STATE_VERSION` becomes
  6.
- **Harness.** The single snapshot gains a per-policy technique-learning
  block; the sweep gains the stance policies, a stance play block, an
  access experiment that holds stats still and swaps breed access, and two
  new design assertions; the chained snapshot gains a techniques-known
  summary. All three snapshots regenerate, because a battle draws once per
  action and every downstream training roll moves with it.
- **Golden log.** A fixed battle's narrated log is pinned in a committed
  fixture, one event per line, so a combat change is a readable diff.
  Today's resolver outcomes are pinned too, before the resolver is touched.
- **CLI** shows what was learned, the stance fought, and the techniques
  known at death; `--json` carries the narrated logs for each meet.
- **Rules.** ADR 0011 records that the sim narrates and the renderer paces:
  a battle log is a function of the state and the action, never a field of
  the state. AGENTS.md gains the two asserted rows and one reported row.

All technique and opponent values shipped with this change are starting
guesses. None of them is a designed value.

## Design assertions

1. **No technique class is strictly dominant.** In the keyword sweep, each
   keyword's best stance is decided the way its best drill is (the best
   stance policy beats the runner-up on the climb order at the effect size).
   Every class SHALL be the decided best stance for at least the "Technique
   class liveness" share of sampled keywords. If one class is the best for
   everyone, or nothing is ever decided, the row fails.
2. **Technique access differentiates breeds beyond raw stats.** For each
   breed, the harness seats its centre reading (every band offset 0) and
   runs it under its own technique access and under each other breed's,
   holding the stats still, each cell in its decided best stance. For every
   breed, some other breed's access SHALL change the climb order at the
   effect size. If swapping the technique list changes nothing a stat
   block did not already decide, the row fails.
3. **Adding techniques does not invalidate the generational ratchet.** All
   ten chained assertions, the five single-mode assertions, and the six
   sweep assertions are re-read on the new content with every threshold and
   every existing tuning key frozen. Before that, a regression proof: with
   content reduced to the innate technique alone, every pre-existing block
   of all three snapshots is byte-identical to the committed one, and a
   pinned fixture of today's resolver outcomes still matches. The chained
   diff is committed and read in the README.

Assertion 3 is the point of building this now rather than later: it is the
first change since the ratchet with enough reach to move the chained curve,
and whether the curve survives is a number, not an opinion.

**If the harness says a class sweeps, a breed's list is a costume, or the
ratchet no longer climbs, that is the deliverable.** The new keys (technique
fields, opponent technique lists and stances) get one tuning pass with every
existing key and every threshold frozen. If an assertion still fails, the
failing snapshot is committed with `passed: false`, the README says which
row failed and what was observed, and CI's harness step stays red until a
human-directed change.

## Non-goals

Any renderer, any animation, any UI, any art. A stance the player sets
outside the ring (stance is a payload on entering). Techniques on coaches,
inherited techniques for offspring, forgetting, technique slots, a cap on
how many a creature knows. In-battle exertion or stamina (the first lever
named in design.md if strike sweeps). Targeting, combos, status effects
beyond the ward, technique upgrades or levels. Random learning. A taller
ladder. Save migration from version 5 states (there are no saves). Any
change to an existing tuning key or an existing assertion threshold.
Timing of any kind in the log: how long a beat takes is the renderer's
decision and is not representable in the sim.

## Capabilities

### New Capabilities

- `techniques`: technique content and its validation, innate techniques at
  arrival, learning during training, stance-driven selection in battle,
  attack and ward mechanics, the innate-only regression bound, and the
  stance policies.

### Modified Capabilities

- `battle-event-log`: the stub becomes an emitted log with a winner and a
  closed field set; the renderer contract, the beat grammar, derivation
  rather than storage, and the golden fixture.
- `battle-resolution`: combatants carry techniques and a stance; damage,
  hit chance, and tempo cost are per technique; wards, blocks, and counters;
  narration alongside resolution.
- `tournament-ladder`: opponents carry techniques and a stance; entering
  names a stance; the ledger result records it.
- `raising-loop`: the creature carries known techniques; the action union's
  `enter_tournament` gains `stance`; training teaches; content shape gains
  `techniques.json` and the opponent fields.
- `generational-ratchet`: a successor knows its innate techniques and
  nothing more; offspring inherit surplus, not moves.
- `balance-harness`: reference policies fight in `strike`; stance policies;
  the sweep's stance axis and access experiment with two design assertions;
  the technique blocks in all three snapshot formats.
- `headless-cli`: learned techniques, the stance fought, techniques at
  death, and narrated logs in the JSON document.

Note: `shrine` is implemented and fully checked off but not archived, so
`openspec/specs/` does not yet hold its text. The MODIFIED blocks here are
written against the requirement text in `openspec/changes/shrine/specs/`,
which is what the main specs will say once that change is archived. Archive
(or sync) it before applying this one; task 0.1 says so. `tooling-gates` is
likewise unarchived but touches no spec this change modifies.

## Invariants touched (AGENTS.md)

1. **Replay determinism.** Preserved. Learning is an integer comparison on
   post-gain stats with no draw; technique selection is a deterministic
   function of the known list, the stance, and the ward state; every battle
   action, ward included, consumes exactly one draw, so the RNG advances by
   the action count as before. Narration is a pure function of the same
   inputs as resolution and is never stored, so the state stream cannot
   depend on whether anything narrated. The replay property gains
   `enter_tournament` with every stance.
2. **Lifespan is monotonically decreasing.** Preserved. Techniques write
   nothing outside the ring; `aging` stays the only writer.
3. **Stats never exceed their cap.** Preserved. Techniques read stats and
   never write them; a battle's hit points are the battle's, not the
   creature's.
4. **No unbounded currency growth.** Preserved. Prizes, fees, and the
   one-meet-a-month rule are untouched.
5. **The reducer is total.** Preserved. `stance` is a closed enum; a
   technique id in state that content does not have is skipped, not thrown
   on; a creature that knows nothing still has its innate attack because
   content validation guarantees one per breed.
6. **Death is absorbing.** Preserved. Nothing here applies to a dead
   creature.
7. **The ratchet is bounded.** Preserved by construction (offspring inherit
   no techniques; the coach bonus is untouched), and re-read anyway: design
   assertion 3 is the whole chained file on the new content.

## Impact

- `src/sim`: `state.ts` (`Creature.techniques`, `TournamentResult.stance`,
  `newborn` seats innate techniques, `STATE_VERSION` 6), `actions.ts`
  (`enter_tournament` payload), `systems/techniques.ts` (new: innate set,
  learning, selection), `systems/battle.ts` (per-technique values, wards,
  the narration sink, the log emitter), `systems/tournament.ts` (resolving
  technique ids, the stance, `narrateTournament`), `reduce.ts` (the learning
  step after training), `index.ts`.
- `src/content`: `schema/technique.ts` (new), `schema/tournament.ts`
  (opponent `techniques` and `stance`), `schema/index.ts`, `validate.ts`
  cross-checks, `data/techniques.json`, `data/tournaments.json`.
  `data/tuning.json` is untouched unless the tuning pass moves a value.
- `src/policies`: `cadence.ts` (the stance on entry), `stance.ts` (new),
  `index.ts`, README.
- `src/harness`: `run.ts` (techniques at death), `sweep.ts` (stance
  policies, the access experiment), `generations.ts`, `index.ts` (three
  snapshot formats), `assertions.ts`, `targets.ts`, README.
- `src/cli/index.ts`: learned marker, stance, techniques, narrated logs.
- `test/`: `techniques.test.ts`, `narrate.test.ts`, the golden test,
  `fixtures/battle-vectors.json` and `fixtures/battle-log-golden.json`,
  the action arbitrary gains stances, `battle-log.test.ts` rewritten for an
  emitted log.
- `snapshots/`: all three files regenerate; versions 4, 3, and 2.
- `AGENTS.md`, `docs/decisions/0011-the-sim-narrates-the-renderer-paces.md`
  and the ADR index, `README.md`, `snapshots/README.md`, `src/sim/README.md`,
  `src/sim/systems/README.md`, `src/content/README.md`.
- No new dependencies.

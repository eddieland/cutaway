## Context

The raising loop, the ladder, the ratchet, and the shrine are in and green:
seven files of assertions pass on the committed tuning, all three snapshots
are committed, and every creature enters through a keyword. A battle is
`resolveBattle(challenger, opponent, tuning, rng) -> { winner, rng }`: six
effective stats computed once, a pace-driven tempo loop, one draw per action,
one generic blow. `systems/battle.ts` also holds the unused `BattleEvent`
and `BattleLog` types, and `test/battle-log.test.ts` asserts that no runtime
value references them and that the file names no presentation concept.
`techniques.json` is `{ "version": 1, "techniques": [] }` and unvalidated.
See proposal.md for motivation and the eight spec files for behaviour.

Numbers read off the committed snapshots that shape this design: the
reference creature under `balanced` dies at 64 months around 520 total
stats (about 87 per stat), is rank C by month 2, rank B by month 11 or 15,
and reaches rank A in 9.7% of runs; `train-heavy` dies at 38 around 385;
a generation-2 offspring under `coach-then-combine` starts near 470 total
and every generation from 2 on sits at the calendar's floor. Opponents run
from 90 total (rank E) to 286 (rank A). The sweep's drill race decides 75%
of keywords at 40 seeds, so a three-way stance race at the same size can be
expected to decide a comparable share. The whole harness takes about
fourteen seconds.

Constraints: no numeric literal in `src/sim` other than -1, 0, 1, 2; no
floats; the harness stays a CI step; `docs/design.md` says nothing about
techniques, so every feel decision here is provisional; and nothing may put
a duration, a frame, or a position into the sim (ADR 0001, and now ADR
0011).

## Goals / Non-Goals

**Goals:**

- Techniques are content end to end: what one is, who may learn it, what it
  does, and what an opponent fights with are all JSON fields.
- A creature that learned nothing fights exactly as it did before this
  change, bit for bit, and a pinned fixture says so.
- The battle event log is emitted by the same loop that resolves the battle,
  so the two cannot disagree, and it is derived rather than stored.
- The renderer contract is enforced by tests, not by review: a closed field
  set, a grammar, a vocabulary ban, and a golden fixture.
- The harness can say, in numbers, whether a class sweeps, whether a breed's
  technique list is a costume, and whether the ratchet survived.
- Every modelling decision this feature forces is stated here or listed
  under Open Questions. Nothing is decided silently.

**Non-Goals:**

- Any value being right. The shipped techniques and opponent styles are
  chosen so the paper arithmetic in D17 is roughly even; the harness decides.
- A renderer, or anything in the CLI that resembles one.
- Exertion, stamina, slots, forgetting, inheritance of techniques, a stance
  kept in state. Each is a lever named in Open Questions.

## Decisions

### D1. Actions and the state slices they touch

| Action | Payload | Writes |
| --- | --- | --- |
| `train` | `drill`, `intensity` (unchanged) | as before, plus `creature.techniques` (append only) |
| `enter_tournament` | `tournament`, **`stance: 'strike' \| 'feint' \| 'ward'`** | as before; `ledger.tournament` gains `stance` |
| every other action | unchanged | unchanged |

New state: `Creature.techniques: readonly string[]`, the ids the creature
knows in the order it came to know them, innate ones first in content order.
`TournamentResult` gains `stance`. `STATE_VERSION` becomes 6. Nothing else
moves, and no field of `State` holds a battle log (D10).

Alternatives considered: a `set_stance` action writing `creature.stance`
(rejected for now, D6); a `learned` list in the ledger so the CLI can print
the month's lessons (rejected: the CLI already observes rank changes between
reductions and observes learning the same way).

### D2. System ownership

| Module | Owns |
| --- | --- |
| `systems/techniques.ts` (new) | `innateTechniques(breed, content)`, `learnTechniques(creature, drill, content) -> readonly string[]`, `selectTechnique(known, stance, warded) -> Technique`, `TECHNIQUE_CLASSES` re-exported from content. The learning predicate and the selection rule live nowhere else. |
| `systems/battle.ts` | The resolver, now over `Combatant = { stats, fatigue, techniques: readonly Technique[], stance }`: per-technique damage, chance, and tempo cost; the ward state; the loop parameterised by a `BattleSink`; `resolveBattle` (no sink) and `narrateBattle` (collecting sink). The log types stay in this file beside their only emitter. |
| `systems/tournament.ts` | Resolving ids to techniques once per entry, the bracket, `runTournament` (unchanged shape) and `narrateTournament(state, action, content) -> readonly BattleLog[]`. |
| `state.ts` | `Creature.techniques`, `TournamentResult.stance`, `newborn` seating the innate list, `findTechnique`. |
| `actions.ts` | `EnterTournamentAction.stance`. Applicability is unchanged: a stance is a closed enum and never inapplicable. |
| `reduce.ts` | The learning step after `trainStats` and `applyTrainingCost`, inside the `train` branch. |
| `systems/training.ts`, `aging.ts`, `fatigue.ts`, `coaching.ts`, `combine.ts`, `shrine.ts` | Unchanged. |

`src/content/schema/technique.ts` holds `TECHNIQUE_CLASSES = ['strike', 'feint', 'ward']`
as `const`, `techniqueClassSchema`, `techniqueSchema`, and the file schema,
mirroring how `rank.ts` and `stats.ts` make ranks and stats content ids the
sim reads and never writes down. `opponentSchema` gains `techniques` and
`stance`.

### D3. Three classes, fixed in the schema

Three classes rather than an open content-defined set, because the whole
harness question is "does any class sweep", and a class has to be something
a policy can favour and a stat can be read against. `strike` scales with
might and is checked by guard; `feint` scales with wit and pace and is
checked by poise; `ward` scales with guard and poise and is checked by tempo
(a warded turn is a turn not attacking). Each class has one job, as each
stat does, so a lopsided build has a legible favourite and a legible hole.

Alternatives: classes as content ids in `techniques.json` (rejected: the
stance policies, the liveness assertion, and the `stance` payload all need
a closed set the type checker can see, and a fourth class is a design
decision, not a content edit); two classes, attack and guard (rejected:
"no dominant class" over two classes is a coin flip, not a triangle).

### D4. What a technique is

| Field | Class | Meaning |
| --- | --- | --- |
| `power` | attack | multiplier on the plain damage, `scale` units |
| `power` | ward | share of an incoming hit prevented, `scale` units, at most `scale` |
| `accuracy` | attack | offset to the plain hit chance, `scale` units, may be negative |
| `accuracy` | ward | must be 0 (a ward is not rolled) |
| `tempo` | any | multiplier on `battle.tempo.threshold` spent per use, `scale` units, positive |
| `counter` | ward | share of the prevented damage dealt back, `scale` units |
| `counter` | attack | must be 0 |
| `innate` | any | known at arrival by every breed in `breeds`; then `drill` absent and `requires` all 0 |
| `breeds` | any | who may know it; non-empty |
| `drill` | learned | the one drill that teaches it |
| `requires` | learned | six thresholds on post-gain stats; 0 means none |

Every one of these is a content field, like a drill's gains, and none is a
`tuning.json` key. That is deliberate: a technique's numbers are that
technique's, not the game's, and `tuning.json` is untouched unless the pass
in D19 moves something. The plain formulas of the battle-resolution spec are
the `power = scale, accuracy = 0, tempo = scale` case, which is what makes
the innate-only bound (D14) exact rather than approximate.

### D5. Learning is deterministic, on the teaching drill, after the gain

A `train` appends every technique in content order that the breed may learn,
that the drilled drill teaches, that is not yet known, and whose thresholds
the post-gain stats meet. No draw, no chance, no intensity gate.

Why deterministic: the training action already spends exactly one draw and
four property tests say so; a learning roll would either be a second draw
per `train` (moving every snapshot for a reason nobody asked for) or a
reuse of the jitter draw (coupling two unrelated quantities). Why the drill
and not just the stat: the sweep's focus policies exist to ask which drill
a creature should train, and a technique that arrives from any drill once a
stat is high enough would make that question smaller. Why after the gain:
so a creature one point short learns in the month it crosses, and so the
threshold means "reached", not "already had". Why any intensity: intensity
is a cost/gain trade the raising loop already scores; gating learning on it
would give `hard` a second reward the harness has no row for.

Alternatives: a per-`train` chance (rejected above); learning at
`advance_month` from the month's regimen (rejected: adds a ledger read for
no gain); a cap on known techniques (rejected: nine techniques, and the
selection rule already ignores what it does not need; Open Question 5).

### D6. Stance is a payload on entering, and the reference stance is `strike`

`enter_tournament(tournament, stance)`. The player names how the creature
fights when they name the meet, and the state remembers it only in the
month's ledger. Nothing else changes: applicability, the fee, the bracket.

Why a payload and not state: a `set_stance` action would be a seventh action
type, a new creature field, and a rule about when it may be set, for a
choice that is only ever consulted on entry. A memoryless policy that wants
a stance would have to emit `set_stance` whenever the state disagreed with
it, which is the same information passed a worse way. The payload is the
smallest thing that lets a policy favour a class (design assertion 1) and
lets the ledger record what was fought.

Why the reference policies fight in `strike`: a creature that has learned
nothing fights in `strike` whatever stance it names, because the innate
attack is a strike and selection falls through to it. So `strike` is the
stance under which "learned nothing" and "named nothing" coincide, which is
the closest thing to neutral a required payload can have. It means the
reference creature uses its learned strikes and never its learned wards or
feints; that is a property of the reference player, stated in the
balance-harness spec, and the stance policies exist to exercise the other
two classes. `stance:strike` therefore coincides with `balanced` action for
action, and a test says so.

Alternatives: fight in the class of the most recently learned technique
("use what you learned last": arbitrary, and phased off the drill rotation);
fight in the class of the highest-`power` known technique (compares a ward's
block share to a strike's damage multiplier, which are different units);
make the payload optional with a default (a hidden default in the sim is a
policy decision in the wrong layer). Open Question 2.

### D7. Selection: stance first, then canonical order, wards only when unwarded

Each action, a side walks the classes with its stance first and the rest in
canonical order, skips `ward` while it already holds one, and takes the
first class with a candidate, choosing the highest `power` and the earliest
known on a tie. Every side, the opponent included, uses this one function.

The ward-skip is what keeps the ward stance from being a stall: a side in
`ward` alternates raising a ward and attacking with its best strike (the
canonical order puts `strike` before `feint`), and never wards twice. Power
as the within-class key is the one number every technique of a class shares
a meaning for. Content order as the fallback key is the project's usual
tie-break; "earliest known" is content order for innate techniques and learn
order after, and learn order is deterministic.

Alternatives: a full permutation of the classes as the payload (six values;
rejected as more payload than the harness has a question for); choosing by
expected damage per tempo against the actual opponent (a smarter fighter,
and a resolver that reads the opponent's guard to pick a move, which turns
the stance into advice; Open Question 4).

### D8. The ward is the only mid-battle state

A held ward is the one thing about a side that changes between actions
apart from tempo and hit points. It is raised by using a ward technique,
consumed by the next hit that lands on the holder, ignored by misses, and
never stacked. A block prevents `floor(damage × ward.power / scale)`; if the
holder survives and the ward has a counter, the attacker loses
`floor(prevented × ward.counter / scale)` of its own hit points. A knockout
resolves before the counter, so a hit that finishes the holder is never
answered.

Effective stats, hit points, and every per-technique damage and chance are
still computed once before the first action (the tournament-ladder spec's
"snapshot before the first round" rule), so a battle is still a pure
function of the two blocks it started from plus the two technique lists and
stances.

Alternatives: a ward that lasts a fixed number of incoming actions or ticks
(rejected: a duration is exactly the kind of number this change is trying
not to put in the sim, and "until the next hit" needs none); a ward that
also raises poise (rejected: two effects for one class, and the harness
would not know which one carried the class).

### D9. One draw per action, wards included

A ward consumes and ignores one draw. The battle-resolution spec's "an
action is one hit roll" becomes "an action is one draw", the draw-count
property tests keep their exact form, the log's `wind_up` count equals the
draw count, and the innate-only bound (D14) needs no carve-out. The cost is
one wasted draw per ward, which changes nothing observable except the
downstream stream, and the downstream stream moves with every technique
change anyway.

Alternatives: wards draw nothing (rejected: "draws equal actions" would
become "draws equal attacks", every property test that counts draws would
need the log to know which actions were attacks, and the bound would need
a special case); a ward that is rolled against `accuracy` and can fumble
(rejected for now as a second mechanic for the class; Open Question 6).

### D10. The log is derived, and the resolver is the emitter

One loop, parameterised by a sink. `resolveBattle` runs it with no sink and
returns `{ winner, rng }` exactly as today; `narrateBattle` runs it with a
collecting sink and returns `{ winner, rng, log }`. The two cannot disagree
because there is one loop, and a property test asserts they agree anyway.
`narrateTournament(state, action, content)` resolves the same combatants
`runTournament` would and returns one log per battle fought, or an empty
list when the action would be the identity. Nothing in `State` holds a log.

Why derived: a battle is a pure function of the state before the action and
the action, so its log is too, and storing it would be storing a derived
number (the rule `coaching.ts` already states for the coach bonus). It also
keeps the harness honest: 3 × 10^7 hit rolls a run would each allocate two
or three event objects, for a log nobody reads, and making the emitter
optional at the reducer would make the reachable state depend on a flag.
Derived, the harness pays nothing and the golden test pays once.

Why the resolver and not a second walk: a second implementation that
re-derives the beats from the outcome would drift from the resolver the
first time someone changed one and not the other. A sink is a function
argument; the sim stays pure.

This is the renderer contract, and ADR 0011 records it: **the sim
narrates, the renderer paces.** A log is a sequence of beats in logical
order with unitless magnitudes; how long a `wind_up` takes to draw, where
the creatures stand, and what a `staggered` looks like are the renderer's,
and none of it is representable in the sim. The contract is enforced four
ways, all tests: the field set is closed and checked at runtime over random
battles; the beat grammar is a fast-check property; the vocabulary test
that already bans `time`, `frame`, `duration`, `position`, `colour`,
`animation`, `sprite`, and `pixel` in `battle.ts` extends to
`techniques.ts` and `tournament.ts`, the other emitters; and the golden
fixture pins one battle's log so any drift is a diff.

### D11. Grammar and magnitudes

`fatigue* (wind_up (impact reaction{0,2})?)*`. A `fatigue` beat per side
arriving at or above the ring's fatigue threshold, `self` first, magnitude
`scale − battle.fatiguePenalty.multiplier`: "arrived tired", the one thing
about a side's condition the renderer should know before the first swing.
Every action is a `wind_up` naming its technique. An attack is followed by
an `impact` (`evaded`, `blocked`, `glancing`, or `clean`) and then by the
defender's `reaction`: none for a miss, `staggered` for a hit, `held` for a
block, and `held` then `countered` for a block that counters. A ward is a
`wind_up` alone: its payoff is the `blocked` impact and the `held` reaction
it produces later, which is how a renderer knows to draw a creature bracing
now and holding then.

Magnitudes are hit points as a share of a maximum, in `scale` units:
`impact` carries the blow's severity before any block over the defender's
maximum, `staggered` and `held` carry what the reacting side actually lost
over its own maximum, `countered` carries what the attacker lost to the
counter over the attacker's maximum, and `fatigue` carries the penalty. One
meaning ("hit points removed by this beat's victim, as a share") across
every beat, so a renderer can scale a shake or a flinch off the number
without knowing what a hit point is.

Alternatives: raw hit points (a renderer would need maxima to scale
anything, and hit-point totals are exactly the kind of sim state the
contract keeps out of the log); a counter as a separate `impact` by the
defender (a second impact per action breaks the one-attack-one-impact
reading, and `countered` is already in the stub's reaction vocabulary; Open
Question 7); an explicit `knockout` beat (the winner is in the log header
and the last `staggered` has magnitude equal to what was left).

`BattleLog` gains `winner`, because a renderer must know who won and the
events alone say so only by arithmetic. `version` stays 1: no version-1 log
was ever emitted, so this is the first version-1 log.

### D12. Opponents carry styles

Every opponent gains a `techniques` list and a `stance`. Without them every
opponent fights in the innate strike and a ward stance beats the whole
ladder by construction, which would make design assertion 1 fail for a
reason that has nothing to do with the classes. With them, the lopsided
opponents the ladder already has (guard walls, pace flurries, wit snipers)
become styles: the wall wards, the flurry feints, the sniper feints with
accuracy, the brute strikes. Rank E stays gentle (one innate strike, one
cheap ward). Opponent lists are validated against content and are not
breed-gated: an opponent is not a breed.

### D13. Harness: stance policies, the stance axis, and the access experiment

**Stance policies.** `stance(class)` in `src/policies/stance.ts` is the
`balanced` cadence with a fixed entry stance, built one per class in
canonical order, named `stance:<class>`, and not registered in `policies`,
exactly as the focus policies are. `cadencePolicy` gains an optional
`stance` field defaulting to `strike`.

**The stance axis.** The sweep runs ten policies (three cadences, four
focus, three stance) per keyword on paired seeds. Per keyword, the decided
best stance uses the same rule as the decided best drill (best beats
runner-up on the climb order at `τ`; ties on stat total, then canonical
class order). The `play` block gains a `stance` entry. **Design assertion 1**
is the liveness row: every class is the decided best for at least `λ` of all
sampled keywords. It is stated as a minimum share rather than as a cap on the
modal class because a cap passes a sample in which two classes split
everything and the third never wins, which is a dominance finding about the
third class. Undecided keywords count against every class, as in the
contrarian share, so noise cannot pass it.

**The access experiment.** For each ordered breed pair `(b, a)`, the harness
seats the centre reading of `b` (`readOrigin` with every offset lane at
`(LANE_MAX + 1) / 2`, which `laneToRange` maps to offset 0 on every axis for
any spread, and the breed lane set to `b`, the way corners are read) with
its `breed` field replaced by `a`. The creature has `b`'s stats, affinities,
and lifespan and `a`'s innate list and learning access; weight comes from
`a` and has no gameplay effect. Each cell runs under the three stance
policies on the paired seeds and is scored by its decided best stance (or
the first in the tie-broken order when undecided). **Design assertion 2**
is `min_b max_{a ≠ b} |δ(C_{b,b}, C_{b,a})| ≥ τ_a`: for every breed, some
other breed's list changes the climb of the same stat block. It is a
per-breed minimum rather than a pair share because the claim is about each
list ("no breed's list is a costume"), and it is a maximum over the other
lists because two breeds may legitimately share most of their access.

The harness assembles these states from plain data, as it does the corners,
because no keyword reads to a centre and no sim entry point seats a caller's
origin (the shrine is the only door). The cells are 3 × 3 × 3 stances × 40
seeds, about a thousand lifecycles, and their cost is nothing.

### D14. Design assertion 3: the ratchet survives, and the proof comes first

Three parts, in this order.

1. **Pin the resolver before touching it.** `test/fixtures/battle-vectors.json`
   holds a few dozen `(challenger stats, challenger fatigue, opponent stats,
   seed) -> (winner, draws)` entries computed by today's `resolveBattle`.
   After the change, a test replays each with both sides knowing only a
   neutral innate technique and asserts every winner and draw count. This
   is the mechanical half of "a creature that learned nothing fights as it
   did".
2. **Innate-only content reproduces the snapshots.** Before the shipped
   techniques land, run `pnpm harness` with `techniques.json` holding only
   `plain-blow` listing every breed and every opponent listing only it, and
   diff every pre-existing block of all three files against the committed
   ones: number for number, they must agree. That is the harness-level half,
   and it is the analogue of the shrine's zero-bands proof.
3. **Re-read every assertion on the real content**, thresholds frozen,
   existing keys frozen. Chained first: the ten ratchet rows are the ones
   this change can plausibly move, through fatigue costs of longer brackets
   and through offspring meeting thresholds sooner. Then single, then sweep.
   The chained diff is committed and read in the README.

What "survives" means: all ten chained assertions pass with no threshold
and no existing key moved. The numbers will move (a battle draws once per
action and every later training roll shifts with it, which
`snapshots/README.md` already warns about), and that is fine; what may not
move is the verdict.

### D15. Snapshot formats

Single, version 4: per policy `techniquesKnown` summary and a `learned`
block (thousandths of runs knowing each technique at death, content order).
Chained, version 3: per generation `techniquesKnown`. Sweep, version 2:
`p50TechniquesKnown` and `bestStance` per keyword row, `play.stance`, and an
`access` block (per `(b, a)` cell: best stance, `p50` climb order, share
that learned anything; per `b`: the largest absolute delta against its own
access). Keys in stable order, files written on failure, as always.

### D16. Where thresholds live

As in every prior change: the AGENTS.md balance targets table is the source
of truth and `src/harness/targets.ts` mirrors it. New rows and constants:

| Row | Constant | Value |
| --- | --- | --- |
| Technique class liveness (share of sampled keywords whose decided best stance is each class, minimum over classes) | `TECHNIQUE_CLASS_LIVENESS` | 100 |
| Technique access effect size (Cliff's delta on the climb order, same stats under own vs another breed's access, minimum over breeds of the maximum over other breeds) | `TECHNIQUE_ACCESS_EFFECT_SIZE` | 330 |
| Technique learning share (share of balanced runs knowing each non-innate technique at death) | reported | not asserted |

The decided-best rule reuses `SHRINE_EFFECT_SIZE` for the stance race, as
the drill race does. `TECHNIQUE_ACCESS_EFFECT_SIZE` equals it today and is a
separate constant so the two can move apart.

### D17. Content guesses and the arithmetic behind them

`techniques.json`, version 2, eight techniques, all names original:

| id | class | innate | power | accuracy | tempo | counter | breeds | drill | requires |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `plain-blow` | strike | yes | 1000 | 0 | 1000 | 0 | all three | | none |
| `ram` | strike | | 1350 | -60 | 1100 | 0 | loam-strider, ashvane | stone-haul | might 45 |
| `hammerfall` | strike | | 1800 | -150 | 1300 | 0 | ashvane | stone-haul | might 70, grit 40 |
| `flicker` | feint | | 700 | 120 | 700 | 0 | mirefox, loam-strider | ridge-circuit | pace 45 |
| `mire-step` | feint | | 850 | 200 | 750 | 0 | mirefox | puzzle-box | wit 60, pace 40 |
| `set-guard` | ward | | 500 | 0 | 800 | 0 | all three | set-forms | guard 40 |
| `stone-wall` | ward | | 800 | 0 | 900 | 250 | ashvane, loam-strider | set-forms | guard 65 |
| `riposte` | ward | | 450 | 0 | 700 | 700 | mirefox | puzzle-box | poise 55, wit 45 |

Paper check at a rank-B fight (about 60 per stat against 45): plain raw
damage 33 at 82.5% to hit, about 27 expected per 1000 tempo; `ram` 44 at
79.5%, about 32; `hammerfall` 59 at 75%, about 34 per 1300 tempo, so about
26 per 1000; `flicker` 23 at 94.5% for 700 tempo, about 31 per 1000;
`mire-step` 28 at 95% for 750, about 35. `set-guard` prevents half of one
hit for 800 tempo, so against `hammerfall` it saves about 30, roughly what
an attack would have dealt; `stone-wall` prevents 47 of it and returns 11.
Nothing on paper sweeps and nothing is dead, which is where a guess should
start. Thresholds sit at 40 to 70 on stats the reference creature reaches
between months 8 and 25 and a generation-2 offspring reaches at arrival, so
learning happens inside the first ladder year and the ratchet reaches it a
year sooner.

Breed access is deliberately not the same as breed stats: `ashvane` (might)
gets the heavy strikes and the heavy ward, `mirefox` (pace, wit) gets both
feints and the counter ward, `loam-strider` (even) gets one of each. The
access experiment holds stats still and swaps these lists, so the lists
have to differ for the row to have anything to find.

Opponents, in `tournaments.json` (version 3): walls (`sty-bullock`,
`clayback-drone`, `slagfoot`, `cairn-warden`, `obsidian-marshal`) list
`plain-blow` plus `set-guard` or `stone-wall` in stance `ward`; flurries
(`reed-harrier`, `gorse-runner`, `stormharrow`) list `plain-blow` and
`flicker` in stance `feint`; snipers (`anvil-kite`, `vellum-adept`,
`silt-oracle`) list `plain-blow` and `mire-step` in stance `feint`; brutes
(`nettle-lancer`) list `plain-blow` and `hammerfall` in stance `strike`;
`bramble-cur` lists `plain-blow` alone in stance `strike`.

No `tuning.json` key is added. `tuning.version` stays 4 unless D19 moves
a value, in which case it becomes 5.

### D18. The golden fixture

`test/fixtures/battle-log-golden.json`: one hand-fixed battle, both sides
given as stat blocks, fatigue, technique ids, and stance, with a seed, and
the narrated log, one event per line. Hand-fixed rather than replayed from
the reference keyword so that a training or shrine tuning change cannot
move it: it moves only when combat does, which is what "a readable diff of
combat changes" asks for. The combatants are chosen so the log exercises
every beat and every outcome at least once (a tired challenger, a ward
raised and blocked, a counter, a glancing hit on a guard wall, a miss), and
the test asserts that coverage as well, so a future edit cannot quietly
narrow what the fixture guards. The fixture is regenerated only by a commit
that says so, like the shrine's origin vectors.

### D19. What to do if an assertion fails

Design assertion 3 first, because a broken ratchet confounds the rest:
read the ten chained rows, then the five single rows, then the eight sweep
rows, on the new content with every threshold and every existing key
frozen. The new keys (technique fields, opponent lists and stances) get one
pass, in this order: any dead corner or dead keyword (a technique that
makes a breed's floor reading lose its floor rank is wrong whatever else it
does), then the ratchet rows, then the rank-A range (the likeliest red row:
learned strikes under the reference stance should climb faster on a ladder
that is already soft at E and D), then liveness, then access. If after that
pass any row still fails, the deliverable is the failing snapshot committed
as-is with `passed: false`, a paragraph in README "Current status" naming
the row and its observed value, and a line in this file's Open Questions
naming the lever the author would pull next. CI's harness step is red until
a separate, human-directed change. The levers, in the order the author
would reach for them: exertion (Open Question 8) if `strike` sweeps; a
`counter` on `set-guard` if `ward` is dead; opponent lists if the rank-A
range breaks; thresholds if the access row fails because nothing is learned
in time.

## Risks / Trade-offs

- [The rank-A range breaks] → Expected to be the likeliest red row: the
  reference stance uses learned strikes and the E and D brackets are soft.
  Handled by D19's pass on opponent lists, which are new keys; if it still
  fails, the finding is about the ladder's height and roadmap item 7 already
  owns it.
- [A chained row fails] → That is the assertion the request asked for, and
  the diff says which one. Longer brackets cost more fatigue, and a creature
  that wins more competes more; ADR 0009's control disposition is what tells
  a ratchet regression from a calendar artefact, and it is read first.
- [Strike sweeps because the reference stance and the canonical order both
  favour it] → The liveness row is read on the stance policies, not the
  reference, and the canonical order only decides ties and fallbacks. If it
  still sweeps, exertion is the named lever.
- [Ward stance stalls] → It cannot: a held ward is skipped by selection, so
  the stance alternates ward and attack, and the stall rule already hands a
  no-action battle to the opponent.
- [Harness cost] → Selection runs per action over at most a handful of
  techniques; the sweep gains three policies (12,000 lifecycles) and the
  access cells (about a thousand). Estimate four seconds on fourteen.
  Measured in task 9.5; `--keywords` is the knob.
- [The golden fixture rots into noise] → It moves only on combat changes by
  construction (hand-fixed inputs), and the coverage assertion stops it from
  being narrowed. A commit that regenerates it must say so.
- [Random action sequences rarely learn] → The arbitrary emits at most 200
  actions and thresholds sit at 40 to 70, so the append-only property is
  exercised mostly on innate lists. The learning scenarios are unit tests on
  crafted states, and the dead-farm arbitrary (a `balanced` run to death)
  arrives with learned techniques for the properties that need them.
- [Two unarchived changes] → `shrine` must archive before this applies (its
  MODIFIED text is what this change modifies); `tooling-gates` touches
  nothing here. Task 0.1.

## Open Questions

Modelling decisions the request did not make. The spec takes the
provisional answer marked with an arrow so it is testable; each is cheap to
change before implementation and would change the spec if changed.

1. **Stance in state or on the action.** → A payload on `enter_tournament`
   (D6). Alternative: `set_stance(class)` writing `creature.stance`, a
   seventh action, which would let the CLI and a future client show "how it
   fights" outside a meet.
2. **What the reference policies fight in.** → `strike`, the innate class
   (D6), so `stance:strike` is `balanced`. Alternatives: the class of the
   most recently learned technique; the class of the highest-power known
   technique; a required payload with no reference stance and three
   reference cadences × three stances in single mode (nine policies).
3. **Logs derived or stored.** → Derived by `narrateBattle` and
   `narrateTournament`, never in `State` (D10, ADR 0011). Alternative: the
   ledger's tournament result carries `rounds: BattleLog[]`, which makes the
   web client's job trivial and the harness pay for a log it never reads.
4. **Selection rule.** → Stance first, canonical order after, ward skipped
   while held, highest power then earliest known (D7). Alternatives: a full
   class permutation as the payload; selection against the opponent's block
   (expected damage per tempo), which makes the stance advice rather than an
   order.
5. **A cap on known techniques.** → None. Alternative: `techniques.slots`
   in tuning with a replacement rule, which would give learning an
   opportunity cost the harness has no row for yet.
6. **Wards and the draw.** → A ward consumes and ignores one draw (D9).
   Alternatives: wards draw nothing (draws equal attacks, not actions); a
   ward rolled against its own `accuracy` that can fumble.
7. **Counter as a reaction or as an impact.** → A second `reaction` beat,
   `held` then `countered` (D11). Alternative: the counter as an `impact` by
   the defender naming the ward, followed by the attacker's `staggered`.
8. **Exertion.** → Not built. The `fatigue` beat means "arrived tired". If
   `strike` sweeps, the first lever is per-technique `exertion` accumulating
   within a battle against a `battle.exertion` threshold and multiplier,
   which would give the `fatigue` beat a mid-battle meaning and heavy
   techniques a cost the tempo axis does not charge.
9. **Inherited techniques.** → None: offspring inherit surplus, coaches
   teach nothing (generational-ratchet delta). Alternative: an offspring
   keeps its parent's learned list, or a coach's techniques are learnable
   at a lower threshold, either of which is a ratchet lever with its own
   bound to state.
10. **Three classes.** → `strike`, `feint`, `ward`, fixed in the schema
    (D3). Alternatives: classes as content; a fourth class (a stat-draining
    or tempo-stealing move) once the triangle is measured.
11. **The population for assertion 1.** → The sweep's sampled keywords, so
    "no class sweeps" is a claim about creatures in general (D13).
    Alternative: the reference creature alone in single mode, where one
    class is almost certainly best and the row would fail for the right
    reason on the wrong population.
12. **The method for assertion 2.** → Centre readings with the breed field
    swapped, assembled by the harness (D13). Alternatives: compare each
    breed's own sampled keywords under own versus swapped access (noisier,
    and stats are not held still); a sim entry point that seats a caller's
    origin (rejected outright: the shrine is the only door).
13. **Thresholds.** → Liveness 0.1, access effect size 0.33 (D16).
    Alternatives: liveness 0.15 or 0.2 (the drill contrarian share is 0.29
    against 0.2, so 0.1 leaves room for a three-way race); a pair share for
    access rather than a per-breed minimum.
14. **Opponent styles.** → Every opponent lists techniques and a stance
    (D12). Alternative: opponents keep to the innate strike, which makes
    `ward` dominant by construction and would fail assertion 1 for a reason
    the classes cannot fix.
15. **The golden battle.** → Hand-fixed inputs (D18). Alternative: the
    reference keyword's first rank-B meet replayed from the action log,
    which pins more of the game and moves on every tuning change.
16. **Narrated logs in the CLI.** → In `--json` only; text prints no beat
    (headless-cli delta). Alternatives: a `--narrate` text mode (a
    renderer by another name); nothing in the CLI, leaving the golden test
    as the only reader.
17. **`--policy stance:<class>` on the CLI.** → Not exposed, as
    `focus:<drill>` is not. Alternative: expose both so a per-keyword sweep
    row can be reproduced by hand.
18. **ADR 0011.** → Proposed: "The sim narrates, the renderer paces", in
    its own commit with the AGENTS.md rows before any code (task 0.2).
    Strike it if the battle-event-log spec is enough of a record.
19. **`BattleLog.version`.** → Stays 1 (D11). Alternative: 2, to mark that
    the shape gained `winner`, at the cost of a version-1 that was never
    emitted.
20. **Archive `shrine` first.** → The deltas here modify requirements that
    exist only inside that change. Archive it (or run `opsx:sync`) before
    applying this one; task 0.1 says so.
21. **The two rows that still fail after the pass** (added at
    implementation, per D19). Twenty-one of the twenty-three assertions pass
    on the committed content; these do not, and the snapshots are committed as
    they are:
    - `no-dominant-technique-class`, observed 0 against 100, and
      `technique-access-differentiates-breeds`, observed 2 against 330. The
      first telling of this blamed the climb order for saturating, and that
      was the symptom. The cause is `p50RoundsFought`, a field this change
      added to the sweep snapshot so it could not be missed again: it reads
      **14**, over a life of 64 months. A creature enters meets in months 1,
      2, 3, 7, 11 and 15, plateaus at rank C, and its purse -- 100 to start
      against a 50 entry fee it pays win or lose -- is empty by month 19.
      `enter_tournament` is inapplicable for the remaining 45 months, so it
      learns all four of its non-innate techniques *after its last fight*.
      Every creature in the population fights its whole career throwing only
      `plain-blow`. No stance can differ from another and no access can matter:
      the rows are correct, and the game does not let a creature reach what
      they measure. → **The lever is the economy, then the ladder.** The trap
      is in `meetThisMonth`, which only ever enters a meet at the creature's
      own rank; letting a broke creature drop a rank to earn was tried, and
      the creature then competes for life and reaches rank A around month 36
      with a full list. It also takes `balanced-reaches-rank-a` to 1.000,
      because with a working economy the purse turns out to have been the
      whole of the game's difficulty and the bracket none of it. Restoring the
      design's claims from there is a re-tune of the ladder against the
      creature's growth curve, with the rank A range and the train/rest
      trade-off moving together. That is a balance project of its own.
    - Both rows are read on `roundWins` rather than the climb order, decided
      here rather than in the original design: a stance decides how a creature
      fights the bracket it is in, not what it becomes, and a pinned rank
      reads the same climb order for every stance forever -- all nine access
      cells read exactly 188. `climbOrder` is still reported beside it and the
      drill and cadence races still read it (ADR 0012).
22. **`ratchet-does-not-regress` was the calendar, and is fixed** (added at
    implementation). It read -19 against a slack of -10. Nothing about the
    ratchet had regressed: every farm in the chained sample opened in month 0,
    a creature outlives the year by about four months, and so arrival phase
    was perfectly correlated with generation index. `always-coach` read 517,
    724, 736, 717, 729, 736, 717, 730, 736 -- a period-3 cycle, not a curve.
    Spreading the sample across the calendar decorrelates the two; the same
    run reads 515, 730, 736, 737, 736, 736, 737, 737, 736, the worst
    regression is -2, and all ten chained rows pass. No threshold and no
    tuning key moved. ADR 0012 has it.

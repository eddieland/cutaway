## Context

The raising loop and the tournament ladder are in and green. `State` is one
creature plus a purse, a month counter, an RNG, and a ledger; `reduce` has
five actions; death is absorbing in the strongest sense (every action is the
identity at lifespan 0); the harness runs 5000 single lifecycles per policy
and scores them on peak rank first, stat total second. `systems/coaching.ts`
and `systems/combine.ts` are empty placeholders with a doc comment.

Numbers that shape this design, read off the committed snapshot: `balanced`
lives exactly 72 months (natural decay only), ends around 554 total stats
(about 92 per stat from a base of 150), is rank C by month 2, rank B at
month 11 or 15, and reaches rank A in 17% of runs at month 16 or 20. The
calendar's floor on the climb is rank A at age 4 (E meet in month-of-year
1, D in 2, C in 3, B in 4; promotion is by winning at your own rank, so
winning the B meet is what makes you A). So a ratchet has three things it
can move: the share of runs reaching A, the age at which they do (20 down
to 4), and the stat total (554 up to a cap of 5994).

Constraints: no numeric literal in `src/sim` other than -1, 0, 1, 2; no
floats; integer intermediates below 2^53; the harness stays a CI step;
`docs/design.md` says nothing about coaching or combining yet, so every
feel decision here is provisional. See proposal.md for motivation and the
four spec files for behavior.

## Goals / Non-Goals

**Goals:**

- The smallest state and action surface that makes "run N+1 is better than
  run N" a measurable, replayable statement.
- Every bound that keeps the ratchet finite is structural (content
  validation, caps, a fraction strictly below 1), then asserted anyway.
- The harness can distinguish "decelerating" from "clamped" and
  "coaching is live" from "coaching is a rounding error".
- Every modeling decision this feature forces is stated here or listed
  under Open Questions. Nothing is decided silently.

**Non-Goals:**

- Any tuning value being right. The shipped guesses are chosen so the
  paper arithmetic in D12 clears every assertion with room; the harness
  will find what the arithmetic misses.
- A second parent from a stock of retired creatures (D3 says why not).
- Coaches doing anything but multiplying training gains.
- Retiring a living creature, coach tenure, coach upkeep, inherited
  affinity or lifespan. Each is a lever named in Open Questions for the
  case where the harness says the ratchet is unsatisfying.

## Decisions

### D1. Actions and the state slices they touch

| Action | Payload | Writes |
| --- | --- | --- |
| `succeed` | `legacy: 'coach' \| 'offspring' \| 'none'`, `breed: BreedId`, `replace?: number` | `creature` (whole slice), `generation`, `coaches` (legacy `coach` only) |
| `train` | unchanged | unchanged; reads `coaches` |

New state: `generation: number` and `coaches: readonly Coach[]` at the top
level of `State`, where `Coach = { breed: string, stats: Stats }`.
`STATE_VERSION` becomes 3. Nothing else moves. `succeed` leaves `month`,
`money`, `rng`, and `ledger` alone; the ledger is already clear because the
only writer of lifespan 0 is `advance_month`, whose last step clears it.

Alternatives considered: `creature: Creature | null` with separate `retire`
and `adopt` actions (rejected: every system, policy, the CLI, and four
property tests assume a creature is present, and the empty-farm state has
no behavior of its own); a `born` month on the creature (rejected: the
harness and CLI already observe promotion months between reductions and can
observe arrival the same way).

### D2. System ownership

| Module | Owns |
| --- | --- |
| `systems/coaching.ts` | `coachBonus(coaches, tuning) -> Stats` (the per-stat `B[s]`), `contribution(coach, tuning) -> Stats`, `withCoach(coaches, coach, replace?, tuning)`. |
| `systems/combine.ts` | `offspringStats(parent, parentBreed, breed, tuning) -> Stats`. |
| `systems/training.ts` | Gains the coach term in the numerator. Still the only place the gain formula lives. |
| `state.ts` | `Coach`, `generation`, `newborn(breed, content) -> Creature` shared by `initialState` and `succeed`. |
| `actions.ts` | `succeed` applicability (dead, breed known, roster and `replace` rules). |
| `reduce.ts` | Dispatch; `succeed` builds the successor from `newborn` plus `offspringStats`, and the roster from `withCoach`. |
| `systems/aging.ts` | Unchanged. Still the only writer of `lifespan`. |

`coachBonus` is exported from `src/sim/index.ts` so the disposition
policies and the CLI read the same number the trainer does.

### D3. One parent, and it is the retiring creature

The request says "combine two creatures to produce offspring". The two here
are the dead creature and a fresh shrine creature of the named breed: the
offspring is a newborn of that breed carrying `combine.inheritance` of the
parent's trained surplus. The dead creature is consumed (it does not also
join the roster).

The alternative, a stock of two retired creatures averaged into an
offspring, was worked through and rejected on structure, not taste. With
one creature alive at a time and each retiree going to exactly one place,
the first offspring needs two retirees in stock, and the generation that
supplies the second one is raised with nothing new (same coaches, fresh
stats). Assertion 1 demands improvement at every one of the first five
increments, and under a two-retiree stock no disposition sequence can
deliver that: coach, coach, stock, stock has a flat generation 3; coach,
stock, stock has a flat generation 2. Making the retiree one parent and the
newborn the other removes the flat generation entirely: every succession
can improve the next creature, by coaching or by inheritance, and the two
are exclusive, which is what keeps the choice a choice. Breed choice at
`succeed` is where the shrine will plug in later (ADR 0007); today it is a
payload.

### D4. Succession is an action on a dead creature, and invariant 6 says so

Invariant 6 currently reads "every action is the identity" at lifespan 0.
A farm that outlives its creature cannot satisfy that literally, so this
change restates it per creature: everything but `succeed` is the identity,
and `succeed` replaces without reviving. ADR 0008 ("The farm outlives the
creature") records the decision and lands in its own commit with the
AGENTS.md wording, before any code (task 0.2), following the boundary-rule
convention.

Alternatives: retire only while alive, so death remains a total dead end
and a farm whose creature dies unretired is stuck forever (keeps the
invariant's letter; the harness policy would retire at lifespan 1 and
measure the same numbers; a human who mistimes it loses the farm, which is
a feel question `docs/design.md` has not answered); or allow `succeed` both
alive and dead (a second decision, "when", that nothing in this change
measures). The dead-only rule is the least machinery and matches the README
("when a creature ages out"). Open Question 1.

### D5. The coach bonus

Each coach contributes per stat from its own stats at death,
`min(perStatCap, floor(stat × perPoint / scale))`, summed across the roster
and capped at `totalCap`. Deriving from stats rather than rank gives a coach
a profile (a might-heavy retiree is a might coach), which is the only
texture two slots can have. Contributions are recomputed from the stored
stats on every `train` rather than cached in state, so the state carries
facts, not derived numbers.

The term enters the gain as `floor((N + floor(N / scale) × B) / scale^4)`.
Multiplying the five-factor numerator `N` (at most about 3.5 × 10^13 at
the shipped drills) by `scale + B` (at most 2000) would overflow 2^53;
dividing `N` by `scale` first drops less than one part in 10^10 and keeps
the worst case near 7 × 10^13. With `B = 0` the expression is the old
formula bit for bit, so the single-lifecycle snapshot does not move. The
double floor is specified as such.

Alternative considered: `B[s] = max` over coaches rather than sum, so a
second coach only adds where it beats the first (rejected for now: it makes
slots a diversity mechanic rather than a resource, which is a different
claim; Open Question 3 keeps it as the first lever if coaching proves too
strong or too flat).

### D6. Inheritance and why the fraction is validated

`offspring[s] = base_breed[s] + floor(surplus[s] × inheritance / scale)`
with `surplus` taken over the parent's own breed base and clamped at 0.
Along a chain of offspring the surplus obeys `s_n = f × s_{n−1} + G`, where
`G` is one lifetime of training, so it converges to `G / (1 − f)` if and
only if `f < 1`. Content validation rejects `inheritance >= scale` for the
same reason it rejects a prize above `boundPerMonth`: the bound should hold
by construction before the harness asserts it. The stat cap is a second,
independent bound, and the harness's cap-hit assertion (D8) exists to prove
the first one did the work.

Cross-breed offspring take the new breed's base, lifespan, weight, and
affinity, and inherit the parent's surplus measured against the parent's
base. Same-breed is the common case; cross-breed costs nothing and gives the
shrine something to hash to later. No RNG draw: inheritance is exact, so a
succession is replayable without touching the RNG stream.

### D7. What the chained harness measures

Three per-creature measures, in this order of authority:

1. **Climb order**: peak rank, then age at which the peak was first held.
   This is the request's "higher peak rank in fewer months" as a single
   total order, computed as one integer key `rank × (L + 1) − age` where
   `L` is the longest breed lifespan in content, so the existing Cliff's
   delta applies unchanged. It is the primary measure for assertion 1.
2. **Final stat total**: the only measure with headroom across nine
   generations (554 of 5994) and the only one continuous enough to
   express a shape, so assertion 2 and assertion 3 are stated on it.
3. **Perfect-climb share**: the fraction of a generation that held rank A
   at the calendar's floor age. Once a generation is at the floor the
   climb order cannot improve, and assertion 1's ceiling clause switches
   from "improve" to "hold".

Two thresholds gate a stat-total comparison: Cliff's delta at `τ = 0.33`
and a median lead of `λ = 25` points. The second exists because stat
totals have a standard deviation near 15 points, so a 10-point shift is
already a medium Cliff's delta; without `λ` the crossing assertion would
pass on a rounding difference.

### D8. The deceleration shape

Asserted on medians, per ratcheting disposition, over a nine-generation
chain split into two four-generation halves: the second half gains at most
`ρ = 0.5` of the first half plus `ε = 10` points; no generation regresses
by more than `ε`; and in no generation do more than `κ = 5%` of creatures
have a stat at the cap.

A per-increment geometric check (`Δ_{g+1} ≤ ρ Δ_g + ε`) was considered and
rejected because the shipped model violates it by construction at
generation 2 under `coach-then-combine`: the first increment is one coach
(about 0.6 G), the second is the first inheritance of a coached creature
(about 0.5 × 1.6 G = 0.8 G), and only from generation 3 do increments
halve. That is a front-loaded ramp, not compounding. Halves absorb the
ramp; a curve that compounds at any rate above 1.19 per generation still
fails the half test over four generations, and a curve that only turns up
late has four generations to show it. Under the same model always-combine
gives increments 0.5 G, 0.25 G, 0.125 G and the half ratio is about 0.06;
coach-then-combine gives an early gain near 2 G and a late gain near 0.2 G.

The cap-hit bound is the strictness the request asked for: it is the
difference between "the design decelerates" and "the clamp caught it".

### D9. Disposition policies

Policies are literal-allowed code, so the replacement rule lives there.
`always-coach` replaces the coach with the lowest summed contribution
(via the exported `coachBonus`), which is the only replacement rule that
does not need a memory. `coach-then-combine` seats one coach and then
combines forever, rather than filling both slots first, because with equal
profiles and a binding `totalCap` the second coach is a flat generation,
and a flat generation inside the first six is exactly what assertion 1
forbids. The two-slot roster is exercised by `always-coach`. `no-ratchet`
is the control: it proves the generation index alone moves nothing, and it
will drift the day lifetimes stop dividing the calendar year, which is a
confound worth failing on. Chained policies are ordinary `Policy` values,
so `runLifecycle`, the CLI, and the tests compose them the same way.

### D10. Harness plumbing

`src/harness/generations.ts` owns the chained run
(`runFarm(policy, seed, content, generations) -> GenerationResult[]`), the
climb key, and the perfect-climb walk over the calendar. `index.ts` gains
`--mode`, `--chain-runs`, `--generations`, writes the second file under
`snapshots/generations/`, and exits non-zero on any failure across both
files. The single snapshot keeps `version` 2 and its format; only
`tuningVersion` moves.

Cost: 4 dispositions × 2000 farms × 9 creatures × 72 months is about
5 × 10^6 months against 10^6 today, so roughly ten seconds where the
single mode takes two. Measured in task 9.1; if it passes twenty seconds
the default `--chain-runs` drops before `worker_threads` is considered.

### D11. Where thresholds live

As in the two prior changes: the AGENTS.md balance targets table is the
source of truth and `src/harness/targets.ts` mirrors it. New rows and
constants:

| Row | Constant | Value |
| --- | --- | --- |
| Run N+1 speedup over run N (Cliff's delta, climb order, coach-then-combine) | `RATCHET_EFFECT_SIZE` | 330 |
| Ratchet generations (assertion 1 covers generations 0 to G−1) | `RATCHET_GENERATIONS` | 6 |
| Ratchet ceiling share (perfect-climb share at which "improve" becomes "hold") | `RATCHET_CEILING_SHARE` | 900 |
| Ratchet minimum lead (final stat total, median, points) | `RATCHET_MIN_LEAD` | 25 |
| Ratchet decay, second half over first half (final stat total) | `RATCHET_DECAY_HALF` | 500 |
| Ratchet slack (points) | `RATCHET_SLACK` | 10 |
| Ratchet cap-hit fraction, any generation | `RATCHET_CAP_HIT_MAX` | 50 |

`RATCHET_EFFECT_SIZE` equals `TRADE_OFF_EFFECT_SIZE` today and is a
separate constant so the two can move apart. The chained defaults (2000
farms, 9 generations) are harness defaults like `DEFAULT_RUNS`, not
targets.

### D12. Tuning guesses and the arithmetic behind them

```json
{
  "coach":   { "slots": 2, "perPoint": 7000, "perStatCap": 600, "totalCap": 600 },
  "combine": { "inheritance": 500 }
}
```

`tuning.version` becomes 3. Against the snapshot (base 150, one lifetime of
training `G ≈ 404`, 92 per stat at death): one gen-0 coach contributes
92 × 7 = 644 per stat, capped to 600, so the first coached creature trains
at 1.6× and ends near 796. An offspring of a gen-0 creature inherits 202
and ends near 756. So at generation 1 coaching leads by about 40 points
(clears `λ`); at generation 2 always-coach is flat (the second coach is
capped away) while always-combine reaches about 857, and combining leads
from there to an asymptote near 958. `coach-then-combine` heads for
150 + 646 / 0.5 ≈ 1440, about 240 per stat, far from the 999 cap, with
increments 242, 323, 161, 81, 40, 20, 10, 5: early gain about 807, late
about 75. A generation-2 offspring starts near 470 total, which is above
the month-3 C meet's opponents and level with the month-4 B meet's, so the
climb should reach the calendar floor by generation 2 or 3 and the ceiling
clause should carry generations 4 and 5.

`perStatCap = totalCap` is deliberate for the first run: it makes the
second slot a diversity slot and keeps the coach ramp to one step, which is
the shape D8 wants. It is also the first knob to loosen if the harness says
coaching is a rounding error.

### D13. What to do if an assertion fails

The new keys (`coach.*`, `combine.*`) get one pass, with every existing key
frozen and every threshold in D11 frozen. Order: first the money bound and
the control (both should pass untouched; if not, the finding is about the
harness, fix that); then assertion 2 (deceleration and cap-hit) since a
compounding ratchet invalidates the others; then assertion 1; then
assertion 3. If, after that pass, any assertion still fails, the deliverable
is the failing snapshot committed as-is with `passed: false`, a paragraph in
README "Current status" naming the assertion and the observed value, and a
line in this file's Open Questions saying which lever the author would pull
next and why. CI's harness step is red until a separate, human-directed
change. That is the finding the request asked for, and it is worth more than
a passing snapshot produced by moving a threshold.

## Risks / Trade-offs

- [The ladder stops biting] → An offspring that starts at 470 total beats
  every opponent in content; by generation 3 every creature is rank A at
  age 4 and rank carries no information. This is expected and is a finding
  about the ladder's height, not about the ratchet. The snapshot's
  perfect-climb share makes it legible; a taller ladder is content work
  for a later change.
- [Assertion 1 is carried by the ceiling clause too early] → If the floor
  is hit at generation 2, three of five increments are "hold" checks. The
  secondary stat-total assertion still demands real gains at every one of
  them, so the ratchet cannot pass on the clause alone.
- [Coaching is knife-edge against combining] → Both scale with the same
  quantity (the retiree's trained surplus), so which leads at generation 1
  is a comparison of `perPoint` against `inheritance`. D12 sets it so
  coaching leads first and saturates; if the harness disagrees, D13's one
  pass moves those two keys and no others.
- [Money becomes a hidden ratchet] → The purse persists, so later creatures
  never miss a meet for want of a fee. Reported per generation as
  `finalMoney`; if it turns out to matter, "reset the purse at succession"
  is a one-line change (Open Question 9).
- [Chained mode lengthens CI] → Estimated ten seconds. Measured before
  anything else changes; `--chain-runs` is the knob.
- [Random action sequences never reach a succession] → A fresh creature
  needs at least 216 actions to die and the arbitrary emits at most 200.
  The property tests that need a succession start from a dead-farm
  arbitrary (a policy-driven farm at death, from a seed) and append random
  suffixes; the existing tests keep their fresh start.
- [`coach-then-combine` is a script, and a script is a strategy] → Assertion
  3 does not claim there is no best script; it claims each pure option is
  live somewhere and that using both beats either. That is what "both live
  at different points" means in the request, stated so it can fail.

## Open Questions

Modeling decisions the request did not make. The spec takes the provisional
answer marked with an arrow so it is testable; each is cheap to change
before implementation and would change the spec if changed.

1. **Retire dead or retire alive.** → `succeed` applies only at lifespan
   0, and invariant 6 is restated with ADR 0008 (D4). Alternatives: retire
   only while alive so death stays a total dead end (invariant untouched;
   an unretired death strands the farm); or allow both.
2. **The second parent.** → The dead creature and a shrine newborn of the
   named breed (D3). Alternative: a two-entry stock of retirees averaged
   into an offspring. Rejected because it forces a flat generation inside
   the first six, which assertion 1 forbids; say so if you would rather
   soften assertion 1 than drop the stock.
3. **Coach bonus formula.** → Sum of per-coach contributions, capped per
   coach and in total, derived from stats (D5). Alternatives: `max` over
   coaches per stat (slots become a diversity mechanic); a bonus by rank
   rather than stats (no profile); a per-coach flat bonus (no reason to
   prefer one retiree over another).
4. **One action or three.** → One `succeed(legacy, breed, replace?)`.
   Alternative: `retire_coach`, `combine`, `release` as separate verbs,
   which reads closer to the request's wording and makes the exhaustive
   switch three cases longer.
5. **Primary measure for assertion 1.** → The climb order with the ceiling
   clause, stat total as a gated secondary (D7). Alternatives: age at rank A
   alone (ignores rank below A, which matters only at generation 0); stat
   total alone (no ceiling problem, but not what the request asked for).
6. **Deceleration test.** → Two halves at ratio 0.5, slack 10, no
   regression, cap-hit at most 5%, over nine generations (D8). Alternatives:
   per-increment geometric decay (fails the coach-then-combine ramp by
   construction); a fitted asymptote (floats, and a snapshot that reads as
   a model rather than as data).
7. **Chained defaults.** → 2000 farms, 9 generations, `balanced` only.
   Alternatives: 5000 farms for symmetry with the single snapshot (about
   25 seconds); also chain `train-heavy`, whose 42-month lifetime shifts
   the calendar phase every generation and would need the control to be
   read per policy.
8. **Succession and the month.** → The successor arrives in the month the
   old creature died in, with a clean ledger, and no month passes (D1).
   Alternative: succession costs a month (an `advance_month` inside it),
   which would make the CLI's month lines and the money bound slightly
   less obvious for no measured gain.
9. **Money across creatures.** → The purse persists. Alternative: reset to
   `money.initial` at succession so each creature's money is its own
   score; the bound would then be stated per generation.
10. **Inheritance jitter.** → None. Alternative: one RNG draw at
    `succeed`, which adds variance to every generation-to-generation delta
    and buys nothing the harness measures.
11. **Invariant 7.** → Proposed as "the ratchet is bounded" with the two
    property-tested bounds. Strike task 0.3 to keep the list at six.
12. **Coach tenure, upkeep, inherited affinity, inherited lifespan.** →
    None of them. Each is a lever for the case where assertion 3 fails
    because one option dominates: tenure or upkeep weaken coaching late,
    inherited affinity strengthens combining late, an inherited lifespan
    penalty weakens it. Named here so D13's finding can point at one.
13. **What a failing harness means for CI.** → Red until a human-directed
    change (D13), as the tournament-ladder change decided for its own
    assertion 2. Alternative: mark the failing chained assertions as
    reported-not-asserted in the table so CI stays green and the finding
    lives only in the snapshot and README.
14. **Archive `tournament-ladder` first.** → The deltas here modify
    requirements that exist only inside that change. Archive it (or run
    `opsx:sync`) before applying this one; task 0.1 says so.
15. **What to do about the farm clock in the cadence.** → Open. This is the
    finding, and the lever the author would pull next. `control-is-flat`
    fails at 17 points against a slack of 10, and `ratchet-climbs` (-835)
    and `ratchet-does-not-regress` (-56) fail behind it. One cause:
    `src/policies/cadence.ts` phases the drill rotation and the rest cadence
    off `state.month`, which was the creature's age until this change and is
    now the farm's clock, so generation 1 starts on the fourth drill rather
    than the first. D13's one tuning pass cannot reach it -- the control
    neither coaches nor combines, so `coach.*` and `combine.*` do not touch
    it; loosening the caps was tried and cost
    `combining-leads-somewhere` without fixing anything.

    The lever: phase the cadence off the creature's own arrival. Nothing in
    the state says when that was, and D1 rejected a `born` month on the
    creature -- on the grounds that the harness and CLI can observe arrival
    between reductions, which they can, and which a memoryless policy cannot.
    So the next change either revisits D1 (a farm-level `arrival` month,
    zero for generation 0, which leaves `snapshots/raising-loop.json`
    byte-identical) or drops the "no memory" clause for chained policies.
    The second half of the confound survives either fix: a creature that
    climbs higher competes more, dies sooner, and lands its successor out of
    phase with the calendar, so the climb order compares ages against a
    floor that moved. Measuring the climb as age *relative to the
    perfect-climb age* rather than as raw age would absorb that, and is a
    change to `climbKey` and to the chained-runs requirement, not to tuning.

## Context

The raising loop is in and green: `reduce(state, action, content)`, four
actions, a ledger with one regimen slot per month, one RNG draw per `train`,
integer math throughout, three cadence policies, a harness that scores
lifetime and final stat total with Cliff's delta. `tournaments.json` is an
empty array; `systems/battle.ts` holds the unused `BattleEvent` types. See
proposal.md for motivation and the five spec files for behavior.

Constraints that shape this design: no numeric literal in `src/sim` other
than -1, 0, 1, 2; no floats; the harness must stay a few seconds at 5000
runs per policy; and `docs/design.md` says nothing yet about tournaments,
so every feel decision below is provisional.

## Goals / Non-Goals

**Goals:**

- Each of the six stats has exactly one job in a battle, so a lopsided build
  has a legible strength and a legible hole.
- Peak rank is a pure function of the run and is reproducible from the CLI.
- The battle formula is cheap: work proportional to actions, not ticks.
- Every modeling decision this feature forces is stated here or listed
  under Open Questions.

**Non-Goals:**

- Emitting `BattleLog`. The resolver returns `{ winner, rng }`. The log
  stub stays a type.
- Opponents with fatigue, growth, or memory. An opponent is a stat block.
- A rank system richer than a five-step ladder. No points, no demotion.
- Any economy beyond fee-in, prize-out. Food stays free.

## Decisions

### D1. Actions and the state slices they touch

| Action | Payload | Writes |
| --- | --- | --- |
| `enter_tournament` | `tournament: TournamentId` | `money`, `creature.rank`, `creature.fatigue`, `creature.stress`, `rng`, `ledger.regimen`, `ledger.tournament` |
| `advance_month` | none (unchanged) | as before, plus `ledger.tournament` reset |

New state: `money: number` at the top level of `State` (it belongs to the
farm, not the creature); `creature.rank: RankId`; `ledger.regimen` gains
`'compete'`; `ledger.tournament: { id, roundsWon, won } | null`. Nothing
else moves. `STATE_VERSION` becomes 2.

Alternative considered: a persistent `record` slice (wins, losses,
promotion months) in state. Rejected: peak rank is already the final rank
because rank never decreases, and promotion months are observable by whoever
drives the loop (harness, CLI). The ledger carries the month's result so the
CLI can print it; `advance_month` clears it.

### D2. System ownership

| Module | Owns |
| --- | --- |
| `systems/battle.ts` | `resolveBattle(challenger, opponent, tuning, rng) -> { winner, rng }`: effective stats, derived values, tempo order, hit roll, damage, end conditions. The unused log types stay in this file. |
| `systems/tournament.ts` | `runTournament(state, tournament, content) -> State`: fee, effective-stat snapshot, round loop calling `resolveBattle`, meter costs, prize, promotion, ledger result. |
| `actions.ts` | `enter_tournament` applicability (month, rank, fee, slot, id). |
| `reduce.ts` | Dispatch; `advance_month` clears `ledger.tournament`. |
| `systems/aging.ts` | Unchanged. Still the only writer of `lifespan`. |

Ranks live in `src/content/schema/rank.ts` as `RANK_IDS = ['E','D','C','B','A']`
with `rankIndex` and `nextRank` helpers, mirroring how `STAT_IDS` works. The
sim compares ranks by index and never writes a rank letter down.

### D3. Entering a tournament spends the regimen slot

A tournament month is a month not spent training or resting. Alternatives:
a separate ledger slot (then a policy can train and compete in the same
month and the tournament is nearly free), or action points. The regimen
slot keeps every month the same shape, makes "how many months did you give
up to compete" part of the trade-off, and needs no new ledger concept beyond
`'compete'`. Open Question 1.

### D4. The battle model

Six stats, one job each:

| Stat | Job |
| --- | --- |
| `might` | damage dealt |
| `guard` | damage taken (subtracted, weighted) |
| `pace` | how often you act (tempo) |
| `wit` | hit chance |
| `poise` | evasion (opponent's hit chance) |
| `grit` | hit points |

Tempo: each side accumulates effective pace per tick and acts when it
crosses `battle.tempo.threshold`. This makes pace continuous rather than a
"who goes first" coin flip, and it is integer-only. The implementation
advances straight to the next tick on which somebody is ready
(`ceil((threshold − tempo) / pace)` for each side, take the minimum), so
cost is proportional to actions, capped by `battle.maxActions`. Pace 0 never
acts; content validation requires positive pace on opponents, and the
`maxActions` stall rule covers a creature with pace 0.

Hit roll: one draw in `[0, scale − 1]` per action, hit iff draw < chance.
Drawing even at the clamped maximum keeps the draw count equal to the
action count, which is what makes "RNG advanced by N" a testable statement.

Damage: `max(min, (might × mightWeight − guard × guardWeight) / scale)`.
Linear with a floor, so a guard wall is beatable slowly but never immune.

Stall: cross-multiplied hit-point fractions, tie to the opponent. The house
wins ties so a two-pace-0 stall is a loss, not a free promotion.

Alternatives considered: a single weighted power score with one draw
(rejected: that is a stat sum with different weights, the thing this change
exists to replace); a full attack/defend/rest choice per beat (rejected:
that is techniques, out of scope).

### D5. Fatigue matters in the ring

Effective stats are penalized at or above `battle.fatiguePenalty.threshold`
by `battle.fatiguePenalty.multiplier`, separate keys from the training
penalty so the two can be tuned apart. This is what gives assertion 2 teeth:
train-heavy arrives strong and tired, rest-heavy weak and fresh. Without it
rank would be a monotone function of stats and the assertion would be a
restatement of the stat-total one. Open Question 2.

### D6. Entry, promotion, and the ceiling

Entry needs rank at or above the tournament's rank. Promotion needs a win at
exactly your rank. Winning below your rank pays only. Rank A wins pay only.
Alternatives: entry only at your own rank (simpler, but then money farming
is impossible and the policies' "enter at own rank" rule would be the only
legal move, which hides a future design axis); entry one rank up as a
challenge (rejected, that is a second promotion path). Open Question 3.

Policies enter only at their own rank, and only the first such tournament
in content order in a given month. Cadence phase counts non-tournament
months so a tournament does not steal a rest.

### D7. Money and invariant 4

`money.initial` and `money.boundPerMonth` in tuning. The bound is
structural: at most one tournament per month (regimen slot) and every prize
at most `boundPerMonth` (content cross-check), so
`money ≤ initial + month × boundPerMonth` holds by construction. It is
asserted three ways anyway: a fast-check property in `test/`, a harness
assertion over every run, and the AGENTS.md invariant text gains the curve.
Money never goes negative because entry is inapplicable without the fee.
Food remains free (Open Question 4).

### D8. Harness metrics and the rescored assertion

`RunResult` gains `peakRank` (ordinal), `promotionMonth: Record<rank, number | null>`
for D through A, and `finalMoney`. `runLifecycle` observes rank changes
between reductions to fill `promotionMonth`. The snapshot bumps to version 2
and keeps its file name so the diff shows what tournaments did to lifetime
and stat totals.

Assertion 2 replaces the stat-total delta as primary and keeps it as
secondary, both at the existing τ = 0.33. Cliff's delta on a five-value
ordinal has many ties; ties count for neither side, so the assertion is
stricter, not looser, and a rank delta of +0.33 means train-heavy strictly
out-ranks rest-heavy in a third more pairs than the reverse.

Assertion 1 is a two-sided range on P(peak = A | balanced), thousandths,
proposed 50 to 400. A one-sided "reachable" bound would pass a ladder every
run climbs; the upper bound is what "not guaranteed" means.

### D9. Where thresholds live

Same as spec 1 (D7 there): `targets.ts` mirrors the AGENTS.md table. New
constants: `RANK_A_REACH_MIN = 50`, `RANK_A_REACH_MAX = 400`.
`TRADE_OFF_EFFECT_SIZE` is reused for the rank delta. Policy rules (enter at
own rank, first in content order) are policy definitions and stay literal in
`src/policies/cadence.ts`.

### D10. Content and tuning guesses

`tournaments.json`: twelve tournaments, one per month of year, so every
month has exactly one and a policy's decision is "is this month mine".
E in months 0, 4, 8; D in 1, 5, 9; C in 2, 6, 10; B in 3, 7; A in 11. Two
opponents each at E and D, three at C, B, and A. Opponent totals roughly
170 (E), 250 (D), 360 (C), 450 (B), 540 (A), placed against the current
snapshot where `balanced` dies around 600 total and `train-heavy` around
455. Each rank has at least one lopsided opponent (a guard wall, a pace
flurry, a wit sniper) so shape matters, not just sum. Fees 0, 20, 50, 100,
200; prizes 40, 100, 200, 400, 800. All original names.

Proposed `tuning.json` additions:

```json
{
  "calendar": { "monthsPerYear": 12 },
  "money": { "initial": 100, "boundPerMonth": 800 },
  "battle": {
    "hp": { "base": 40, "perGrit": 1000 },
    "damage": { "mightWeight": 1000, "guardWeight": 600, "min": 1 },
    "hit": { "base": 750, "perPointLead": 5, "min": 200, "max": 950 },
    "tempo": { "threshold": 100 },
    "maxActions": 60,
    "fatiguePenalty": { "threshold": 60, "multiplier": 700 },
    "cost": { "fatigue": 12, "stress": 8 }
  }
}
```

Sanity at newborn stats (25 each): 65 hp, 10 damage per hit, 75% to hit,
about nine actions to a knockout, well inside `maxActions`. At 90 each:
130 hp, 36 damage, four hits. `tuning.version` becomes 2.

### D11. What to do if assertion 2 fails

The new keys (`battle.*`, `money.*`, opponents, fees, prizes) have never
been tuned, so they get one pass, in this order: first make assertion 1 and
the money bound pass by moving only new keys, with the spec-1 keys frozen;
then read assertion 2. If it fails at that point, the finding is that the
spec-1 tuning does not survive rank scoring. The deliverable is then the
failing snapshot committed as-is, `passed: false` in the file, a paragraph
in README "Current status" saying so, and no change to any spec-1 key.
CI will be red on the harness step until a separate, human-directed tuning
change; that is the correct signal. Tasks 8.2 and 8.3 encode this.

## Corrections made during implementation

Three of D10's guesses did not survive contact with the reducer. All three
are new keys, which is what the D11 tuning pass is allowed to move.

### C1. The calendar is shifted by one month

D10 put the rank E meets on months 0, 4, 8 and the rank A meet on month 11.
Month 0 breaks invariant 4 exactly: the bound is
`money <= money.initial + month * money.boundPerMonth`, and at `month = 0`
that is `money <= money.initial`, so any prize won in a creature's first
month violates it. D7's "holds by construction" argument is off by one at
that boundary. The fix is a rotation, not a redesign: every meet moves one
month later, so month 0 is the rank A meet and the rank E meets fall on
months 1, 5, 9. A newborn is rank E and cannot enter a rank A meet, so no
prize can land before a month has passed, and the bound holds again by
construction. The shape D10 asked for (E, D, C three times a year; B twice;
A once) is unchanged.

### C2. The opponent ladder is much softer

D10 placed opponent totals at 170 / 250 / 360 / 450 / 540 against a
`balanced` creature that dies around 600. That reads a bracket as a stat-sum
comparison, but a bracket is two or three battles swept in one month from one
fatigue snapshot, which is far harder than matching a sum. At D10's values no
policy got past rank C and the rank A assertion read 0. The shipped totals
are 90 / 132 / 191 / 238 / 286, the same blocks and the same lopsided shapes
at roughly 53%. The consequence, visible in the snapshot, is that the rank E
and D brackets are now soft enough that every policy is rank C by month 2;
that is a finding for the next tuning pass, recorded in the README.

### C3. Battle costs are 6 fatigue and 4 stress, not 12 and 8

At D10's costs the ring pushed `train-heavy` over the mistreatment
thresholds for most of its life: it died at month 31 instead of 38 and ended
weaker than `rest-heavy`, which failed the spec-1 stat-total assertion.
Halving the costs restores that assertion (delta +999) without softening the
fatigue penalty inside a battle, which is what assertion 2 rests on.

## Risks / Trade-offs

- [Tournaments change lifetime, so the spec-1 lifetime delta may move] →
  Expected and visible in the snapshot diff. Battle costs land on meters
  and flow through the existing mistreatment terms; the lifetime assertion
  is recomputed, not exempted.
- [Rank is a coarse ordinal, so Cliff's delta saturates or ties a lot] →
  Ties make the assertion stricter. If both policies bunch at one rank the
  promotion-month summaries and the reach counts in the snapshot still tell
  the story, and assertion 2 fails loudly rather than passing by accident.
- [Tie-to-opponent and challenger-acts-first-on-equal-pace are biases] →
  Both fixed and documented; both symmetric enough at guessed values. Worth
  revisiting only if the snapshot shows stalls are common.
- [Variable draws per `enter_tournament` change every later jitter] →
  Fine for replay (state carries the RNG), but a tuning change to the battle
  formula shifts every downstream training roll, so unrelated snapshot rows
  will wobble slightly on battle tuning diffs. Noted in `snapshots/README.md`.
- [Harness runtime grows] → Roughly 15 tournaments per run, 2 or 3 battles
  each, at most 60 actions each: about 3 × 10^7 hit rolls at 5000 runs.
  A few seconds. Measured in task 9.1.
- [The rank ladder can be unreachable on first run] → That is assertion 1
  failing, which is what the first tuning pass in D11 is for.

## Open Questions

Modeling decisions the request did not make. The spec takes the provisional
answer marked with an arrow so it is testable; each is cheap to change before
implementation and would change the spec if changed.

1. **Does competing cost the training slot?** → Yes, `enter_tournament`
   spends the regimen slot (D3). Alternative: a separate slot, so a month
   can hold train plus compete.
2. **Does condition matter in the ring?** → Fatigue penalizes effective
   stats at a threshold (D5). Alternatives: no penalty (rank becomes a
   function of stats alone, and assertion 2 loses its meaning); stress also
   penalizes; a smooth penalty rather than a threshold.
3. **Entry gate.** → Rank at or above the tournament's rank; promotion only
   at your own rank (D6). Alternatives: exact rank only; one rank up as a
   challenge entry.
4. **Does food cost money now that money exists?** → No. Money is fee-in,
   prize-out only, so the money metric is a pure tournament score.
   Alternative: foods gain a `price` and the cautious-policy bankruptcy row
   in AGENTS.md becomes assertable. That is a separate change.
5. **Prize structure.** → Winner takes `prize`, nothing for runner-up or per
   round. Alternative: a per-round purse, which would make partial runs pay
   and loosen the money bound to `rounds × purse`.
6. **Opponent selection.** → Fixed ordered list per tournament. Alternative:
   draw from a pool with the RNG, which adds draws and variance but lets one
   tournament have more shapes than rounds.
7. **Tie and order rules.** → Stall tie goes to the opponent; equal pace
   acts challenger-first (D4). Alternative: break both with a draw.
8. **Pace above the tempo threshold.** → One action per tick at most, so
   pace beyond `threshold` per tick is wasted. With threshold 100 and pace
   capped at 999 that is reachable. Alternative: allow multiple actions per
   tick, or set the threshold above the stat cap.
9. **Snapshot file name.** → Keep `raising-loop.json`, bump `version` to 2,
   so the diff of lifetime and stat totals is readable. Alternative: a new
   `ladder.json` and a two-file snapshots directory.
10. **Stat-total delta stays asserted?** → Yes, as a secondary row at the
    same τ. Alternative: report it in the snapshot but do not gate on it.
11. **Archive `core-raising-loop` first.** → The deltas here modify
    requirements that exist only inside that change. Archive it (or run
    `opsx:sync`) before applying this one; task 0.1 says so.

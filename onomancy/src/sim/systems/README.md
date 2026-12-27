# src/sim/systems

One module per mechanic. Each module exports pure functions. They take a state
slice, the tuning, and where needed the RNG. They return a new slice.

| Module | Mechanic |
| --- | --- |
| `shrine.ts` | The reading. A keyword's digest plus the `shrine` bands become the origin a creature arrives with. Draws no RNG. |
| `training.ts` | The monthly regimen: stat gains, at the creature's own affinity. |
| `techniques.ts` | What a breed arrives knowing, what a month of training taught, and which technique a side uses this action. Draws no RNG. |
| `fatigue.ts` | Every meter: fatigue, stress, fullness, weight. Accumulation, recovery, and the passive month step. |
| `aging.ts` | Lifespan drain. The only writer of `lifespan`, and it only subtracts. |
| `battle.ts` | The deterministic battle resolver, over combatants that carry techniques and a stance. The one emitter of `BattleEvent` and `BattleLog`. |
| `tournament.ts` | Brackets, entry, payouts, rank, and `narrateTournament`. |
| `coaching.ts` | The coach roster: what one retiree is worth per stat, the roster's capped bonus, and seating or replacing an entry. |
| `temper.ts` | Spirits, bond, and tastes: the resting point, what a meal does, what spirits add to training, and the month's end for both meters. Draws no RNG. |
| `habits.ts` | What each habit is worth. `habitBonus` is the one reader of a habit's effects. Also innate and inherited habits, and the stats a creature brings into the ring. Draws no RNG. |
| `moments.ts` | Which habit shows after a regimen action, and what an answer or silence does. Draws exactly twice for each regimen action. |
| `pastimes.ts` | A month spent on neither work nor rest, and which pastimes this farm has opened. Draws no RNG. |
| `combine.ts` | Offspring stats. A newborn of the child's own reading, plus the inherited share of its parent's surplus over the parent's own base. |

Every module here is implemented.

`techniques.ts` names no type from `../state.ts`, because `state.ts` seats a
newborn's innate list from it. `Learner` is the structural shape that learning
reads. `shrine.ts` does the same thing: it declares its own `Block` rather
than importing `Stats`. A cycle between the two would make the boundaries
meaningless, and `pnpm boundaries` fails on one.

A regimen action has a fixed number of draws. `train` is 3: one jitter and two
for the moment. `rest` and `play` are 2. `enter_tournament` is its battles
plus 2. `openMoment` draws from the same fixed range both times, even when no
moment opens. Every other action draws nothing.

`battle.ts` does not know that habits exist. `tournament.ts` passes the
resolver the stats from `ringStats`, which already hold the ring effects.

`battle.ts` is both the resolver and the log's only emitter. That is
deliberate. It is one loop with a sink parameter. `resolveBattle` and
`narrateBattle` therefore cannot disagree about what happened, and a second
walk cannot drift from the first. With no sink, no event object is ever built.
The harness's tens of millions of hit rolls therefore pay nothing for a log
nobody reads. Nothing in this directory may name a duration, a frame, or a
position. A test strips the comments and checks the identifiers. It splits
`camelCase`, so `durationMs` fails it and not only `duration` (ADR 0011).

`coaching.ts` and `combine.ts` are the prestige ratchet. Content bounds both
of them, rather than the stat cap (`AGENTS.md` invariant 7). The coach bonus
is capped per coach, and again across the roster. The inheritance fraction is
validated strictly below `scale`. Neither module draws from the RNG, so a
succession costs no draw and replay crosses generations unchanged.

The coach term enters the gain in `training.ts` and nowhere else. With an
empty roster it is zero, and the formula is the pre-ratchet one bit for bit.
That is why the single-lifecycle snapshot moved only in `tuningVersion` when
the ratchet landed.

`shrine.ts` is the content-driven half of the shrine, and `../hash.ts` is the
frozen half. The digest never changes. The bands it maps through live in
`tuning.json`, and the harness reads them. How wide a band is *is* balance. ADR
0010 is about that split. Content validation checks the four corners of every
band against every breed. Every reading is therefore a valid creature before
any action is reduced. Base stats sit inside the cap, affinity is positive, and
lifespan is positive. That check covers every keyword, and not only the sampled
ones.

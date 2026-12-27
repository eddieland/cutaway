# src/policies

Scripted players for the balance harness. A policy is a pure function
`(state, content) -> Action`. Policies never touch the RNG. They never
remember anything the state does not already say.

Every policy here runs the same month: one regimen action, one meal, then
`advance_month`. They differ only in the train and rest cadence. A comparison
between two of them therefore isolates that one variable.

The regimen slot goes to the ladder first. While the slot is free, a policy
enters the first tournament in content order that meets three conditions. Its
rank equals the creature's own. `reduce` would accept it this month, which
means the right month, the rank matched, and the fee in hand. Otherwise the
policy emits its cadence action.

A policy enters below its rank only when it cannot afford the cheapest meet at
its own rank. It then takes the highest meet it can afford. Winning down the
ladder pays, but it does not promote. Going down is therefore never the better
move for a player who can afford their own rank. The unguarded version is worse
than the trap it fixes. A creature with a meet below it every month farms that
meet forever and never trains. Without the fallback at all, a creature with no
money never competes again. On the ladder that shipped with techniques, that
was forty-five months of a sixty-four month life (ADR 0013).

Competing is not a cadence month. The cadence phase counts only the months the
ladder leaves alone at the creature's own rank. A meet therefore never silently
eats a rest, and the three policies stay comparable. A month spent on a meet
below its rank is not one the phase can reconstruct. It depended on the purse
at the time, and a policy has no memory. Such a month therefore shifts the
rotation by one. The phase is non-decreasing either way. The shift moves which
months rest, and it never aliases the drill rotation.

Every phase is measured from the creature's own arrival (`month - arrival`).
It is never measured from the farm's clock. A generation-3 creature opens its
rotation on the same drill the first one did. Phasing off the farm clock is
what made the chained control drift 17 stat points. It is the bug ADR 0009
records.

| Policy | Cadence | Intent |
| --- | --- | --- |
| `train-heavy` | Rests 1 month in 4 | Finds the fatigue cliff, and what it costs in months. |
| `balanced` | Alternates | The reference player. |
| `rest-heavy` | Trains 1 month in 4 | The floor of the trade-off: healthy and weak. |

All three train at `normal` intensity. They rotate through the drills in
content order, and they feed the first food in content order that the creature
is not known to hate. They enter every
meet at their own rank that they can afford. When they can afford none, they
take the best meet below it.

They all fight in stance `strike`. Entering names a stance, so a policy has to
name one. `strike` is the innate class. A creature that learned nothing fights
in it whatever it names. `strike` is therefore the stance under which "learned
nothing" and "named nothing" coincide. That is the closest thing to neutral a
required payload has. The cost is that the reference player uses its learned
strikes, and never its learned wards or feints. The stance policies below
exercise the other two.

## Focus policies

`focus(drillIndex)` is the `balanced` cadence with the rotation replaced by a
single drill. There is one per drill in content order, named
`focus:<drillId>`. They exist for one question, and it is the shrine's. The
affinity band is exactly a statement about which drill grows *this* creature
fastest. If the band is live, drill preference is where it shows. The sweep
races all four against each other per keyword, on paired seeds, on the climb
order.

They are deliberately **not** in the `policies` map. Single mode, the CLI's
`--policy` list, and every committed snapshot but the sweep's are untouched by
their existence. They are a measurement instrument, not a way to play.

## Stance policies

`stance(class)` is the `balanced` cadence with a fixed entry stance. There is
one per technique class in canonical order, named `stance:<class>`. They exist
for the techniques change's question: does any class sweep? A stance is the
only lever a policy has over *how* its creature fights. If one class is best
for every creature, this is where it shows. The sweep races all three against
each other per keyword, on paired seeds, on the climb order. The liveness
assertion reads the result.

`stance('strike')` is `balanced` action for action, because `strike` is what
the reference cadence already enters in. A test says so. They are not in the
`policies` map either, for the same reason the focus policies are not.

## Answer policies

`answering(raising, rule)` lets `rule` speak when the ledger holds an open
moment, and leaves the rest of the month to `raising`. Two rules on one raising
policy therefore differ only in the answers.

| Rule | Says |
| --- | --- |
| `silent` | Nothing. Every reference policy already does this. |
| `alwaysPraise`, `alwaysScold` | The same thing every time. |
| `fickle` | Praise, a scolding, or nothing, at random. The control for a plan. |
| `towardPlan(plan)` | Praise for a habit that serves the plan, and a scolding for one that works against it. |

A plan is the share of its training that each stat gets. `habitWorth` reads a
habit's effects from content and weighs them against the plan. No list of good
habits exists anywhere. The weights are a judgment about play, so they are
literals here.

## Pastime policies

`playful` is `balanced` with every second rest spent on a pastime. `idler` is
`balanced` with every training month spent on one. Both take the open pastimes
in turn.

The answer rules and the pastime policies are instruments. They are not in the
`policies` map, for the same reason the focus policies are not.

## Dispositions

A raising policy says what to do with a living creature. A **disposition**
says what to do with a dead one. It returns an applicable `succeed`, and it is
consulted only at lifespan 0. `chain(raising, disposition)` composes the two
into an ordinary `Policy`. A chained policy therefore drops into
`runLifecycle`, the CLI, and the tests wherever an unchained one does.

| Disposition | Legacy | Intent |
| --- | --- | --- |
| `no-ratchet` | `none` every time | The control. Proves the generation index alone moves nothing. |
| `always-coach` | `coach` every time | Fills the roster, then replaces its weakest coach. Exercises both slots. |
| `always-combine` | `offspring` every time | Inheritance alone, converging to one lifetime of training over `1 - inheritance`. |
| `coach-then-combine` | `coach` while the roster is empty, then `offspring` | The mixed line. One coach, because a second is capped away, and a flat generation is what the climb assertion forbids. |

Every disposition names the dead creature's own keyword,
`state.creature.origin.keyword`. A line therefore keeps the name it started
with. Every generation is the same shrine creature, plus whatever the ratchet
added. Naming a literal instead would make generation 1 a different creature.
That would confound every chained assertion, including the control's. It is
the same lesson ADR 0009 records, applied to the shrine. It is also why the
keyword is in the state at all. A policy is a pure function of the state, so
anything it cannot read from the state it cannot know.

"Weakest coach" is the lowest summed contribution across the six stats. It is
read through the sim's own `contributionTotal`. The policy and the trainer
therefore agree on what a coach is worth. The lowest index wins a tie. That is
the only replacement rule available to something with no memory.

Cadences and disposition rules are policy definitions, not balance constants.
They live here as literals rather than in `tuning.json` (see `openspec/`,
design D7).

Policies may import `src/sim` and `src/content`. They import nothing above
them.

# 0009. The farm remembers when its creature arrived

Status: accepted. Date: 2026-09-05. Amends 0008.

## Context

ADR 0008 made the farm outlive the creature. The farm's month counter runs
on across successions, and a creature's own age stopped being the same number
as `state.month`. Two things were still phased off `state.month`, and neither
was noticed until the chained harness measured it:

- **The reference raising policy.** Its drill rotation and rest cadence count
  the training months that have already happened *on the farm*. Generation 1
  therefore opens its life on the fourth drill rather than the first, grows a
  different early stat profile, and wins different early meets. The control
  disposition, which keeps nothing at all, drifted 17 stat points between
  generation 0 and generation 1.
- **The chained harness's climb order.** It scored peak rank and then the raw
  age at which that rank was first held. But the calendar's floor on the climb
  depends on the month a creature arrives in: one arriving on a year boundary
  can reach rank `A` by age 4, one arriving three months out of phase cannot
  do it before age 7. A creature that climbed higher competed more, paid for
  it in fatigue, died at 69 months instead of 72, and handed its successor an
  out-of-phase arrival. The successor was then scored against a floor that had
  moved, and read as a regression.

A third carry was found while measuring the first two. The purse persisted
across successions, and `money.initial` is small next to the entry fees. A
creature that spent its winnings left its successor unable to pay the D or C
meet, so the successor stalled a rank below through no decision of the
player's, and the farm oscillated between rich and broke generations. Rank `A`
reach under the control climbed from 134 runs in 800 at generation 0 to 335 at
generation 4 for this reason alone.

Three of the ten chained assertions failed on all of this: `control-is-flat`
(17 against a slack of 10), `ratchet-climbs` (-835 against 0) and
`ratchet-does-not-regress` (-56 against -10). None of them were failing
because the prestige ratchet does not work.

ADR 0008's design rejected putting the creature's arrival in the state. Its
stated reason was that "the harness and CLI already observe promotion months
between reductions and can observe arrival the same way" — which is true, and
is about *observers*. It did not consider that a **policy** would need the
same number, and a policy may not keep a memory: it is a pure function of the
state, so anything it cannot read from the state it cannot know.

## Decision

`State` gains `arrival`, the farm month the current creature arrived in. It is
0 for the first creature and set to `month` by every `succeed`. The creature's
age is `month - arrival`, exposed as `creatureAge(state)`. `STATE_VERSION`
becomes 4.

Three things follow from it:

1. **The cadence is phased per creature.** `src/policies/cadence.ts` measures
   its phase, its drill rotation, and its count of ladder-claimed months from
   `arrival` rather than from farm month 0.
2. **The climb order is measured against the calendar's floor.** The chained
   harness scores `rank * (L + 1) - excess`, where `excess` is the months
   beyond the floor for *that rank and that arrival month*, rather than the raw
   age. `perfectClimbAgeFor(rank, arrivalMonth, content)` computes the floor.
3. **The purse resets to `money.initial` at every succession.** This is the
   alternative design.md Open Question 9 named. Each creature's economy is its
   own, and the ratchet is coaches and offspring alone.

## Consequences

- All ten chained assertions pass. The control is flat to within 1 stat point
  across nine generations, where it drifted 17; the climb order is monotone;
  the regression is gone.
- **The single-lifecycle snapshot does not move.** The farm's first creature
  arrives in month 0, so `arrival` is 0 and every rebased quantity reads
  exactly as it did. `snapshots/raising-loop.json` is byte-identical across
  this change, which is the proof that generation 0 is untouched.
- Money stops being a hidden ratchet, and stops being a poverty trap. If money
  should later carry across generations, that is a deliberate prestige
  mechanic with its own rules, not an accident of the purse not resetting.
- Invariant 4 still holds: `money.initial` is trivially within
  `money.initial + month * money.boundPerMonth`.
- The lesson generalises past this change. When a container outlives the thing
  inside it, every quantity phased off the container's clock silently becomes
  a different quantity. The control disposition exists to catch exactly that,
  and it earned its place on the first run.

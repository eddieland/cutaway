# 0008. The farm outlives the creature

Status: accepted. Date: 2026-09-05.

## Context

Invariant 6 read "once lifespan reaches 0, every action is the identity,
`advance_month` included". That was true while a run was one creature: death
ended the run and there was nothing left to act on.

The prestige ratchet makes the farm, not the creature, the thing that
persists. A retiring creature becomes a coach or a parent, and the purse, the
clock, the RNG stream, and the coach roster carry over to its successor. A
succession is therefore an action taken on a dead creature, which the
invariant as written forbids.

## Decision

`State` becomes the farm: it gains `generation` and a `coaches` roster
alongside the single `creature` slice, and `succeed(legacy, breed, replace?)`
is the one action applicable at lifespan 0.

Invariant 6 is restated per creature rather than dropped: once a creature's
lifespan is 0, every action **other than `succeed`** is the identity,
`advance_month` included, and `succeed` replaces the dead creature without
reviving it. No reachable state holds a creature whose lifespan rose from 0.
The dead creature survives only as an immutable coach entry or as the surplus
its offspring inherited.

The alternative was to allow retirement only while the creature is still
alive, keeping death a total dead end. That preserves the invariant's letter
at the cost of stranding any farm whose creature dies unretired, and
`docs/design.md` has not answered whether mistiming a retirement should end a
farm.

## Consequences

- Death stays absorbing for a creature and stops being absorbing for a farm.
  "Absorbing" now has a scope, and every statement about it has to name one.
- Lifespan monotonicity (invariant 2) is likewise per creature: it is
  asserted across consecutive states whose `generation` is equal.
- `succeed` costs no month and draws no RNG, so replay determinism holds
  across successions and the farm's RNG stream runs unbroken.
- A seventh invariant is needed, because a farm that persists can compound:
  the ratchet is bounded, by a capped coach bonus and an inheritance fraction
  strictly below 1.
- `STATE_VERSION` becomes 3.

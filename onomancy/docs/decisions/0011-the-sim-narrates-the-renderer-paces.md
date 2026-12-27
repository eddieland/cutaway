# 0011. The sim narrates, the renderer paces

Status: accepted. Date: 2026-09-06.

## Context

ADR 0001 says the sim is deterministic, headless, and renderer-independent.
`src/sim/systems/battle.ts` has carried a `BattleEvent` union since the first
change with nothing emitting it, and `test/battle-log.test.ts` has held the
line by asserting that no runtime value references the types and that the
file names no presentation concept.

The techniques change gives the log an emitter, and an emitter is where the
line gets crossed. A battle has an obvious shape in a renderer's terms -- a
creature draws back, the blow lands, the other staggers -- and every one of
those beats has a duration, a position, and an animation in the client that
eventually draws it. It is easy, and wrong, to put any of that in the sim.

The reason it is wrong is the same reason ADR 0001 gives: two clients that
pace a battle differently must still agree about what happened. A log that
says a `wind_up` took 400 milliseconds has decided something for both of
them, and a replay of that log on a machine that draws at another rate is
no longer bit-identical to the run that produced it. Worse, a duration is a
number the harness would have to carry through 3 x 10^7 hit rolls to say
nothing about balance.

The second question the emitter forces is whether a log belongs in `State`.
It does not: a battle is a pure function of the state before the action and
the action, so its log is too, and `State` holds no derived value anywhere
else (the coach bonus is the standing precedent).

## Decision

A battle log is a pure function of the state before an action and the
action. It is never a field of the state, and no sim value may encode
timing, frames, or position.

1. **Derived, never stored.** `narrateBattle` and `narrateTournament` produce
   logs on demand. No field of `State` holds a log or an event. The resolver
   and the narrator are one loop parameterised by a sink, so they cannot
   disagree about what happened, and a property test asserts they do not.
2. **The sim narrates.** A log is a sequence of semantic beats in logical
   order -- `wind_up`, `impact`, `reaction`, `fatigue` -- with closed outcome
   sets and unitless magnitudes expressed as shares of a maximum in `scale`
   units. The order of the events is the only temporal information a log
   carries.
3. **The renderer paces.** How long a `wind_up` takes to draw, where the
   creatures stand, what a `staggered` looks like, and what colour anything
   is are the client's decisions and are not representable in the sim.
4. **Enforced by tests, not by review.** The event field set is closed and
   checked at runtime over random battles; the beat grammar is a fast-check
   property; the vocabulary ban that already covers `battle.ts` extends to
   every other module that emits an event; and a committed golden fixture
   pins one battle's log so any drift in combat is a readable diff.

## Consequences

- A log replays identically on any client, and a client is free to pace,
  skip, or batch beats without disagreeing with the sim about the outcome.
- The harness pays nothing for narration it never asks for: `resolveBattle`
  runs the same loop with no sink and allocates no events.
- A renderer can scale a shake or a flinch off a magnitude alone, without
  knowing what a hit point is or how many the defender had.
- The cost is one indirection in the resolver's inner loop, and one rule a
  contributor has to know: a number that answers "how long" or "where" does
  not belong in `src/sim`. AGENTS.md carries the rule and the vocabulary test
  fails on the identifier.
- A future beat is an additive change to a closed union, and the grammar
  property is what says whether it fits.

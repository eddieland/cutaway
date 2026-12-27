# 0001. Deterministic headless sim core

Status: accepted. Date: 2026-09-05.

## Context

The game must be replayable, testable by Monte Carlo, and drivable by an agent that cannot see a screen. Any non-determinism makes replay tests flaky and balance snapshots noisy.

## Decision

The sim is a pure, tick-based simulation. Randomness comes only from a seeded PRNG (pure-rand) threaded through state. No `Math.random`, no `Date.now`, no wall clock, no I/O anywhere in `src/sim`. Time is an input. Arithmetic is integer or fixed-point; `Math.pow` and trig are banned because they are not bit-identical across engines.

## Consequences

Replay is exact across machines. The UI is a thin client. ESLint bans the offending globals in `src/sim`; dependency-cruiser bans Node built-ins there. Some formulas will be clumsier than with floats.

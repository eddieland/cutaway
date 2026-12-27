## Purpose

Fix the shape of the battle event log before any battle code exists so that
the resolver, replay, and a future renderer share one semantic vocabulary.
This change defines the type only; nothing emits or consumes it.

## ADDED Requirements

### Requirement: Battle events are semantic beats
`BattleEvent` SHALL be a discriminated union on `beat` with exactly the
members `wind_up`, `impact`, `reaction`, and `fatigue`, each carrying the
acting side (`self` or `opponent`) and beat-specific semantic payload
(technique id, outcome, magnitude). `BattleLog` SHALL be
`{ version, events: readonly BattleEvent[] }`. No member SHALL carry
timing, frame counts, durations, positions, or visual instructions.

#### Scenario: Type is exported and unused
- **WHEN** `src/sim/index.ts` is inspected
- **THEN** `BattleEvent` and `BattleLog` are exported as types, no runtime value references them, and `pnpm typecheck` passes

#### Scenario: No presentation fields
- **WHEN** the type definition is reviewed
- **THEN** no field name or type refers to time, frames, animation, position, or color

## Why

A meet has one decision, and the player makes it before the first round. The
player then watches. The owner wants battles that are fun to watch and that
have real decisions. Bond also needs a use.

## What Changes

- **Corners.** A called battle has two: one before the first action, and one
  when either side first falls to half its hit points.
- **Tells.** In each corner, the opponent settles on a class to lead with. The
  log says which one, so that a client can show it as a pose.
- **Calls.** The player answers with a class. A strike beats a ward, a ward
  beats a feint, and a feint beats a strike (ADR 0013). The side whose lead beats the other
  hits harder and is hit less until the next corner.
- **Heed.** The creature listens or does not. Its bond and its temper decide the
  chance.
- **The entry carries the calls.** `enter_tournament` gains an optional `calls`
  field. An entry without it plays exactly as before.

## Capabilities

### New Capabilities

- `battle-calls`: corners, tells, calls, and the chance that a creature listens.

## Impact

`src/content` (one tuning block), `src/sim`, and `src/portal`. The policies do
not call, so no snapshot moves. The save version does not change.

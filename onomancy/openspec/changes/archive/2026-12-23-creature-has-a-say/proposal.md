## Why

A month today is one regimen, one meal, and the month's end. The creature has
no part in it. Two players with one keyword and one plan raise the same
creature. The owner wants the creature to have a character that the player
shapes.

## What Changes

- **Temper and tastes.** The shrine reads four axes, a loved food, and a hated
  food from six new lanes. `hash.ts` does not change, and no old lane changes
  its meaning. Every keyword keeps its breed, stats, and lifespan.
- **Spirits and bond.** Two new meters. Spirits change what training is worth.
  Bond has no effect yet. A later change gives it one in the ring.
- **Pastimes.** A new regimen action, `play { pastime }`, and a content file of
  six. Three of them open at a later generation of the farm.
- **Habits.** A content file of eight. Each one helps and harms, in proportion
  to its strength.
- **Moments.** After a regimen action, in about two months of three, the
  creature does something. `respond { answer }` praises or scolds it, once.
- **Inheritance.** An offspring arrives with half of its parent's two strongest
  habits.
- **The portal** gains the character view, the pastimes view, the open moment,
  and the lineage view of a session. The play mode gains the words for them.
- **The harness** gains a character mode with seven assertions.
- **BREAKING.** `STATE_VERSION` is 7 and `SAVE_VERSION` is 2. A regimen action
  now draws twice more, so an older log replays to another life. The portal
  refuses an older save.

## Capabilities

### New Capabilities

- `creature-character`: temper, tastes, spirits, bond, habits, moments,
  pastimes, and what the portal says about them.

### Modified Capabilities

- `shrine`: the origin gains three fields and the reading six lanes.
- `raising-loop`: eight actions, and new terms in training, rest, feeding, and
  the month's end.
- `generational-ratchet`: an offspring inherits habits.
- `balance-harness`: a fourth mode, and more seeds for the access experiment.
- `headless-cli`: the play mode's new words.

## Impact

`src/content`, `src/sim`, `src/portal`, `src/policies`, `src/harness`, and
`src/cli`. All three existing snapshots move, and one is new. `src/web` and
`battle.ts` do not change. There is no new dependency.

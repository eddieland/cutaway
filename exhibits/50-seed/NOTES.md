# E50 Seed

Teaches: a world can be a function of seed and position, so nothing is stored and any place can be made again,
identically. Needs: basic

## Beats

- Hook: an island of kit pieces grows out of an empty stage, cell by cell. The HUD reads "objects 20,000 · bytes stored
  0".
- Reveal: the Lens shows each cell's hash as a number over it. Nudge the seed by one and every number, and the whole
  island, changes.
- Break it: "one shared random stream". Cells are then filled in the order you visit them. Walk away, let the cells
  drop, come back: the place is different, and "matches first visit" falls from 100%.
- Play: seed; density (the threshold a cell's hash must pass to hold an object).
- Captions (max five): to be drafted by the agent in `src/lesson.ts`, yours to rewrite.

## Technique

`technique.ts`: an integer hash of (seed, cellX, cellZ); a float in [0, 1) from a hash; and `fillCell`, which decides
from those alone whether a cell holds an object, which model, and its offset, yaw and scale. No noise; that is E51. The
break-it path is a second `fillCell` that draws from the context's seeded generator in call order instead, which is
still deterministic per run (D9) but depends on visiting order.

Cells live only while near the camera, so "nothing is stored" is literally true and the break-it switch has something to
break. three's culling is off, as everywhere; nothing in three does this job, so there is no built-in to avoid.

Headless tests, on counts: the same cell filled in two different visiting orders is identical; two seeds differ in most
cells; object count tracks the density threshold; the stream path fails the first test.

## Targets

- Headline: 20,000 objects from 0 stored bytes, with "matches first visit: 100%".
- Budgets at risk: main-thread script when many cells fill in one frame (cap cells filled per frame), and the
  instance-texture upload when the live set changes.

## Spikes

None. The hash should be checked for visible patterns (rows, diagonals) at the default density before the scene is
built; that is a test, not a spike.

## Prediction (before building)

_For the human._

## Measurements

| Device | Headline number | CPU ms | GPU ms | Notes |
| ------ | --------------- | ------ | ------ | ----- |

## What surprised me

## Explanation, in my own words

## Device quirks found

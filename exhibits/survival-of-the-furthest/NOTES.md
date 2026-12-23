# E8.1 Survival of the Furthest

Teaches: evolution: copy the drivers who got furthest, change each copy a little, and driving appears. Needs: basic, and
better on full. **An experiment** (D91): built to help decide on a Learning wing, `docs/LEARNING.md`.

## Beats

- Hook: a crowd of cars, a family each, spills off a start line knowing nothing. Most are off the road at the first
  bend. Seconds later their descendants are through it, and yellow flags climb round the track with each record of the
  typical car.
- Reveal: the last champion drives in front with its seven rays on the road and its network in a corner, every
  connection lit by what it carries. The Lens takes the paint off the land and shows the distances the rays read.
- Break it: Best have children off. Parents are picked blindly. Every child still changes, and nobody learns: the
  typical car stays at 2% of a lap.
- Play: draw a road with a finger. The drivers stay, meet bends they never saw, and adapt. How much a child changes, how
  many drivers, how fast time runs, or start over with strangers. An oval first and bends after it is the overfitting
  lesson in small.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

`technique.ts` is the whole of it: strangers, a contest of twelve picked at random for each child's parent, and a copy
with a little bell-shaped change to every weight. The champion goes through unchanged, so the best is never lost. How a
driver thinks, senses and drives is `packages/sim/src/brain.ts`, `car.ts` and `track.ts`, shared with E8.2.

`breed-gpu.tsl.ts` is the same rule as compute shaders, a thread a driver, and `gfx/driver-step.tsl.ts` the same car.
Neither is a second opinion: every random number is a hash of (seed, generation, driver, weight) in whole numbers, so
script and GPU pick the same parents. A one-off check on the software WebGPU adapter, 1,024 drivers over four
generations, one of them blind: the same champions, no parent different, weights within 1e-6.

What three feature is switched off: none does this job. Culling is off as everywhere. The crowd is one draw that reads
its places from the buffers the step writes.

- A car takes all of a frame's steps in one dispatch, since no car touches another. Time at 30 times costs no more
  dispatches than at 1.
- A generation lasts 7 seconds on the road, and 1.5 more with every generation bred from the best, up to 36: no waiting
  for wrecks early on, and room for a lap later. It ends sooner when everybody has crashed. With blind picking the time
  stands still, because more of it gets any crowd further, and that looked like learning.
- The flags mark the typical car's records, not the best car's, for the same reason: one lucky driver is not a lesson.
- The GPU's counts reach the screen a frame or two late, and the champion's weights once a generation.
- **Same seed, same history** in script, to the bit on one browser. On GPUs the dice are the same everywhere and the
  driving is not promised to be (`docs/LEARNING.md`, "Same seed, same result?").

Headless tests: the children have the parents and weights that PyTorch works out for them (`src/pytorch.json`, written
by `tools/referee`); the best never gets worse when it has children; blind picking gets under 70% as far; the same seed
gives the same weights.

## Targets

- Headline: cars still on the road, of 4,096 (192 without WebGPU). Beside it "typical car got", the middle one of the
  crowd: with blind picking from the start the middle one never passes the first bend, and a trained crowd forgets.
- Budgets at risk on `full`: the GPU's 16.7 ms, from 328,000 triangles at 4,096 cars before the step itself. On `basic`:
  script, 5 ms, for 192 cars at 6 steps a frame.

## Spikes

The probe "Drivers" of the device pass: does a phone's GPU drive as script does, and how many car-steps a millisecond.

## Prediction (before building)

## Measurements

| Device | Headline number | CPU ms | GPU ms | Notes |
| ------ | --------------- | ------ | ------ | ----- |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found

None yet. It has not run on a phone.

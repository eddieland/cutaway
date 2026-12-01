# E57 Caves

Teaches: three-dimensional noise as density: solid where it is above a threshold. Overhangs and caves that a height
field cannot make. Needs: basic

## Beats

- Hook: a hill of 64 by 48 by 64 blocks, cut out of a bigger world and turning slowly on the stage: ledges, an arch,
  holes into the hillside, caves opened up where the diorama's sides cut through them. The headline reads "blocks over
  air": solid blocks with air directly beneath them, which no height field has.
- Reveal: the Lens cuts the hill open at a slice (a slider moves it). The half nearer you is taken away; on the cut, the
  density field is drawn as contour lines on darkened rock, and the threshold's contour in bold yellow round the rock's
  edge. Where the slice is air it is left open, and the cave behind it shows.
- Break it: 3D noise off. The same noise asked only at (x, z), so it is the same at every height of a column: density
  falls steadily up each column, crosses the threshold once, and the hill is a height field again. "Blocks over air"
  reads 0, and so do sealed caves.
- Play: the threshold (more rock or more cave; the bold line moves on the cut and the rock follows it) and the noise
  scale. New hill, for another seed.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts`: `density = noise(x, y, z) - (y - floor) / falloff`, solid where it passes the threshold. The second
term makes the bottom mostly rock and the top mostly air, and leaves the middle to the noise. Three octaves of value
noise in three dimensions, which `core` gained for this (`valueNoise3`, `fractalNoise3`). Two counts are the lesson's
numbers: blocks over air, and sealed air (a flood fill from the sky and the cut sides). Both are 0 for any height field,
and a test says so.

The blocks are meshed with E53's greedy mesher from `core`, eight chunks, on the main thread when a control changes.
three's culling is off; nothing of three's is the lesson here.

## Targets

- Headline: about 2,000 blocks over air, against 0 for the height field.
- Budgets at risk: main-thread time when a control changes. A rebuild (density, blocks, counts and eight meshes) takes
  70 to 120 ms in headless Chromium on the agent's machine; on a phone it may be several times that, once per change.

## Spikes

None.

## Prediction (before building)

_For the human._

## Measurements

| Device            | Headline number | CPU ms | GPU ms | Notes |
| ----------------- | --------------- | ------ | ------ | ----- |
| Reference phone 1 |                 |        |        |       |
| Reference phone 2 |                 |        |        |       |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found

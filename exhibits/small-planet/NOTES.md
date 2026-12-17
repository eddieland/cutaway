# E6.19 Small Planet

Teaches: a flat map will not wrap a ball. Build the ball from the six faces of a cube and ask three-dimensional noise at
each point of its surface: no seam, no pinched pole. Needs: basic

## Beats

- Hook: a small planet turning on the dark stage: continents, seas, ice at the poles, and seven towns standing upright
  all the way round. "New planet" is another seed. The headline reads "largest cell, % of smallest": 139.
- Reveal: Unfold. The planet opens into a cube, with the land still on its faces, and the cube into a cross of six
  squares; the grid lines come up as it opens, and fold back with it to show how each square bulges to fit. The Lens
  colors each cell by its area: pale for a cell with more than its fair share of the ball, through yellow and orange to
  dark red for a cell squeezed small.
- Break it: Cube faces off. One sheet of E6.2's noise rolled up by longitude and latitude. A cliff runs from pole to
  pole where the sheet's two edges meet, each pole is a fan of slivers, the headline goes from 139 to about 4,600, and
  "step where edges meet" goes from 0 to a meter or two. Unfold it and it is a sheet again.
- Play: the seed, and Even cells. Off, the cube's grid lines are spaced by distance along the face and not by angle, and
  the Lens shows what the first fix leaves behind: every face pale in the middle and red at its corners, 497.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts`, on `core/cube-sphere.ts`. Two halves. Elevation is `fractalNoise3` asked at the point of the unit
sphere, so nothing about faces or maps is an input to it. The grid is six cube faces of 48 by 48 cells, each grid point
pushed onto the sphere by dividing by its length. Points along an edge that two faces share are computed by both, and
`core` makes them the same to the last bit (the edge parameter is exactly negated when counted from the other end, and
the squares are summed smallest first), so both faces ask the noise the same question. A test says no height differs
anywhere two faces meet, at five seeds, with even cells and without.

Each vertex is built twice, on the ball and on its unfolded cube face, and the vertex stage slides between the two. The
cube opens into the cross by five hinges, which are the face meshes' own matrices. Towns are kit buildings written into
the face meshes with two frames each: on the ball, up is away from the middle.

The area measure is in `core` too: each cell as the flat quad a mesh draws, largest over smallest. Measured, and held by
tests: 1.39 to 1 with even cells, 4.97 to 1 without, and 46 to 1 for a flat map of the same 13,824 cells (192 by 72).

three's culling is off; nothing of three's is the lesson here.

## Things the brief did not say

- **The flat map's ratio.** The catalog expected "hundreds to 1". A flat map with the cube planet's 13,824 cells, 192
  round by 72 up, measures 46 to 1, and that is what the headline shows. Hundreds would need a taller, narrower grid
  than anyone would pick. The comparison is fair because the cell counts are equal.
- **The headline is a percentage.** The HUD's headline is a whole number, and 1.39 against 4.97 against 46 would read 1,
  5 and 46. "Largest cell, % of smallest" reads 139, 497 and 4,584.
- **Six meshes do not share vertex buffers.** The brief says the faces "share their edge vertices". Each face has its
  own triangles, so that each can turn on its own hinge and every cell can be one flat color; what is shared is the
  arithmetic, to the bit, and `seamStepM` checks the result across all six.
- **A second number for the seam.** "Step where edges meet": every grid point goes into a table by its place, and the
  counter is the largest difference in ground height between points that land in the same entry. 0 for the cube.
- **The flat map has no towns.** They are placed by face and cell; on the broken planet "buildings standing" reads 0.
- **Unfold is a button and a slider.** The button in the action bar steps planet, cube, cross; the slider in the sheet
  stops anywhere between. On the gallery's front page the planet opens by itself every seven seconds.

## Targets

- Headline: 139 (largest cell as a percentage of the smallest), against about 4,600 for the flat map and 497 with even
  cells off. `docs/EXHIBITS.md` expected "hundreds to 1" for the flat map; with the same number of cells it measures 46
  to 1 (D79).
- Budgets at risk: none expected. Six draw calls and about 30,000 triangles. A new planet is built on the main thread
  when the seed or a switch changes.

## Spikes

None.

## Prediction (before building)

_For the human._

## Measurements

| Device | Headline number                    | CPU ms | GPU ms | Notes                                                                                                                                                                                  |
| ------ | ---------------------------------- | ------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iPhone | 139.10 largest cell, % of smallest | 1.0    | 2.5    | Device pass 2026-12-04, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. seam 0, cells 13,824, buildings 32, drawCalls 7, triangles 47,920 |
| iPhone | 139.10 largest cell, % of smallest | 1.0    | 1.7    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 600. Pixel ratio 2.00. seam 0, cells 13,824, buildings 32, drawCalls 7, triangles 47,920 |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone, 2026-12-04);
the device checklist is still open.

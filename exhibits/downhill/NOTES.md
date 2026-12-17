# E6.11 Downhill

Teaches: a river is counted, not drawn. Every cell hands its rain to its lowest neighbor, and where enough has gathered
there is a river. Hollows have to be filled to the brim first, or the water never arrives. Needs: basic

## Beats

- Hook: E6.2's island at its defaults with rivers on it, pulsing downstream, and lakes in the dips. The headline reads
  "land draining to the sea 7,692 of 7,692". Slide the seed and the rivers find new beds.
- Reveal: the Lens darkens the ground and draws the drainage tree: every cell's line to the neighbor its water goes to,
  as wide as the count it carries. From nearer than 120 m the arrows show too, one a cell. Tap the land: the drop's path
  to the sea is drawn in white, everything upstream of the finger is lit, and a label says how many cells that is.
- Break it: Fill hollows off. Rivers stop in every dip, the land whose water never arrives is hatched red, the lakes are
  gone and the headline falls to 5,750 of 7,692 on seed 1.
- Play: how many cells a river must carry, 25 to 400; E6.2's sea level; the seed.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts`, over E6.2's heights (129 by 129 cells, a meter apart). Step 0 is a priority flood from every outlet
inward, lowest ground first, which raises each hollow to its brim and remembers which cell each was reached from. Step 1
gives every cell one receiver: the neighbor of eight down the steepest slope, or across a filled hollow the cell the
flood came from. Step 2 visits the cells once, highest first, each adding its count to its receiver's. The heap the
flood takes cells out of is `MinHeap` in `core`, where E6.12's road search will use it too.

The failure mode on show: water has eight directions, so reaches run dead straight or at 45 degrees. The ribbons make no
attempt to hide it.

three's culling is off, and nothing of three's is the lesson.

Things the brief did not say, chosen here:

- _The grid's edge is an outlet, like the sea._ Beyond it nothing is known, so water that reaches it leaves. At the
  defaults the diorama's edge is sea almost everywhere and it changes no count.
- _The Lens draws the tree from any distance and the arrows only from close._ An arrow is a meter long; from the hook's
  distance sixteen thousand of them are a haze, most of all on a phone. The lines that thicken with the count are the
  picture from far off, and panning is on so that the camera can go and look.
- _The drop is in the URL_ (`drop`, a cell number), so a link reproduces the path and the catchment.
- _Rivers are short on this island._ The default island is a ring of land round a lagoon, 7,692 cells of it, and its
  longest river is about 25 cells. That is E6.2's terrain; the brief's numbers are for it and were kept.

## Targets

- Headline: 7,692 of 7,692 with the flood, 5,750 without it (seed 1).
- Budgets at risk: none while still. A change to a slider floods and counts again and rewrites the meshes: 5 to 17 ms of
  technique in Node (D74), 15 to 30 ms measured in the capture's browser, once a change and not once a frame.

## Spikes

None.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number                         | CPU ms | GPU ms | Notes                                                                                                                                                                                                 |
| ------------------------------------ | --------------------------------------- | ------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software renderer | 7,692 of 7,692                          | n/a    | n/a    | Agent's capture, webgl2, shot `hook`. Counts only. 99 cells raised, 171 river cells, flood and count 21 ms; 6 draws, 33,605 tris                                                                      |
| Headless Chromium, software renderer | 5,750 of 7,692                          | n/a    | n/a    | Shot `stranded`: no flood. 0 cells raised, 45 river cells                                                                                                                                             |
| Headless Chromium, software renderer | 7,692 of 7,692                          | n/a    | n/a    | Shot `lens`, drop at cell 15370: 133 cells upstream, a path of 27.8 m; 7 draws, 48,493 triangles with the tree                                                                                        |
| iPhone                               | 7,692 of 7,692 land draining to the sea | 3.0    | 2.7    | Device pass 2026-12-04, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 24.0 ms; 0 long of 601. Pixel ratio 2.00. lakes 99, rivers 171, work 14, upstream 0, path 0, drawCalls 6, triangles 33,605 |
| iPhone                               | 7,692 of 7,692 land draining to the sea | 3.0    | 1.3    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. lakes 99, rivers 171, work 13, upstream 0, path 0, drawCalls 6, triangles 33,605 |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found

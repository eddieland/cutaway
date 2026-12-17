# E6.16 Bigger Than a Chunk

Teaches: chunks are made alone and in any order, so anything larger than one (a tower, a wall, a viaduct) is decided on
a coarser grid that every chunk it touches can ask. Needs: basic

## Beats

- Hook: E3.6's world with things built in it. It opens beside the nearest long viaduct, which strides across several
  chunks and is whole from whichever side its chunks arrive. The HUD reads "structures cut at a chunk edge 0 of 7".
- Reveal: the Observer, E3.3's view from above. The coarse grid of regions, dashed; a box round each structure and a
  mast at its anchor, green. While a chunk is being generated, lime lines run from it to the nine regions it asks, and
  the boxes of the structures that reach it turn lime.
- Break it: Ask regions off. A structure is built by the chunk that holds its anchor and by no other. Everything stops
  at a chunk edge, sliced flat: a viaduct one chunk long, half a keep. "Cut 6 of 7", the boxes red and dashed.
- Play: the longest viaduct, 2 to 10 chunks. Past six the ring is two regions deep, and every chunk asks 25 regions
  instead of 9. Travel speed.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts`, in five steps. `anchorOf` hashes a region (three chunks square) to a structure: its kind, its
anchor, its size, its heading, and its height, which is `surfaceHeight` at the anchor so that every chunk agrees.
`ringFor` says how many regions round its own a chunk must ask. `reaching` lists the structures whose boxes overlap a
chunk. `claims` says whether one block of the world is part of a structure, a function of position like the terrain.
`buildStructures` writes each reaching structure's part into a chunk's blocks, border included.

It runs inside E3.6's generator, in the worker pool: `generateColumn`, now in `core`, takes a function to call between
filling a chunk with terrain and finding its surface. The request to a worker carries two more numbers, and no structure
is ever sent. Structures are a new block kind, `MASONRY`, in `core`'s palette.

three's culling is off, and nothing of three's is the lesson.

Things the brief did not say, or said differently, chosen here:

- _The count is of the world as loaded, not of a fixed 212._ "0 of 7" is the structures with a chunk in memory now. The
  test counts a fixed square of regions: 227 structures, 186 of them in more than one chunk and cut when built on
  arrival (D74 guessed 139 of 212).
- _"Cut" includes "missing"._ With the switch off a structure is counted cut when any loaded chunk of its box did not
  build its part, which includes the case where the anchor's own chunk is not loaded and nothing of it is there at all.
- _A longer viaduct does not slow the generator measurably._ The brief says it "slows to match". Asking 25 regions
  instead of 9 is 16 more hashes and terrain lookups a chunk, against a terrain fill and a mesh of 3 ms: lost in the
  noise here. The cost that grows is the count on the HUD, and it is real on a generator with costlier anchors.
- _Changing a setting throws the world away and makes it again,_ rather than editing the chunks in place: the world is a
  function of its settings. The workers are kept.
- _The break-it switch replaced E3.6's._ Generation is always in the workers here; E3.6 already teaches what the main
  thread costs.
- _Piers go down to a fixed height, not to the ground under them,_ so that `claims` needs nothing but the structure and
  the position. What passes through rock is never seen.
- _The worker plumbing (pool wrapper, protocol, worker entry, world wiring) is a second copy of E3.6's,_ changed where
  the settings ride along. It is about 250 lines. A third generated world, E6.17, is the moment to make one of them in
  `kit`.

## Targets

- Headline: 0 cut with the regions asked; 6 of 7 at the start without.
- Done when: no structure is cut at any travel speed (true by construction, and tested: the parts add up to the whole
  for every structure in a square of regions), and a chunk costs no more than a tenth over E3.6's.
- Budgets at risk: draw calls from above. The Observer draws every loaded chunk, 2 to 4 slices each: 124 to 132 calls
  against 150. The load radius is 112 m for that reason, not 128.

## Spikes

None.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number                       | CPU ms | GPU ms | Notes                                                                                                                                                                                                         |
| ------------------------------------ | ------------------------------------- | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software renderer | 0 of 7                                | n/a    | n/a    | Agent's capture, webgl2, shot `hook`. Counts only. 39 chunks, 9 regions asked, 32 draws                                                                                                                       |
| Headless Chromium, software renderer | 6 of 7                                | n/a    | n/a    | Shot `broken`: built on arrival, 1 region asked                                                                                                                                                               |
| Headless Chromium, software renderer | 0 of 7                                | n/a    | n/a    | Shot `long`: viaducts to 10 chunks, 25 regions asked, 132 draws from above                                                                                                                                    |
| Node 22, this container, one thread  | n/a                                   | 3.3    | n/a    | One column, mean of 768: E3.6's 3.29 and 3.42 ms; with structures 3.37 (ring 9), 3.11 (ring 25)                                                                                                               |
| iPhone                               | 0 of 7 structures cut at a chunk edge | 1.0    | 0.8    | Device pass 2026-12-04, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 30.0 ms; 1 long of 601. Pixel ratio 2.00. asked 9, spanning 5, generated 39, live 39, generateMs 2, drawCalls 32, triangles 18,815 |
| iPhone                               | 0 of 7 structures cut at a chunk edge | 2.0    | 0.8    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 31.0 ms; 1 long of 601. Pixel ratio 2.00. asked 9, spanning 5, generated 39, live 39, generateMs 3, drawCalls 32, triangles 18,815 |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found

# E6.2 Octaves

Teaches: noise is smoothed randomness, and terrain is several layers of it added at different scales. Needs: basic

## Beats

- Hook: an island of rolling hills, a coast and a small town turns slowly on the dark stage. Slide the seed and the
  hills, the coast and the town all re-form.
- Reveal: Explode. The terrain lifts apart into a stack of sheets, one per octave, each labeled with how wide its hills
  are and how tall. Under them sits the terrain they add up to. Lower the octave count and sheets peel off the top of
  the stack one at a time, and the ground below loses that layer of detail.
- Break it: Layering off keeps only the first octave: smooth, lifeless blobs. A second switch, Smoothing off, gives each
  grid point its own raw hash: static, with a mean slope ten times higher and nowhere level enough to build on.
- Play: seed, octave count, roughness (how much weaker each octave is than the last), sea level.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

`valueNoise2` lives in `core` from this exhibit on, beside E6.1's hash, which moved there with it: a hash at each corner
of a grid, blended with an eased weight in between.

`technique.ts` builds on it: `fillOctave` writes one octave over the whole grid (the position divided by the octave's
wavelength, the result scaled by its amplitude), `sumOctaves` adds the layers point by point, `slopeAt` and `meanSlope`
measure the result, and `whatFits` is the rule the town uses to read the same field: buildings on dry, level ground,
bushes on slopes, nothing in the sea or on a cliff. The layers are kept apart so the reveal can show them.

three has nothing that does this job, so there is no built-in to avoid. Its culling is off, as everywhere.

Headless tests, on counts: each octave is half as wide and half as tall and stays inside its amplitude; the terrain is
exactly the sum of its layers; the same seed gives the same terrain; steepness climbs with every octave added; one
octave is half as steep as six and unsmoothed hash several times steeper; the town's counts follow the field.

## Targets

- Headline: 99,846 noise samples (129 x 129 grid points, six octaves) behind every rebuild.
- Budgets at risk: main-thread script on a rebuild. Every slider step recomputes six layers, rewrites 98,000 terrain
  vertices and re-places the town. It is not per frame, but a dragged slider makes it nearly so.

## Spikes

None.

## Build notes

- The terrain is 128 m square with a grid point every meter, flat-shaded, colored by height and slope from the kit's
  palette texture (`KIT_SWATCH` in `core`): sand, grass, forest, rock, snow. It fades to the stage at a radius of 66 m.
- Octave wavelengths are 64, 32, 16, 8, 4 and 2 m. The last is two grid points wide, the finest the grid can show.
- Each octave has its own seed. With one seed the layers are the same shape at different sizes and the terrain repeats
  itself around the origin.
- The sheets always wear the generator-field look (contours on dark) and choose their own contour interval, so a weak
  octave still shows its pattern. Under the Lens the terrain wears the same look, with a contour every meter.
- The headline is a count of work done, not a saving: this exhibit has no number that would be absurd without the
  technique. The numbers that move when it breaks are mean slope and town pieces placed.
- The catalog says the hills re-form "as the seed slides". The seed is a whole number, so the terrain jumps from one
  world to the next; it does not morph.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number      | CPU ms                                            | GPU ms | Notes                                                                                                                                                                                               |
| ------------------------------------ | -------------------- | ------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent's cloud machine, Node 26       | 99,846 samples       | 3.4 once warm (six layers, their sum, mean slope) | n/a    | The mesh rewrite and the town are extra and were not timed apart                                                                                                                                    |
| Headless Chromium, WebGL 2, software | 99,846 samples       | not meaningful                                    | n/a    | 8 draw calls, 108 k triangles; exploded 15 draws, 304 k. Mean slope 35%, one octave 18%, unsmoothed 547%; town pieces 331, 252, 4                                                                   |
| iPhone 18 Pro Max                    | 99,846 noise samples | 2.0                                               | 1.5    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. octaves 6, slope 34.82, land 46.22, placed 331, drawCalls 8, triangles 107,691 |
| iPhone                               | 99,846 noise samples | 3.0                                               | 1.4    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 30.0 ms; 1 long of 601. Pixel ratio 2.00. octaves 6, slope 34.82, land 46.22, placed 331, drawCalls 8, triangles 107,691 |

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open. The number to bring back: how long a rebuild takes while dragging the
seed.

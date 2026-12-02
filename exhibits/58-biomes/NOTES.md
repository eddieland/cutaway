# E58 Biomes

Teaches: two slow noise fields, temperature and moisture, choose a region's rules; blending at the borders is the hard
part. Needs: basic

## Beats

- Hook: a square of land 128 m across turns slowly: sand dunes, green grassland, a forest thick with bushes, a teal
  swamp, snowy mountains. The ground changes from one to the next without a seam. The headline reads "worst seam at a
  border, m": how much more the ground steps where two biomes meet than either's own recipe asks for.
- Reveal: the Lens flattens the land into its biomes, each in its own flat colour, with the two slow fields drawn over
  it as contour lines: temperature in warm ink, moisture in blueprint blue. The bands where more than one biome has a
  real share are hatched: those are the borders, and they are wider than you think.
- Break it: Blending off. Each point takes its nearest biome's recipe alone. Desert meets snow as a cliff, the forest
  ends in a hard line of bushes, the colours meet edge to edge, and the worst seam jumps from about 1 m to about 9 m.
- Play: the blend width (how far a biome's weight reaches into its neighbours'), and New land for another seed.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts`. Temperature and moisture are value noise with a wavelength of 110 m, far slower than any hill. Five
biomes each sit at a point in (temperature, moisture) and carry a recipe: base height, relief and roughness of their own
detail noise, a colour from the kit's palette, bushes a square metre. Each point weighs every biome by
`exp(-(d² - d²nearest) / blend²)`, normalised, and mixes the recipes by those weights: height, colour and bush density
alike. With the blend at 0 the nearest takes everything. The seam is measured where two neighbouring points have
different nearest biomes, as the step between them less the smaller step either recipe would make alone.

Nothing of three's is the lesson; the land is one height-field mesh and the bushes are kit pieces through the slot list.

## Targets

- Headline: the worst seam about 1 m with blending (0.8 to 1.2 m over seeds 1 to 4), 7 to 13 m without.
- Budgets at risk: main-thread time for a rebuild (about 17,000 points, five biomes' noise each), once per change.

## Spikes

None.

## Prediction (before building)

_For the human._

## Measurements

| Device            | Headline number                | CPU ms | GPU ms | Notes                                                                                                                                                                                             |
| ----------------- | ------------------------------ | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iPhone 18 Pro Max | 1.02 worst seam at a border, m | 1.0    | 1.1    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 35.0 ms; 1 long of 601. Pixel ratio 2.00. borders 323, biomes 5, bushes 341, buildMs 35, drawCalls 3, triangles 57,321 |
| Reference phone 2 |                                |        |        |                                                                                                                                                                                                   |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found

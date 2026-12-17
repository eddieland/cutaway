# E3.2 Sharpen on Approach

Teaches: texture streaming: load small mip levels first, fetch sharper ones only for surfaces that are large on screen,
and stay inside a memory budget. Needs: basic

## Beats

- Hook: a long wall of eight huge photographs (brick, tiles, cobbles, planks, rusted metal), each 2,048 texels across,
  seen from far off. Everything starts soft, and the camera walks in and along the wall by itself: the panel in front of
  you sharpens step by step, the ones behind you soften again. Along the foot of the wall a memory bar fills, one
  segment per photograph, and never passes the budget post standing in it. The headline reads "texture memory, MB" of
  the budget.
- Reveal: the Lens tints by mip level, on the heat ramp: white is the full 2,048-texel level, through yellow and orange,
  to deep red for 64 texels and less. Where a surface would like a sharper level than it holds, the tint is hatched.
  Each panel carries a label: the level it holds, its size and its megabytes.
- Break it: Streaming off. Each photograph is fetched whole and held at every level, as a loader that does not stream
  would. Nothing shows until a whole file has arrived, the bar runs through the budget post, and at the simulated device
  limit (96 MB) the exhibit stops with an out-of-memory instead of letting the tab die.
- Play: the memory budget, from 4 to 96 MB: drag it down and the far photographs soften to make room for the near ones.
  A network choice (instant, 4G, 3G, simulated) shows each level arriving.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

Two halves. `src/technique.ts` is the page to read first: how sharp each surface needs to be, from its size on screen.
One screen pixel at distance `d` covers `d / pixels per radian` meters; one texel of a 6 m panel at 2,048 texels covers
2.9 mm; the level wanted is `floor(log2(pixel / texel))`, the level at which a texel is about a pixel.

The machinery is reusable, so it is in a package: `packages/stream/src/textures.ts`. Read a KTX2 file's header and level
index with one HTTP range; fetch the tail (every level of 64 texels and fewer) in one more; then one level at a time,
each twice the size of the last, while a surface wants sharper. Bytes held plus bytes on their way never pass the
budget: to make room, drop cached levels nobody needs (least recently needed first), then levels of photographs that
matter less. Levels are decompressed with Zstandard in workers (`zstddec`, which three ships).
`packages/gfx/src/texture-levels.ts` makes a texture of what is held: a new GPU texture at the finest level's size, the
rest its mips.

three's own texture loading is not used: no `KTX2Loader`, no `TextureLoader`, no generated mipmaps.

## Targets

- Headline: texture memory under the budget (40 MB by default) for a full walk of the wall, where holding everything
  would take 171 MB.
- Budgets at risk: GPU memory (`basic` is 128 MB; the device limit here is 96 MB), main-thread time when a texture is
  rebuilt (up to 21 MB uploaded in one frame), and bytes on the wire (a level 0 is 4 to 10 MB).

## Spikes

S6: does the host honor HTTP Range? Yes (D46). The KTX2 files themselves come from the bake (D40).

## Prediction (before building)

_For the human._

## Measurements

| Device            | Headline number                | CPU ms | GPU ms | Notes                                                                                                                                                                                                                          |
| ----------------- | ------------------------------ | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| iPhone 18 Pro Max | 35.35 of 40 texture memory, MB | 1.0    | 1.6    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 24.0 ms; 0 long of 602. Pixel ratio 2.00. requests 39, wireMb 21.69, softer 1, evicted 0, rangeIgnored 0, outOfMemory 0, drawCalls 12, triangles 31 |
| iPhone            | 43.85 of 40 texture memory, MB | 1.0    | 1.0    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 21.0 ms; 0 long of 603. Pixel ratio 2.00. requests 37, wireMb 25.79, softer 5, evicted 4, rangeIgnored 0, outOfMemory 0, drawCalls 12, triangles 31 |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found

Measured twice on a phone, untouched, by the device pass on the WebGPU backend. On 2026-12-17 (iPhone) the headline
ended the ten seconds at 43.85 of 40 MB, over the budget, with 4 textures evicted and 5 made softer; on 2026-12-02 it
ended at 35.35 with none evicted. Neither `rangeIgnored` nor `outOfMemory` counted anything. Whether memory sits over
the budget or was caught between a load and its eviction is not known: it has not been looked into.

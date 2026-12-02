# E06 Far Enough

Teaches: level of detail: choose a mesh by its error in screen pixels, not by distance. Hysteresis and cross-fading hide
the switch. Needs: basic

## Beats

- Hook: the camera starts a few metres from a building's front in a town of 50,000 objects and flies back to a kilometre
  away, then in again, by itself until you take over. The headline reads "triangles N of 5,270,000": N falls from about
  a million and a half to a few tens of thousands on the way out, and the picture does not change. The stick (or W and
  S) flies in and out; a drag orbits; a pinch or the wheel also flies.
- Reveal: the Lens as a wipe. Left of the line every object wears the colour of the level it is drawn at: white is the
  full model, through yellow and orange, to deep red for its ten-triangle box. A few buildings carry a label with their
  level and its error in pixels, and rings on the ground mark where a building of the nearest kind changes level.
- Break it: three switches. LOD off (in the action bar): every object at level 0, and the headline reads the full count
  whatever the distance. Hysteresis off (Controls): the camera's slow sway is enough to flip objects on a boundary to
  and fro, and "switches a second" stops being 0. Cross-fade off (Controls): a switch replaces an object in one frame;
  "fading now" stays at 0 and the pops show while flying.
- Play: allowed error, from a quarter of a pixel to 16. The rings move with it and the count follows the finger.
  Distance has a slider of its own, for one thumb.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

The rule is reusable (E14 projects error the same way), so it lives in a package: `packages/core/src/lod.ts` is the page
to read. Project a level's baked error to pixels (`error / distance * pixels per radian`), draw the simplest level whose
error is allowed, step up in detail at once but down only with room to spare, and fade a switch across a dither pattern.
`src/technique.ts` is the exhibit's half: the numbers it picks, what each break-it switch does to them, and the flight.

The chains are baked by `tools/bake/src/lod.ts` with the meshopt simplifier from three's addons: halves of the model
down to about a dozen triangles, then its bounding box. Each chain here also ends in nothing at all, with the object's
whole size as that level's error: a thing smaller than the allowed error is not drawn.

three's `LOD` object is not used, and every mesh has `frustumCulled = false`. A level is one instanced draw per kind,
and choosing a level is writing an object's number into a different stretch of the slot list (D12).

## Targets

- Headline: at a kilometre, under 1% of the triangles of level 0, with at most a handful of pixels different from
  drawing everything in full.
- Budgets at risk: draw calls (one per level of each kind in use: up to 84, usually 40 to 60), main-thread script (the
  selection visits all 50,000 objects every frame), and triangles with LOD off (5.27 million).

## Spikes

None. The simplifier was checked in the installed three first: `examples/jsm/libs/meshopt_simplifier.module.js` is
meshoptimizer 1.1 in r187.

## Prediction (before building)

_For the human._

## Measurements

| Device                                          | Headline number                             | CPU ms                     | GPU ms | Notes                                                                                                                                                                                                                 |
| ----------------------------------------------- | ------------------------------------------- | -------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, SwiftShader, WebGL 2 (agent) | triangles drawn 27,880 of 5,266,771 at 1 km | choosing levels 1.9 to 3.9 | n/a    | Software rendering on a cloud VM. The selection time is real CPU work; frame time means nothing                                                                                                                       |
| iPhone 18 Pro Max                               | 1,813,431 of 5,266,771 triangles drawn      | 5.0                        | 4.5    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. distanceM 4, switches 0, fading 0, dropped 145, selectMs 2.95, drawCalls 59, triangles 1,813,434 |
| Reference phone 2                               |                                             |                            |        |                                                                                                                                                                                                                       |

Counts from the capture shots (960 x 540, seed 1, 50,000 objects, one pixel allowed):

| Shot                       | Distance | Triangles drawn | Draw calls | Too small to draw | Switches a second | Fading |
| -------------------------- | -------- | --------------- | ---------- | ----------------- | ----------------- | ------ |
| hook                       | 4 m      | 1,372,958       | 62         | 2,652             | 0                 | 0      |
| hook, phone (390 x 844)    | 4 m      | 1,942,388       | 57         | 20                | 0                 | 0      |
| mid                        | 69 m     | 797,584         | 43         | 10,557            | 0                 | 0      |
| far                        | 1,000 m  | 27,880          | 11         | 47,212            | 0                 | 0      |
| LOD off, any distance      |          | 5,266,771       | 20         | 0                 | 0                 | 0      |
| steady (hysteresis on)     | 100 m    | 623,367         | 33         | 15,812            | 0                 | 0      |
| hysteresis off             | 100 m    | 431,376         | 33         | 24,914            | 112               | 23     |
| mid-flight, cross-fade on  | 45 m     | 1,037,738       | 52         | 6,893             | 2,380             | 1,190  |
| mid-flight, cross-fade off | 45 m     | 970,207         | 49         | 6,893             | 2,380             | 0      |

Three things in that table are the technique at work. Hysteresis costs triangles: with it, objects in the band keep
their finer level, so the steady shot draws more than the one with hysteresis off. The portrait phone draws more than
the desktop at the same distance, because the error is judged against the canvas's height and the phone's is taller. And
with the cross-fade on, an object in mid-switch is drawn at both levels, which is the difference between the last two
rows.

### Is the picture the same?

The capture compares a shot with LOD against the same shot with everything in full, pixel by pixel (D30's check):

| Distance | Pixels of 518,400 that differ at all | By more than 16 of 255 |
| -------- | ------------------------------------ | ---------------------- |
| 69 m     | 69,896                               | 46,939                 |
| 1,000 m  | 1,923                                | 1,386                  |

Not the same pixels, then, and the catalogue's "the picture does not change" needs the human's eye, not this count. At
69 m the town fills the frame and nearly every pixel is an edge of something; moving an edge by under a pixel changes
the pixel. At a kilometre the whole town is about 3,000 pixels of speckle, and it is speckle either way. What the
comparison did catch, twice, was real: see "What the comparison found" below.

### The chains

From `npm run bake`. Each cell is triangles, error in the model's own units, and kilobytes. Level 0 is the model in
`kit.bin`; the rest are in `kit-lods.bin` (597 kB for all 63).

| Model         | Level 0              | Level 1            | Level 2            | Level 3            | Level 4          | Level 5          | Level 6          |
| ------------- | -------------------- | ------------------ | ------------------ | ------------------ | ---------------- | ---------------- | ---------------- |
| `base`        | 60 · 0.000 · 3.4     | 30 · 0.000 · 1.8   | 14 · 0.000 · 1.0   |                    |                  |                  |                  |
| `bench`       | 44 · 0.000 · 2.8     | 10 · 0.060 · 0.7   |                    |                    |                  |                  |                  |
| `box_A`       | 32 · 0.000 · 2.2     | 16 · 0.000 · 1.1   | 10 · 0.003 · 0.7   |                    |                  |                  |                  |
| `box_B`       | 20 · 0.000 · 1.3     | 10 · 0.036 · 0.7   |                    |                    |                  |                  |                  |
| `building_A`  | 435 · 0.000 · 28.1   | 217 · 0.044 · 14.9 | 107 · 0.159 · 8.5  | 10 · 0.325 · 0.7   |                  |                  |                  |
| `building_B`  | 586 · 0.000 · 37.9   | 292 · 0.047 · 19.7 | 146 · 0.117 · 11.5 | 10 · 0.175 · 0.7   |                  |                  |                  |
| `building_C`  | 666 · 0.000 · 42.5   | 333 · 0.044 · 21.3 | 166 · 0.117 · 12.0 | 10 · 0.175 · 0.7   |                  |                  |                  |
| `building_D`  | 848 · 0.000 · 54.4   | 424 · 0.060 · 28.4 | 212 · 0.117 · 16.2 | 10 · 0.175 · 0.7   |                  |                  |                  |
| `building_E`  | 950 · 0.000 · 60.6   | 474 · 0.060 · 32.4 | 237 · 0.133 · 18.5 | 116 · 0.272 · 8.9  | 10 · 0.325 · 0.7 |                  |                  |
| `building_F`  | 1,097 · 0.000 · 69.5 | 547 · 0.066 · 35.6 | 274 · 0.118 · 20.7 | 137 · 0.214 · 10.0 | 10 · 0.375 · 0.7 |                  |                  |
| `building_G`  | 1,053 · 0.000 · 67.3 | 525 · 0.064 · 35.1 | 255 · 0.124 · 19.7 | 131 · 0.202 · 10.2 | 10 · 0.525 · 0.7 |                  |                  |
| `building_H`  | 1,333 · 0.000 · 84.8 | 665 · 0.066 · 42.6 | 329 · 0.118 · 23.8 | 161 · 0.202 · 10.6 | 10 · 0.728 · 0.7 |                  |                  |
| `bush`        | 72 · 0.000 · 3.0     | 36 · 0.028 · 1.6   | 18 · 0.047 · 1.6   | 10 · 0.109 · 0.7   |                  |                  |                  |
| `car_sedan`   | 1,222 · 0.000 · 55.7 | 610 · 0.008 · 32.5 | 305 · 0.020 · 18.3 | 152 · 0.041 · 11.4 | 70 · 0.084 · 6.0 | 10 · 0.211 · 0.7 |                  |
| `car_taxi`    | 1,256 · 0.000 · 59.0 | 628 · 0.008 · 34.1 | 314 · 0.020 · 19.7 | 156 · 0.042 · 11.9 | 68 · 0.085 · 5.8 | 39 · 0.155 · 3.4 | 10 · 0.276 · 0.7 |
| `dumpster`    | 126 · 0.000 · 8.0    | 63 · 0.028 · 3.6   | 30 · 0.064 · 1.9   | 10 · 0.077 · 0.7   |                  |                  |                  |
| `firehydrant` | 180 · 0.000 · 7.9    | 89 · 0.015 · 4.4   | 45 · 0.018 · 3.0   | 22 · 0.027 · 1.5   | 10 · 0.065 · 0.7 |                  |                  |
| `streetlight` | 176 · 0.000 · 7.0    | 88 · 0.008 · 4.8   | 44 · 0.013 · 3.2   | 10 · 0.230 · 0.7   |                  |                  |                  |
| `trash_A`     | 18 · 0.000 · 0.6     | 10 · 0.050 · 0.7   |                    |                    |                  |                  |                  |
| `trash_B`     | 18 · 0.000 · 0.6     | 10 · 0.035 · 0.7   |                    |                    |                  |                  |                  |
| `watertower`  | 146 · 0.000 · 8.1    | 73 · 0.045 · 5.1   | 36 · 0.061 · 2.6   | 10 · 0.222 · 0.7   |                  |                  |                  |

A building is about two units wide, so its last simplified level is wrong by a tenth of its width and its box by up to a
third. Every chain ends in the ten-triangle box. In E06 each also ends in nothing, with the model's diagonal as the
error.

### What the comparison found

Three defects in the bake, none of which any error figure showed. Each is fixed, and D35 has the detail.

1. **Roofs painted as walls.** After a collapse across a colour boundary, a roof triangle could be left with two wall
   corners and took the wall's colour.
2. **Roofs missing.** Pushed to 80 triangles, the tallest building lost its roof altogether. The simplifier's error for
   that level was 0.49: true as a distance, and a hole as a picture.
3. **Boxes too colourful.** A box's face took the commonest colour of the wall it replaced, and a wall of solid brick is
   redder than a wall of brick and windows. A face now takes the average colour, matched to the palette.

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open.

## For the device pass

Only a phone (or at least a real GPU) can answer these:

- The catalogue's test: at one pixel of allowed error, flying out and in, can a switch be seen without the Lens? Look at
  roofs and at the moment a building becomes a box. If it can, at what allowed error does it stop?
- "Choosing levels" on the HUD is the selection loop over all 50,000 objects. It is 2 to 4 ms in headless Chromium on
  the agent's machine, and the whole script budget is 5 ms. What is it on each phone?
- Cross-fade on: does the dither crawl or sparkle during the 0.3 s? Cross-fade off: are the pops plain?
- Hysteresis off, camera left alone at about 100 m: does the town shimmer? "Switches a second" should be in the
  hundreds, and 0 with it on.
- LOD off at a kilometre: 5.27 million triangles for 3,000 pixels of town. Does the frame-time strip show it?
- One thumb, portrait and landscape: the stick flies in and out and circles; a drag orbits. Does it feel right?
- The rings and labels under the wipe: readable in daylight? Do the labels collide with the HUD in portrait?
- Everything on the WebGPU backend: every check so far ran on WebGL 2 (D13).

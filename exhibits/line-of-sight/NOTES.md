# E5.8 Line of Sight

Teaches: a shadow is a second question, asked from where the first ray landed: can the light be seen from here? Needs:
basic

## Beats

- Hook: E5.4's town at dusk, ray traced. No triangle of it is drawn. The red wall's shadow is sharp at its foot and soft
  at its far edge, and it turns slowly until it is touched. The headline is "rays this frame": the picture's pixels
  times the rays each sends while the view moves, and 0 as soon as it holds still.
- Reveal: Freeze, and the view flies out. The town is traced again from outside. The camera is an eye and a screen with
  its picture on it; a ray leaves it through each of 10 by 6 squares and stops where it landed, in the color it found.
  From each landing two lines run towards the sun: solid and sun colored where the line gets away, orange and dashed
  where a box stopped it, ending at that box. One ray is lit white, and its boxes appear in the order it asked them, ten
  a second: yellow for a box it went inside, red and dashed for one it missed, green for the one it stopped on; then all
  its rays to the sun. Tap near a ray's end to follow another.
- Break it: Second ray off. Nothing asks the sun, every wall is painted as lit, and the town looks like a diagram. "Rays
  a pixel" falls from 5 to 1, so the same budget buys five times the pixels. The second switch, Off the surface, starts
  the ray to the sun exactly where the first one landed: the wall it is leaving stops it about half the time, in bands
  and speckles, and "rays that reached the sun" falls from 58% to 15% in the capture.
- Play: The sun's width, 0 to 0.2 of its distance: a point gives knife edges, a wide sun gives soft ones with more grain
  from the same rays. Rays to the sun a pixel, 1 to 8: finer grain, and a smaller picture, because the budget is in
  rays. Steps a walk may take.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts`, in four steps. `land`: where the first ray stopped, which wall of the box that is, and a step of 1
cm off it. `sunPoint`: a point of the sun for this pixel and this ray, from `core/hash.ts`, so the same pixel always
looks at the same points. `blocked`: E5.7's walk, stopping at the first box met, since any box answers. `askTheSun`:
several of those; the share that arrive multiplies the sun's light on that pixel. The first ray's walk is E5.7's and is
`walkRay` in `core`.

The shader is `gfx/ray-town.tsl.ts`, the same one E5.7 uses with no rays to the sun; its reference in script is
`core/ray-light.ts`, and a test holds `technique.ts` to that reference pixel for pixel.

## Trace sizes

The budget is in rays (D80): 185,000 a millisecond on the iPhone, warm, for 4 ms of the frame, so 740,000 rays a frame.
A pixel here costs one first ray and one for each ray to the sun, so the trace target is as many pixels as 740,000
divided by that, in the canvas's shape, and never more than the canvas has. `traceSize` in `core/ray-budget.ts`.

| Rays to the sun | Rays a pixel | iPhone, 880 by 1,532 | Desktop, 960 by 540 | A capture, `budget=648000` |
| --------------- | ------------ | -------------------- | ------------------- | -------------------------- |
| none (break it) | 1            | 651 by 1,135         | 960 by 540          | 960 by 540                 |
| 1               | 2            | 461 by 802           | 811 by 456          | 759 by 427                 |
| 2               | 3            | 376 by 655           | 662 by 372          | 620 by 348                 |
| 4, the default  | 5            | 291 by 507           | 512 by 288          | 480 by 270                 |
| 8               | 9            | 217 by 378           | 382 by 215          | 357 by 201                 |

A sky pixel sends no ray to the sun, so "rays this frame" counts what the budget allowed for, which is a little more
than were walked. While frozen the observer's view is a second trace of the same size, traced only when the observer
moves, and its rays are counted too: a frame in which both are traced spends twice the budget.

## Track R's rules, as this exhibit keeps them

1. _Rays are a budget._ Above. "Rays this frame" is the headline.
2. _Settle, then stop._ Neither picture is traced again until its camera, its size or a control changes. The grain is a
   hash of the pixel, so a picture traced again from the same place is the same picture.
3. _Every loop ends._ A walk has at most 512 steps, fewer with the slider; there are at most eight rays to the sun. A
   pixel any of whose walks ran out is hatched yellow and black, and the HUD counts them over 576 sampled pixels. At 512
   steps none is cut off.
4. _Script is the reference._ A capture draws each pixel's box, how many of its rays reached the sun and how many of its
   walks were cut off, reads that back and compares it with `core/ray-light.ts` for every pixel. 0 pixels differ in
   every shot, the speckled one included, on WebGL 2 and on WebGPU (the `webgpu` shot).
5. _Nothing ahead of need._ No bounce, no adding-up of frames: those are E5.9's.

Things the brief did not say, or said differently, chosen here:

- _The sun is a square, not a disk_ (D82): sums and products only, so script and shader pick the same point to the bit.
- _The grain does not move._ Each pixel's points of the sun are fixed by its place in the picture. Averaging new points
  over frames is E5.9's lesson, and here it would mean never reaching "rays this frame 0".
- _E5.4's shadow map across a wipe was not built._ The brief lists it "for contrast". It needs E5.4's caster pass and
  town in this exhibit, and nothing in the lesson depends on it.
- _Two of each pixel's rays to the sun are drawn for the observer,_ and all of the lit ray's.
- _The Lens shows nothing here._ The reveal is the observer's view.
- _The speckles are mostly bands:_ on a flat wall the error in the hit point changes slowly, so whole rows fall on the
  wrong side together.

## Targets

- Headline: rays this frame equal to the budget while the view moves; 0 at rest.
- Done when: the soft edge reads at four rays to the sun a pixel on the phone, and both switches show their failure.
- Budgets at risk: fill. The picture is a fifth of the canvas's pixels on the iPhone; whether 291 by 507 stretched over
  880 by 1,532 reads as a picture is the phone's to say.

## Spikes

SR1 and SR2, answered on the iPhone on 2026-12-04 (D80).

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number         | CPU ms | GPU ms | Notes                                                                                                                                                                                                           |
| ------------------------------------ | ----------------------- | ------ | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software renderer | 0                       | n/a    | n/a    | Agent's capture, webgl2, shot `hook`: at rest; 648,000 rays, 5 a pixel, 0 unlike                                                                                                                                |
| Headless Chromium, software renderer | 0                       | n/a    | n/a    | Shot `webgpu`: the same on the WebGPU backend, 0 pixels unlike script                                                                                                                                           |
| Headless Chromium, software renderer | 0                       | n/a    | n/a    | Shot `unasked`: 1 ray a pixel, 518,400 rays (the whole canvas), 100% "reach" it                                                                                                                                 |
| Headless Chromium, software renderer | 0                       | n/a    | n/a    | Shot `speckled`: 14% of rays reach the sun, against 51% from the same view                                                                                                                                      |
| Headless Chromium, software renderer | 0                       | n/a    | n/a    | Shots `sharp` and `wide`: 2 and 9 rays a pixel, 0 unlike script; `cut`: 24 steps                                                                                                                                |
| iPhone                               | 0 rays this frame       | 1.0    | 0.5    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. lastRays 644,980, perPixel 5, sunSeen 57, cutOff 0, disagree 0, drawCalls 2, triangles 3   |
| iPhone                               | 738,050 rays this frame | 3.0    | 4.5    | Device pass 2026-12-17, webgpu, shot `moving`. Frame p50 17.0, p95 17.0, max 31.0 ms; 1 long of 601. Pixel ratio 2.00. lastRays 738,050, perPixel 5, sunSeen 33, cutOff 0, disagree 0, drawCalls 2, triangles 3 |

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured on a phone, untouched, by the device pass on the WebGPU backend (iPhone, 2026-12-17): 60 fps
at rest and while tracing; the `moving` shot's 738,050 rays a frame, a first ray and four to the sun for each traced
pixel, took 2.69 ms of GPU at p50 (3.11 at p95): about 274,000 rays a millisecond, inside the 4 ms the ray budget gives
(D80). Whether 291 by 507 stretched over the canvas reads as a picture is still an eye's to say.

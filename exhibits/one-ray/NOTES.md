# E5.6 One Ray

Teaches: a picture can be made by asking one question for every pixel: what is the nearest thing along this line? Needs:
basic

## Beats

- Hook: the square of E5.4's town at dusk, as the boxes its light bake sees. No triangle of the town is drawn. The
  picture arrives in squares 64 pixels across that halve every 0.6 s until they are pixels, and it turns slowly until it
  is touched. The headline is "rays this frame": the rays in the picture while the camera moves, and 0 as soon as it
  holds still, because a picture that would come out the same is not traced again.
- Reveal: Freeze, and the view flies out. The camera stays behind as an eye and a screen held 1.5 m in front of it. One
  ray leaves the eye through each square of the screen, up to 20 by 12 of them, and stops where it landed, in the color
  it found. One ray is lit white. Every box it asked is outlined: green for the answer, yellow for a box it met that was
  farther, red and dashed for a box it missed. Tap near a ray's end to light another.
- Break it: Nearest wins off. The last box asked wins: buildings behind the red wall are drawn over it. From outside,
  the rays run on through what they should have stopped at.
- Play: Pixel size, 1 to 64. At 48 the picture is 20 squares by 12 and every ray can be followed.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts`, in four steps: `pixelRay` makes the ray through a pixel from an eye and three vectors; `hitBox` asks
one box, by where the ray crosses the box's three pairs of walls; `traceRay` asks every box and keeps the nearest;
`shade` gives the color of the wall that was hit under the dusk sun and sky, with no shadow, since nothing asks whether
the sun can be seen from there. That question is E5.8's.

`src/one-ray.tsl.ts` is the same loop in the fragment stage, over a float data texture of three texels a box. It draws
into a target of its own size (`TraceFrame` in `gfx`), and the canvas shows that target stretched on a rectangle held in
front of the camera, so the frozen camera's inset is the traced picture too.

Track R's rules, as this exhibit keeps them:

1. _Rays are a budget._ The trace target is `traceSize(canvas / pixel size, 1 ray a pixel, 740,000)` (D80), so a phone
   with more pixels than the budget traces a smaller picture and stretches it. "Rays this frame" is the headline.
2. _Settle, then stop._ A frame in which the camera, the picture's size and the switch are what they were traces
   nothing. "Frames at rest" counts them.
3. _Every loop ends._ The loop runs once a box, a fixed count, so no walk can be cut off here. The counter and the
   hatching arrive with the walk, in E5.7.
4. _Script is the reference._ A capture draws a second picture of which box each pixel found, reads it back and compares
   it with `traceRay` for every pixel. "Pixels unlike script" is 0 in every shot, break-it included.
5. _Nothing ahead of need._ `core` gained the budget arithmetic; `gfx` gained the trace target and the dusk town's
   construction, which E5.4 now shares. The walk, the sampler and the adding-up are not here.

Things the brief did not say, or said differently, chosen here:

- _26 boxes, not all 506 near the square._ Street clutter lower than 1.2 m is left out. With it the reveal was a thicket
  of red outlines and nothing could be followed.
- _The wall is asked second, after the ground._ The order must not matter, and in the bake's own order (wall last) the
  break-it switch changed almost nothing from the hook's view.
- _"The square draws inside out"_ is, more exactly, far boxes drawn over near ones wherever they were asked later.
- _A ray's line is drawn in the hue it found, at full brightness._ In the true color of a dusk wall a line cannot be
  seen against that wall.
- _A tap, not a drag on the inset, picks the ray:_ in the observer's view the nearest ray's end to the tap; from the
  camera's own place the pixel under the tap. The choice is in the link.
- _"Rays this frame 921,600"_ was written before the budget: the headline tops out at 740,000 on any screen with more
  pixels than that, and at the canvas's own count below it.

## Targets

- Headline: rays this frame equal to the trace target while the view moves; 0 at rest.
- Done when: the reveal makes sense with captions hidden, and the phone holds 60 fps with a ray for every traced pixel.
- Budgets at risk: fill. 26 box tests for each of up to 740,000 rays is the whole cost, and it is all in the fragment
  stage.

## Spikes

SR1 and SR2, answered on the iPhone on 2026-12-04 (D80).

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number         | CPU ms | GPU ms | Notes                                                                                                                                                                                            |
| ------------------------------------ | ----------------------- | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Headless Chromium, software renderer | 0                       | n/a    | n/a    | Agent's capture, webgl2, shot `hook`: at rest; the picture took 129,600 rays, 26 each                                                                                                            |
| Headless Chromium, software renderer | 0                       | n/a    | n/a    | Every shot: 0 pixels unlike script, at 480 by 270 and at 20 by 12                                                                                                                                |
| iPhone                               | 0 rays this frame       | 1.0    | 0.5    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 27.0 ms; 1 long of 601. Pixel ratio 2.00. lastRays 128,996, tests 26, still 792, disagree 0, drawCalls 2, triangles 3 |
| iPhone                               | 739,211 rays this frame | 1.0    | 3.5    | Device pass 2026-12-17, webgpu, shot `moving`. Frame p50 17.0, p95 17.0, max 45.0 ms; 1 long of 603. Pixel ratio 2.00. lastRays 739,211, tests 26, still 0, disagree 0, drawCalls 2, triangles 3 |

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured on a phone, untouched, by the device pass on the WebGPU backend (iPhone, 2026-12-17): 60 fps
at rest and while tracing; the `moving` shot's 739,211 rays a frame, one for every traced pixel, took 1.56 ms of GPU at
p50 (1.77 at p95): about 474,000 rays a millisecond into 26 boxes, inside the 4 ms the ray budget gives (D80). One frame
of 45 ms in the ten seconds.

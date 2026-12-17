# E5.9 A Thousand Guesses

Teaches: light reaches a point from every direction, which is too many to ask. A path tracer asks one at random at each
bounce and averages the answers: the picture starts as noise, and the noise halves each time the samples quadruple.
Needs: basic

## Beats

- Hook: E5.4's square at dusk, path traced. It arrives as grain and clears while it is left alone; the headline,
  "guesses a pixel", climbs by one a frame to 1,024 and stops. The shadows are not black: the sky fills them, and the
  paving near the sunlit red wall is a little red.
- Reveal: Freeze, and the view flies out. The camera is an eye and a screen with its picture on it, and one pixel's last
  64 paths stand in the town: from the eye to where the first ray landed, then on to wherever the guess went, each path
  one bent line in the color of the light it brought back. Most leave for the sky and are drawn pale; some land on the
  sunlit wall and are red; a path that brought back nothing is dark and dashed. "The chosen pixel's paths that came back
  red" counts them. Tap a place in the town to see the paths of the pixel that looks at it.
- Break it: Average off. Each frame's guess replaces the picture instead of joining it, and the grain never clears: the
  noise number stays where one guess has it and "rays this frame" never falls to 0. The second break-it is Bounces at 0:
  a path stops where it first lands, and what the sun does not reach is black, which is E5.4 with Bounce off.
- Play: Bounces, 0 to 4. Each one costs two more rays a guess (the ray out, and the ray to the sun from where it lands),
  so the same budget buys fewer pixels. Move the camera and the count starts again from 0: the failure E5.10 answers.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts`, in five steps. `guessDirection`: a direction off a surface from two random numbers, more of them
near straight up, in the proportion that light counts for. `leave`: that direction turned to stand on a box's wall,
which is a choice of which number goes where. `followPath`: land, ask the sun as E5.8 does, pick a direction, go again;
a surface passes on only its own color's share of what is found after it. `fold`: one more guess into a running average.
`noiseBetween`: keep the even-numbered guesses' average and the odd-numbered ones' apart, and how much they differ is
how wrong the picture still is.

The shader is `gfx/ray-path.tsl.ts` and its reference in script is `core/ray-path.ts`; a test holds `technique.ts` to
that reference path for path. The averages are `gfx/path-tracer.ts`: two of them, each a pair of half-float targets, new
into old.

## Trace sizes

The budget is in rays (D80): 740,000 a frame on the iPhone. One guess for one pixel is two rays for each surface the
path may land on: the ray that gets there, and the ray from there to the sun.

| Bounces        | Rays a pixel a guess | iPhone, 880 by 1,532 | Desktop, 960 by 540 | A capture, `budget=129600` |
| -------------- | -------------------- | -------------------- | ------------------- | -------------------------- |
| 0 (break it)   | 2                    | 461 by 802           | 811 by 456          | 339 by 190                 |
| 1, the default | 4                    | 325 by 567           | 573 by 322          | 240 by 135                 |
| 2              | 6                    | 266 by 463           | 468 by 263          | 195 by 110                 |
| 3              | 8                    | 230 by 401           | 405 by 228          | 169 by 95                  |
| 4              | 10                   | 206 by 358           | 362 by 204          | 151 by 85                  |

A path that leaves for the sky stops asking, so "rays this frame" counts what the budget allowed for, which is more than
were walked. These rays are scattered, not the first rays SR2 timed: whether 740,000 of them fit in 4 ms is the phone's
to say (the roadmap's open risk).

## Track R's rules, as this exhibit keeps them

1. _Rays are a budget._ Above.
2. _Settle, then stop._ At 1,024 guesses a pixel the tracing stops and "rays this frame" is 0 until the camera, the size
   or a control changes. The gallery card stops at 256. With Average off it does not stop: that is the break-it.
3. _Every loop ends._ A path leaves a surface at most four times; a walk has at most 512 steps, fewer with the slider. A
   pixel any of whose walks was cut off is hatched, and the HUD gives their share of 4,096 sampled pixels.
4. _Script is the reference._ A capture draws, for each pixel's first path, the boxes of its first two landings, what
   the sun answered at each and the walks cut off, reads that back and compares it with `core/ray-path.ts`. 0 pixels
   differ in every shot, on WebGL 2 and on WebGPU. The paths drawn for the observer are script's, for the same pixel and
   the same guess numbers the shader traced.
5. _Nothing ahead of need._ The averages and the table of directions arrived here. Nothing is kept from one view to the
   next: that is E5.10's.

Things the brief did not say, or said differently, chosen here (D84):

- _A path's direction is read from a table of 4,096,_ not worked out with a sine at each bounce, so that script and
  shader follow the same path to the bit.
- _"Noise" is the mean difference in shown brightness between the two averages,_ over a 64 by 64 grid of pixels, as a
  percentage of full brightness. It is read back from the GPU, so it lags the picture by a frame or two.
- _The second break-it is the Bounces control at 0,_ not a switch of its own.
- _The observer's backdrop is E5.8's picture of the town_ (one ray and one to the sun), traced when the observer moves.
- _The camera does not turn by itself:_ a moving view never gets past its first guess. The gallery card holds still
  until it settles, waits, and then looks from a little further round.
- _The first ray goes through the middle of its pixel every time._ Edges stay stair-stepped; in exchange every guess of
  a pixel lands on the same spot first, which is what the reveal shows.
- _With Average off and reduced motion asked for,_ a new guess is shown twice a second and not every frame.

## Targets

- Headline: guesses a pixel, to 1,024. Noise about 2% at 4 guesses, 1% at 16, 0.5% at 64 in the capture.
- Done when: at the size the ray budget allows, the red reads within a second of standing still on the phone, and the
  noise number halves between 64 samples and 256.
- Budgets at risk: the rays (above); four half-float targets to add frames into, on a phone, which the device pass has
  only measured on WebGPU.

## Spikes

SR1 and SR2, answered on the iPhone on 2026-12-04 (D80). SR2 timed first rays only.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number    | CPU ms | GPU ms | Notes                                                                                                                                                                                                           |
| ------------------------------------ | ------------------ | ------ | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software renderer | 64                 | n/a    | n/a    | Agent's capture, webgl2, shot `hook`: 240 by 135, 4 rays a guess, noise 0.5%, 0 unlike                                                                                                                          |
| Headless Chromium, software renderer | 4                  | n/a    | n/a    | Shot `grain`: noise 2.0%. Shot `webgpu`, 16 guesses on WebGPU: noise 0.8 to 1.0%, 0 unlike                                                                                                                      |
| Headless Chromium, software renderer | 16                 | n/a    | n/a    | Shot `last`, Average off: noise 2% and more after 16 guesses, where the average has under 1%                                                                                                                    |
| Headless Chromium, software renderer | 16                 | n/a    | n/a    | Shot `direct`, no bounces: 2 rays a guess, no path red. Shot `cut`, 24 steps: most hatched                                                                                                                      |
| iPhone                               | 64 guesses a pixel | 1.0    | 0.7    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 24.0 ms; 0 long of 603. Pixel ratio 2.00. rays 0, perPixel 4, noise 0.47, cutOff 0, red 5, disagree 0, drawCalls 2, triangles 3      |
| iPhone                               | 1 guesses a pixel  | 1.0    | 11.8   | Device pass 2026-12-17, webgpu, shot `moving`. Frame p50 17.0, p95 17.0, max 22.0 ms; 0 long of 602. Pixel ratio 2.00. rays 737,424, perPixel 4, noise 0, cutOff 0, red 0, disagree 0, drawCalls 2, triangles 3 |

## What surprised me

## Explanation, in my own words

## Device quirks found

Measured on a phone, untouched, by the device pass on the WebGPU backend (iPhone, 2026-12-17): 60 fps at rest and in the
`moving` shot. While it traces, 737,424 scattered rays a frame take 7.42 ms of GPU at p50 (8.24 at p95), about 99,000
rays a millisecond: nearly twice the 4 ms the ray budget gives (D80), and about half the rate SR2 measured for first
rays. The pass that shows the picture took a further 3.90 ms, so the GPU frame was 11.8 ms. At rest the noise number
read 0.47 at 64 guesses and "red" 5. Still for a hand and an eye: whether the picture clears and the red reads within a
second of standing still; the noise number at 64 and at 256 guesses; "rays" in the HUD's strip while it clears, at one
bounce and at four; that "rays this frame" reaches 0 and the phone cools; Average off, for flicker; the tap that picks a
pixel, in both views; and the same on WebGL 2, where half-float targets need an extension.

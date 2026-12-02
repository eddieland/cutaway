# E02 The Frozen Frustum

Teaches: frustum culling: six plane tests against a bounding volume decide whether an object is submitted at all. Needs:
basic

## Beats

- Hook: an autopilot walks the streets of a town of 50,000 objects. The HUD reads "drawn N of 50,000" (about 4,000 to
  6,500 at the defaults, depending on the screen's shape).
- Reveal: Freeze. The view glides up and behind and looks back at a glowing pyramid: solid town inside, red wire boxes
  outside, false positives hatched yellow. The stick, a second finger, right-drag or A and D turn the frozen camera and
  the wedge sweeps. A second view shows what the frozen camera itself draws.
- Break it: Culling off. "Drawn 50,000 of 50,000", tests per frame drops to 0, triangles jump about tenfold.
- Play: field of view (20 to 100 degrees), far plane (10 to 150), and "test each object as a sphere or box". The "false
  positives" counter is the number of objects that pass the sphere test although their box is outside the frustum; it
  reads 0 with boxes.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`technique.ts`: plane extraction from the view-projection matrix (Gribb-Hartmann, with the WebGPU and WebGL near
planes), sphere and box tests, one loop over typed arrays that sorts indices into "kept" and "rejected", and a second
pass that flags sphere-only survivors. three's culling is off (`frustumCulled = false` on every mesh).

How the result reaches the GPU: the loop writes a slot list (instance indices). Each model's draw reads its instances
through that list from a data texture, so culling is "write a shorter list" and one upload of 4 bytes per object.

## Targets

- Headline: 50,000 tests in 2 ms or less on the reference phones.
- Budgets at risk: main-thread script (the cull loop), draw calls (20 with culling on), and triangles when culling is
  off (5.27 million at seed 1).

## Spikes

None for this exhibit.

## Prediction (before building)

_For the human. Not written before this build; see "What surprised me" if that matters to you._

## Measurements

| Device                                          | Headline number       | CPU ms               | GPU ms | Notes                                                                                                                                                                                               |
| ----------------------------------------------- | --------------------- | -------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, SwiftShader, WebGL 2 (agent) | drawn 4,812 of 50,000 | cull loop 0.9 to 1.6 | n/a    | Software rendering on a cloud VM. The cull time is real CPU work; frame time is not meaningful.                                                                                                     |
| iPhone 18 Pro Max                               | 1,668 of 50,000 drawn | 3.0                  | 1.4    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 25.0 ms; 0 long of 602. Pixel ratio 2.00. tested 50,000, falsePositives 22, cullMs 1.21, drawCalls 20, triangles 194,350 |
| Reference phone 2                               |                       |                      |        |                                                                                                                                                                                                     |

Counts from the capture shots (960 x 540, seed 1): hook draws 5,288; box mode draws fewer and flags 0; culling off draws
50,000.

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open.

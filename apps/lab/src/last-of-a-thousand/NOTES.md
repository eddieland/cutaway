# Last of a Thousand

Run `npm run dev` and open `/last-of-a-thousand.html`. The production rewrite also accepts `/last-of-a-thousand`. The
grid defaults to seed 8. Append `?seed=27` for a different field on the same road. Restarting repeats the seed.

The car accelerates on its own. Use the arrows or A/D to steer and Down, S or Space to brake. Press R to restart, P to
pause and M to mute. On a standard gamepad use the bottom button to start, the left stick or D-pad to steer, the left
trigger to brake, Start to pause and the top button to restart. Touch uses the steering arrows on the left and the brake
on the right.

## Where a place comes from

- `course.ts` integrates heading in two-meter steps. Both the renderer and the drivers read the same center line. Taking
  the inside reduces the distance needed to get around a bend.
- `race.ts` advances all 999 opponents on every 60 Hz tick. Each makes decisions at 10 Hz, staggered across six groups.
  Cars near the player also steer around trouble and resolve contact. Sorting by distance after the shoves gives the
  rank. No car is recycled.
- Follow a car until the gauge turns cyan and steer out of its wake. The first pair of cyan arrows is a cue to make that
  move. Hitting the car ahead or putting the outer wheels in the dirt costs the tow.
- The standalone page uses three's WebGL 2 renderer. The instanced batches share a palette shader. Distance selects
  wheel detail, body detail and tree silhouettes. The static terrain and its shadow map use track coordinates. The scene
  only moves the draw range along the ribbon.
- The picture and Web Audio mixer consume race state. Neither can advance a car. The resolution governor can lower the
  drawing buffer during play without changing the controls or the simulation.

## Replay the comparison

Run `node tools/last-of-a-thousand/src/bot.ts 50` from the repository root. Each driver gets the same 50 grids, one
10,800-tick race per grid. Both use automatic throttle and steer through the same input as the player. The gap finder
estimates closing speeds, aims for wakes and prefers open inside lines. The cruiser steers away from the grass but
ignores traffic.

| Driver     | Mean place | Median | Best | Worst | Wins |
| ---------- | ---------: | -----: | ---: | ----: | ---: |
| Gap finder |       86.1 |     89 |    1 |   203 |    1 |
| Cruiser    |      464.4 |    471 |  342 |   638 |    0 |

The gap finder finished ahead in 50 of 50 pairs. Its smallest lead was 238 places. These are steering comparisons. A
human has less precise information and less time to react.

For a visual check, the gap finder on seed 8 passes through midfield near 100 seconds and finishes 141st. Check the
first crest for the long view, the first lane change for the wake and the late packs for side contact.

## Input and motion checks

Run `node tools/last-of-a-thousand/src/touch.ts` with Playwright Chromium installed. It drives the browser at 390 × 844,
844 × 390 and 1440 × 900. It supplies frame timestamps so a race can finish quickly. Chromium delivers the touch events
and decides where each click lands. The test reads the game through a Vite plugin used only during this check. See
[the driving audit](FEEL.md) for the problems these checks cover and the limits of software rendering.

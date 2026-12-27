# Replaying a swim

Open `/sunloop.html` on the lab dev server. The short public route is `/sunloop`. The game prefers WebGPU, can fall back
to WebGL 2 and accepts `?gl` to force it. The title and About both belong to the game page. No gallery entry.

All durations and cue times live in [pace.ts](../../apps/lab/src/sunloop/pace.ts). The simulation runs 60 ticks per
second. The sixteen cues use seconds on the tide. Each first visit can spend ticks without advancing that tide. A second
visit buys no more time. The tide ends at 402 seconds. The swimmer can spend 79 more with all seven holds. The wheel
always costs time on the running clock. It can never earn a hold.

## The clock

Add `?lab` to start paused and expose [controls.ts](../../apps/lab/src/sunloop/controls.ts) on `window.sunloop`. These
controls are loaded only behind the query flag. The example below asks for the boat half a minute into a swim, then
renders the first moment under the mast. Time arguments are elapsed swimmer time, including reprieves.

```js
const lab = window.sunloop
lab.start(0.5, [{ at: 30, visit: 'boat' }])
lab.until(40)
const phone = lab.frame(390, 844)
const desktop = lab.frame(1440, 900)
console.log(phone.drawCalls, phone.triangles, phone.frameCalls, phone.textureMiB)
```

- `start(minutes, choices)` resets the swim, queues choices in stable time order, steps to the requested minute and
  stays paused. Each `at` is in seconds. Events run before the first tick beginning at that time.
- `step(count = 1)` and `until(seconds)` run the same tick as live play without drawing. Use `start` to go back.
- `pause(false)` resumes. `pause()` stops. A hidden tab or open menu suspends the live loop.
- `frame(width, height, simple = currentSetting)` draws once at exactly those pixels and returns the canvas PNG as
  `url`, plus backend and render counters. The HUD is HTML outside the canvas. The setting and dimensions persist until
  another call or window resize.
- Choices accept `visit` with `boat`, `pier`, `pen`, `bell`, `kite`, `dive`, `float` or `null` to leave. `keys` updates
  any of `forward`, `side`, `turn`, `tilt`, `yaw`, `pitch`, `guide` and `diving`. Angles are radians. A `pull: true`
  event has the same reach and air checks as touching the wheel.
- Read `lab.swim.clock.timeS` for elapsed seconds and `lab.swim.time` for tide seconds. The difference is deliberate.

## Reading the measurements

`drawCalls` and `triangles` include the extra views and post processing. `frameCalls` counts renderer calls. Texture MiB
estimates the working set after visiting both surface and deep water. The two paintings, capillary slopes, caustic
ridges and tissue include mip levels. The two shadow targets, the reflected and refracted views include depth. Full
quality adds a four-sample half-float color target, depth, resolve and a small bloom target. This estimate excludes
geometry, shaders, browser presentation, driver overhead and padding.

## Clock and sound

In a no-draw Chromium run, the real Web Audio graph ran to the last tick. We drove the swimmer from
`AudioContext.currentTime`, held course, dived at submerged targets and let go to glide or float. The swimmer earned 33
rings with no visits. The sound clock reached 402.03 seconds at tick 24,120. There were six intervals longer than six
simulation ticks, the worst twelve ticks, with software rendering jobs on the same host. This checks scheduling against
audio time. The headless audio clock itself ran slower than wall time under load.

The first change came just after ring thirteen. The long shallow dive at 1:43 left little air for the anchor pull at
2:00. Letting go at 3:08 and holding still at 3:25 gave the breathing room the next chase needed. The tow arrived at
4:17. The last three deliveries followed close together before the sand ran out at 4:46. The slow part of that route is
the swim back from 5:07 to 5:30. Keep that stretch long enough to notice how little ground the swimmer gains. The last
84 seconds start at 5:18 on the tide, including the overlap with the return.

A separate level check rendered the graph in six-second blocks at 24 kHz. The highest absolute left-channel sample was
0.306. The last block had a peak of 0.005. Neither test tells us how a phone reproduces the 41 Hz note, or how the
breath and movement feel together at speed. The players in [the cove test](PLAYTEST.md) played silently.

## Eleven pairs

Take a new swim for each pair. The opening uses `guide: true` from the start. Use the boat, pier or float visit at 30
seconds for views on the deck, at the ladder or in the descent. All other views start still. To place the eye for a
study after advancing the clock, use `Object.assign(lab.swim, { x, y, z, pitch, yaw })` immediately before drawing.
Positive pitch looks up. At the wheel also set `diving: true`, call `lab.swim.hand.take(lab.swim)` and advance 136
ticks.

| View                  | Elapsed seconds |      x |     y |   z | Pitch |    Yaw |
| --------------------- | --------------: | -----: | ----: | --: | ----: | -----: |
| Opening               |            1.12 |        |       |     |       |        |
| Beach                 |              18 |      5 |       |  20 |  0.07 |   −2.8 |
| Ladder · pier         |              43 |        |       |     |       |        |
| School                |              10 |      1 | −1.74 |   5 |     0 |  −0.25 |
| Window                |              13 |      1 | −3.28 |   4 |  1.48 |      0 |
| Deck · boat           |              40 |        |       |     |       |        |
| Cove                  |              35 | −17.33 | −3.15 |   8 | −0.03 | −1.571 |
| Wheel                 |  35 + 136 ticks | −17.33 | −3.15 |   8 | −0.03 | −1.571 |
| First drop · boat     |             351 |        |       |     |       |        |
| Under the mast · boat |             380 |        |       |     |       |        |
| Last light · float    |             394 |        |       |     |       |        |

Leave blank coordinates untouched. The poses at the beach and in the cove are camera studies, independent of the route.
Dimensions are canvas pixels. No hardware frame times have been inferred from the headless renderer.

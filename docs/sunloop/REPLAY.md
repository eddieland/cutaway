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

### Measurements after the still review

These are complete frames from Chromium software rendering. The opening, beach through wheel and Lower detail use
WebGPU. The three stages of the descent, the five additional routes and the injured swimmer use WebGL 2. Both backends
drew the descent. The table uses the WebGL 2 shots that include the final blend into the dark.

Counts cover every view rendered for a frame. Both sizes gave the same counts wherever we drew a pair. The last columns
estimate texture storage for a 390 × 844 or 1440 × 900 canvas. A dash means that size was not sampled.

| View                      | Draws | Triangles | Renderer calls | Phone MiB | Desktop MiB |
| ------------------------- | ----: | --------: | -------------: | --------: | ----------: |
| Opening                   |   130 | 5,504,096 |              9 |     113.7 |       169.3 |
| Beach                     |   130 | 5,504,096 |              9 |     113.7 |       169.3 |
| Ladder                    |   125 | 5,424,476 |              9 |     113.7 |       169.3 |
| School                    |   103 | 4,057,080 |              8 |     113.7 |       169.3 |
| Window                    |   103 | 4,057,080 |              8 |     113.7 |       169.3 |
| Deck                      |   115 | 4,530,903 |              9 |     113.7 |       169.3 |
| Cove                      |    97 | 4,173,243 |              8 |     113.7 |       169.3 |
| Wheel                     |   101 | 4,179,803 |              8 |     113.7 |       169.3 |
| First drop                |    64 | 1,997,099 |              8 |     113.7 |       169.3 |
| Under the mast            |    70 | 1,998,635 |              8 |     113.7 |       169.3 |
| Last light                |    27 |   766,281 |              4 |     113.7 |       169.3 |
| Bell · 373 s              |    70 | 1,998,635 |              8 |     113.7 |           — |
| Pier · 385 s              |    70 | 1,998,635 |              8 |     113.7 |           — |
| Pen · 379 s               |    76 | 2,000,363 |              8 |     113.7 |           — |
| Dive · 373 s              |    74 | 2,007,275 |              8 |     113.7 |           — |
| Kite · 377 s              |    70 | 1,998,635 |              8 |     113.7 |       169.3 |
| Fourth pull · 62.27 s     |   114 | 4,183,948 |              8 |     113.7 |       169.3 |
| Alongside · 74.97 s       |   125 | 4,790,838 |              9 |     113.7 |           — |
| Two prints · 76.37 s      |   130 | 4,796,043 |              9 |     113.7 |       169.3 |
| Lower detail · opening    |   105 | 2,568,737 |              6 |      24.9 |        24.9 |
| Lower detail · school     |    78 | 1,728,313 |              5 |      24.9 |           — |
| Lower detail · last light |    25 |   477,709 |              2 |      24.9 |           — |
| Lower detail · ladder     |   101 | 2,505,041 |              6 |      24.9 |           — |
| Lower detail · beach      |   105 | 2,568,737 |              6 |      24.9 |           — |

The figures count submitted triangles. For example, a boat seen in a shadow, a reflection and the main image contributes
its geometry three times. On the opening stroke the full view draws 5,504,096. Lower detail drew 3,525,433 in `e6bbaab`.
In `5b66c7c` it draws 2,568,737 with the same camera, a further 27% reduction. The school still has 54 fish. Lower
detail simplifies the fins, pier hardware, ropes, sand and deep folds. We checked the full-detail position, pigment,
normal and index buffers of the school, posts and beach against the previous versions. They are byte-identical. After
switching from Lower detail to full, the opening PNGs at both sizes also matched the earlier full-quality captures byte
for byte.

For the single-route pictures visit the named stop at 30 s and draw at the indicated time. For the last three story
pictures use the same swim from the following steps. This starts in the cove and uses the air checks, two dives, four
efforts and the real boarding delay. It never sets the state of the hand or the prints.

```js
const lab = window.sunloop
lab.start(0.6)
const s = lab.swim
Object.assign(s, { x: -16.3, z: 9.2, yaw: -1.25, pitch: -0.21, diving: true })
lab.step(108)
s.hand.take(s)
lab.step(240)
s.hand.take(s)
lab.step(240)
s.kickUp()
lab.step(420)
s.diving = true
lab.step(144)
s.hand.take(s)
lab.step(240)
s.hand.take(s)
lab.step(184)
const slip = lab.frame(390, 844)
lab.step(56)
s.kickUp()
lab.step(240)
s.trip = 'boat'
for (let i = 0; i < 1800 && !s.aboard; i++) lab.step()
lab.step(75)
const hold = lab.frame(390, 844)
lab.step(84)
const marks = lab.frame(390, 844)
```

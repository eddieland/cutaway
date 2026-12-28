# Replaying a swim · Spoilers

Open `/?lab` and wait for **Go swimming**. The title is paused. The game prefers WebGPU and can fall back to WebGL 2.
Use `/?lab&gl` to force WebGL 2, as the capture script does. Only `?lab` loads [the controls](../src/controls.ts).

## Two clocks

The simulation runs at 60 ticks per second. The sixteen cues in [pace.ts](../src/pace.ts) use tide time. First visits
spend some ticks without advancing that clock, up to 79 extra seconds on top of the 402-second tide. Repeat visits and
the wheel buy no extra time.

In the console, request the boat at 30 seconds and draw the view from the deck ten seconds later.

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

## Twelve views

`npm run capture` saves the title, opening, wheel and last light. Add `-- --all` for the full set below.
[The capture script](../tools/capture.ts) contains the camera positions and inputs. It starts a fresh swim for each view
after the title. To repeat a camera study by hand, advance the clock first and use
`Object.assign(lab.swim, { x, y, z, pitch, yaw })` with the listed pose. Positive pitch looks up.

For comparisons, use the same browser, backend, detail and viewport at device pixel ratio 1. Capture the whole page to
include the controls. Compare PNGs byte for byte on the same system and inspect them at both sizes. The automated checks
catch blank canvases, missed ticks and browser warnings or errors. They cannot tell whether a hand touches a rail.

These are full-detail WebGL 2 counts in headless Chromium. Draws, submitted triangles and renderer calls matched at 390
× 844 and 1440 × 900. The opening uses an estimated 118.9 MiB and 174.6 MiB of textures respectively.

| View                  |     Elapsed time | Draws | Triangles | Renderer calls |
| --------------------- | ---------------: | ----: | --------: | -------------: |
| Title                 |                0 |   121 | 5,254,938 |             10 |
| Guided stroke         |         67 ticks |   130 | 5,514,776 |             10 |
| Beach                 |             18 s |   130 | 5,514,776 |             10 |
| Ladder · pier         |             43 s |   131 | 5,444,878 |             10 |
| School                |             10 s |    96 | 3,934,444 |              8 |
| Window                |             13 s |    96 | 3,934,444 |              8 |
| Deck · boat           |             40 s |   120 | 4,551,447 |             10 |
| Cove                  |             35 s |    93 | 3,958,611 |              8 |
| Wheel                 | 35 s + 136 ticks |    97 | 3,965,171 |              8 |
| First drop · boat     |            351 s |    57 | 1,874,895 |              8 |
| Under the mast · boat |            380 s |    63 | 1,876,431 |              8 |
| Last light · float    |            394 s |    27 |   768,561 |              4 |

A hull drawn in a shadow, a reflection and the main image counts three times. The texture estimate includes mipmaps,
depth, reflection, refraction and full-detail multisampling after visiting the surface and deep water. Geometry,
shaders, presentation and driver overhead are extra. Measure frame time on hardware. To check Lower detail, pass `true`
as the third argument to `frame`, then pass `false` and compare the restored full view.

## Four pulls and two prints

This sequence starts in the cove. It uses the real air checks, two dives and the boarding delay. It never sets the
injury or the prints. Draw after the fourth pull, as the hand comes up to the boat and after the transfer.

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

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
quality adds a four-sample half-float colour target, depth, resolve and a small bloom target. This estimate excludes
geometry, shaders, browser presentation, driver overhead and padding.

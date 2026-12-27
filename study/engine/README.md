# Breaker, four ways

[Decision](../../docs/ENGINE.md) · [Source audit](./audit.md) · [Candidate launches](./candidates.md) ·
[First block only](./baseline.json) · [Full runs](./results.json) · [Rendering controls](./controls.json)

![The same approach to the slab in A, B, C and D](./four.jpg)

## Results on 2026-12-27

Chromium 156.0.8078.79, clean browser per trial, all 12 replays passed. The seconds below include procedural texture
generation on a throttled CPU. Even the quickest completed draw takes hundreds of milliseconds on this software
rasterizer. **Do not use these numbers as phone frame rates.**

| Build | Game lines | With kit |  gzip B | First s by trial        | Submit ms | Finished p50 / p95 ms | Heap MB | Δ kB | Backing MB | Listeners |
| ----- | ---------: | -------: | ------: | ----------------------- | --------: | --------------------: | ------: | ---: | ---------: | --------: |
| A     |      2,853 |    2,853 | 237,669 | 11.763 / 9.287 / 10.384 |      38.6 |         1,599 / 2,657 |   7.685 | +149 |      6.574 |   40 → 40 |
| B     |      2,644 |    2,990 | 238,082 | 11.289 / 9.926 / 10.723 |      43.6 |         1,836 / 3,142 |   7.693 | +150 |      6.575 |   41 → 41 |
| C     |      2,326 |    2,326 | 389,410 | 10.005 / 7.001 / 8.093  |      31.8 |             647 / 963 |   8.876 |  +42 |      6.166 |   60 → 60 |
| D     |      2,697 |    3,043 | 238,251 | 7.877 / 10.061 / 11.642 |      47.2 |         1,889 / 3,470 |   7.715 | +151 |      6.575 |   41 → 41 |

Δ is the median of each run's after-minus-before JS heap. Backing storage is separate. DOM nodes went from 61 at the end
screen to 63 in play across all 12 trials. No growing listener count. A/B/D drew identical pixels at the approach. Even
within A the three frame medians were 1,450, 1,706 and 1,868 ms. I would not infer a reliable cost for the kit from the
smaller gap between A and B. C was faster in every round and the only build over 300 kB.

### How much is the renderer doing?

Breaker's gfx sets antialias on. Three r187 common/Renderer.js 360 chooses four samples. nodes/display/PassNode.js 821
passes them to the scene target. C's bloom starts with a single sample. I reran the exact same input on two
[disposable copies of A](./controls.ts). E switches off MSAA. F also removes the three particle draws while keeping
their CPU updates. One 24-frame follow-up each. These are sensitivity checks, not more votes in the main comparison.

| Run                       | First s | Submit ms | Finished p50 / p95 ms |
| ------------------------- | ------: | --------: | --------------------: |
| E · A single-sample       |   8.995 |      37.8 |           933 / 1,400 |
| F · E without spray draws |   7.308 |      41.5 |         1,152 / 1,757 |

E closes about 70% of the 952 ms gap between A and C. Dropping more draws in F did not improve on E. With only one pass
each, the difference between E and F is as plausibly machine load as an effect of spray. The shaders, color buffers and
bloom passes still differ. This supports testing sample count on a phone before changing engines. It cannot price the
engine alone. C's 151,741 extra compressed bytes would take about 243 ms over a 5 Mbit/s link even ignoring latency. Its
shorter local median could cover that on this machine. Measure a device and a real network before assuming a cold-load
winner.

## Play or repeat the study

From the Cutaway root, use the repository Node version and Chromium for Playwright. No GitHub token, product account,
asset host or visual editor. Use `CHROME` for a local Chromium executable if needed. The study uses the parent's
Playwright, Vite, TypeScript and FixedClock. It has its own lockfile and no workspace membership.

```sh
npm ci
npx playwright install chromium
cd study/engine
npm ci --ignore-scripts
npm run check
npm run portable
npm run build
python3 -m http.server --bind 127.0.0.1 --directory dist 8080
```

Open [A](http://127.0.0.1:8080/a/), [B](http://127.0.0.1:8080/b/), [C](http://127.0.0.1:8080/c/) or
[D](http://127.0.0.1:8080/d/). Tap Ride. Hold right to climb, left to drop, or steer with A/D or arrows. Let go to
coast. P or Escape pauses, R starts over. A score is per origin. These four links deliberately share it. Each measured
page starts with an empty store. Stop the server before the test runs replace those directories.

```sh
npm run sizes
npm run sizes -- --lifecycle
npm run live
npm run bench
npm run bench -- --control
npm run bench -- --quick
npm run pictures
npm run report -- dist/results.json dist/controls.json
```

Run the browser commands sequentially on one GPU. Outputs under `dist/` are disposable. `npm run report` without
arguments reads the committed evidence. `npm run bench -- --quick` does one pass and four measured frames, useful for
behavior and photographs only. The root checks also run with only the root install. For that case
[these declarations](./offline/@babylonjs/core/index.d.ts) describe the part of Babylon used by C. They supply no
runtime code. The study's own check requires the actual installed types. The study does not affect the gallery build.

## Copy cost

[Portable build](./portable.ts) writes only under dist. It copies five kit modules and Cutaway's clock, rewrites one
import and includes the MIT notice. It rejects nonlocal imports and compiles in a separate strict project with only the
built-in ECMAScript and DOM libraries. Six TypeScript files, 346 lines, 10,079 source bytes. No bundler plugin or
runtime dependency in that copy. This tests the source boundary, not a promise of compatibility with any particular
game's controls.

For the first consumer copy only the modules needed and record the upstream commit. Diff that revision on each fix and
replay each affected game's tests. A full copy leaves 137 more lines in B than A. Sharing one implementation across two
B-sized games could save 72 lines in total (2 × 209 − 346). This is arithmetic, not evidence for a second game of that
size. The other option is a versioned package with a tested release and one lockfile bump per game. It keeps history
together, but consumers can still lag. One repository makes the changes atomic at the cost of combining histories,
deployment setup, permissions and CI for unrelated games.

### Who would take a change

- Start on the next small game that accepts a single directional input. Copy only used files and their tests. At
  Breaker's next controls change, take the audio guard, repeat handling and numeric check. Keep tilt, pointer lock and
  ghost validation local. Airstrafe can take the same audio fix next, keeping its count-in and independent sticks.
- Leave Ferrowind's commands, hit stop and raw mouse in place. D tests only the order of event consumers. Tidewall
  already has tiered rendering, staged recovery and a paused time scale. Both would have to give up tested behavior or
  extend the contract to fit.
- Realgameplay supplies the quality policy and already has a multi-game kit. Onomancy's recovery and cross-tab
  consistency are stronger than the toy record. A one-number store would lose data. Keep Brasswake dependency-free with
  its worklet and beat clock. Cutaway's purpose is to show its implementations, including the machinery it owns. These
  are reasons to leave whole games alone. A bug fix can still travel as a small patch.

## The room

[Breaker ee1300ff](https://github.com/eddieland/breaker/tree/ee1300ff0b84fbb38ca881c53a6e5737ed5a18ba/src) has a single
collapsing wave. The third drop is at 930 m. The square room closes over the board and opens up again around 1,640 m.
Stop at 1,680 m. See original core/wave 181–188,251, core/rider, core/lean and app/main 112,218–249. The
[wave](./breaker/core/wave.ts), [rider](./breaker/core/rider.ts), lean steering and seeded noise are real. A neutral run
misses every block. Holding low wipes out at tick 565. The camera follows the normal with Breaker's shake, pitch and
widening view, evaluated on simulation ticks.

Breaker has no native target blocks or touch steering. The production phone uses tilt. This is a slice, with the same
edits in all four versions. The two halves of the canvas supply a quarter lean, also available on mouse and keys. Four
new blocks sit just off the wall. Crossing their plane within seven meters scores once. The existing spray remains on
Three. A new shower, hit voice, best count and compact HUD replace the full course's wind, ghost, record time and menus.
Restart is a new ride in the existing scene. No sensor permission, pointer lock, download or user data needed. These
additions also guard against repeat, denied audio and bad scores. The audit describes untouched games.

| Build            | What starts the game                                         | Main work                                                                                                                                                  |
| ---------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [A](./a/main.ts) | Breaker Game, debt loop and resolution governor              | Adapt the drop and page in place. Use the light 360-column sea, 2,200 lip particles, TSL and bloom.                                                        |
| [B](./b/main.ts) | A's scene and the new [kit](./kit)                           | Move page ownership out. Supply step, draw, reset and resize.                                                                                              |
| [C](./c/main.ts) | Babylon Engine and Scene, code only                          | Engine loop and pointer observable, free camera, meshes, raw textures, shader materials and bloom. Keep the same fixed-step simulation, DOM and Web Audio. |
| [D](./d/main.ts) | Ferrowind's world swap and ordered systems on B's frozen kit | Replace the arena world with the ride. Deliver the block event before onTick, present after frame callbacks. The renderer never owns game state.           |

D starts from
[Ferrowind main](https://github.com/eddieland/ferrowind/blob/42752ea029b2b6542fffb95704d1e1d1ee3f51bb/src/game/main.ts#L145)
145–195,330–346 and api 76. It keeps that game's lifecycle with a single local command, camera, effects, audio and HUD.
No arena assets, multiplayer, hit stop, raw look, gamepad, settings or 3D actor systems. The kit fits a second way of
organizing a room. D cannot establish that Ferrowind's actual input or multi-clock simulation fits. D uses the same kit
files as B with no options added for it.

The two renderers consume the same board strips, sea grid, six-row column table, noise bytes, lighting palette, camera
basis and effect positions. The extracted [surface](./breaker/surface.ts) and [noise](./breaker/noise.ts) come from
app/scene and app/textures. Three uses app/scene, app/sea.tsl, app/glow.tsl and app/gfx. Babylon has a hand port in
[surface.vert](./c/surface.vert) and [ocean.frag](./c/ocean.frag). Its bloom, display transform and solid colors differ.
It omits ambient spray, board drops and flecks. Both use trilinear water with anisotropy set to one here, down from
Breaker's eight. Use of the Breaker and Ferrowind sources is covered by their included MIT notices.

## One feature, four edits

The [baseline](https://github.com/eddieland/cutaway/commit/d7c9202) ran the complete course and ten restarts before the
[change](https://github.com/eddieland/cutaway/commit/9277876). Make blocks two and four pink. On contact, send the 24
fragments around an expanding ring with a falling 196 Hz sawtooth. Leave the amber spray and its 740 Hz triangle intact.
No new asset, shader, renderer edit or kit hook.

![The second hit in the four builds](./pulse.jpg)

| Build | Game file +/− | What changed in the adapter                                                      | Added gzip bytes |
| ----- | ------------: | -------------------------------------------------------------------------------- | ---------------: |
| A     |           4/4 | Import, pass the paint function, select color and play from the tick's hit index |               94 |
| B     |           4/4 | Same edits in the step callback with the context from the kit                    |               93 |
| C     |           4/4 | Same edits, using the last hit on the ride in the score handler                  |              120 |
| D     |           6/6 | Both effect and audio systems now consume the block argument                     |               96 |

Each total also needs [room.ts](./breaker/room.ts) +22/−1 for the shared rule, ring and voice. One common test edit in
bench.ts (+3/−3) checks the waveform sequence and second color. The unit test (+15/−1) checks ring geometry.
`git diff --numstat d7c9202 9277876 -- study/engine` from the root reproduces the count. The four edits were applied
together in under a minute, without a failed feature attempt. No credible per-version stopwatch resolution. The common
rules and rendering of fragments were already shared. This tests the cost of connecting a new content rule, not four
independent implementations of a particle system. **B saved no feature edits over A or C.**

## What the harness counts

- [Replay](./bench.ts) runs real browser input. From Ride, hold a touch on the right for 480 ticks, release, tap pause,
  try to advance 12 ticks, check time is frozen, resume, hold Left for 40 ticks, mouse down on the right for 730,
  release and coast to the finish. Shots at ticks 340 and 676. Hits at 442, 661, 912, 1159. Finish at tick 1369
  (1,680.264899 m). Five state samples must agree exactly across builds and trials. Check the four oscillator starts,
  saved 4, retained HUD record, reset positions, console and screenshot contrast. The sound check observes Web Audio
  calls. It cannot judge a speaker. [Live](./live.ts) separately exercises desktop animation without the test clock.
- Production Vite, isolated HTML, CSS and JS per build. Level 9 gzip from loopback, no-store, cache disabled. Navigation
  and resource encoded body sizes must sum to the bytes served. Decimal kB and MB. No HTTP headers, TLS, network delay
  model or shared vendor chunk. The dormant test bridge counts in bytes for all four.
- Headless Chromium on SwiftShader, WebGL 2, 390 × 844 CSS and buffer pixels, DPR 1, CDP CPU rate 4 before navigation.
  Fresh browser process and store each time. Three runs in ABCD, DCBA, BDAC order. No extrapolation to a real GPU,
  WebGPU, thermals, other browser versions or a radio. Milliseconds here compare this software setup.
- First frame is navigation start through generation of the water, engine setup, initial scene submission and a
  synchronous one-pixel read. Excludes time to first user gesture and display scanout. In `?step` the application waits
  for explicit elapsed seconds. It still uses its own clock, event handlers, physics, HUD and renderer. Between
  checkpoints execute every simulation tick in batches up to 100 ms, painting only the last batch. In the measured
  stretch, draw every frame, two ticks per animation callback from 622 through 670. No adaptive resolution changes.
- Drain prior work, then time 24 consecutive draws around the second impact in each trial. Record both submission and
  completion through a one-pixel GL readback. The latter forces synchronization and includes its cost. These are work
  times, not presentation intervals. Pool the 72 observations for each median and p95 with linear interpolation. First
  frame and memory are medians of three. An early four-frame smoke run in baseline.json included queued work in its
  first frame sample. Use it only for behavior and payload.
- Force GC after finishing and again after ten R presses, each with a new ride and two ticks drawn. CDP
  Runtime.getHeapUsage usedSize is live JS heap. Also record backingStorageSize, DOM nodes and listeners. No GPU,
  driver, process RSS or assertion of leak freedom. These are restarts in one page, not ten full unloads.
- [Line counter](./report.ts) uses physical lines including blanks, comments, shaders and CSS. Count each file once per
  consuming game, including existing source. Exclude dependencies, tests, harness, declarations, probe.ts and unconsumed
  modules. The common game is 1,750 lines. A/B/D add 849 lines of Three view. A/C add Breaker's 64-line governor. B/D
  separately use 286 kit lines plus 60 of Cutaway FixedClock. C's unique count includes its whole port. Baseline counts
  were 21 fewer game lines each. These are source footprints, not new keystrokes.

## What the ports cost

Approximate wall minutes in this agent session on Dec 27 UTC. Windows reconstructed from the edit and pilot logs,
rounded to avoid false precision. They include checking source and waiting for initial images. A paid for the common
work. D came last among Three builds. These are incremental costs in that order, not a productivity benchmark.

| Build | Minutes | Pilot windows, UTC                   | Wrong turns and work that stayed local                                                                                                                                                                                                                                               |
| ----- | ------: | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A     |      ~4 | 17:15:10–17:16:43, 17:19:32–17:22:10 | Began against an older snapshot, replaced it with the current drop. Setting exposure before the first scene update gave a black start. Keep it after the mood update. Touch needs an explicit tilt mapping.                                                                          |
| B     |      ~1 | 17:22:10–17:23:11                    | A detached resize method and a key listener returning a boolean failed type-aware lint. The owner still has to choose control semantics and reset the eye.                                                                                                                           |
| C     |      ~8 | 17:23:38–17:31:42                    | TSL does not run here. Split out the CPU data, port the shaders, preserve roll with a right-handed view matrix, bind vector arrays, register the bloom pipeline. A long pilot timed out waiting for a screenshot. Matching filter settings and draining GL made comparison possible. |
| D     |    ~0.6 | 17:23:11–17:23:48                    | First pilot worked. Retained two dispatch passes and an explicit world swap. Passing the audio context through the game object costs a little ceremony.                                                                                                                              |

Around four more minutes, 17:32–17:36, went to the shared runner and baseline replay. The first touch landed on the old
menu because manual time had not painted after Resume. Draw a zero-time frame before touching the canvas. The compositor
could also return the previous GL buffer while showing the new HUD. The timed draws already force completion. The final
capture path resubmits the frozen pose, checks for two stable composites and requires identical A/B/D files before
composing the labeled sheets. That extra capture check went in after timing, for a separate quick pass. I discarded an
entire partial timing series after ANGLE warned about running out of render-pass queue serials. I retained the warning
check, isolated each browser process and drained the restart draws before repeating all trials. Further time for
automated trials, documentation and checking the two install modes is common to the study. One-off integration cost for
C also includes 138 lines of type declarations for a root-only checkout. They do not ship.

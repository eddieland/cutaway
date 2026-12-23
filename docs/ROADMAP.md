# Roadmap

The long-term plan, in the order things should be built. Each phase ends with something that runs in a desktop or phone
browser and can be shown to someone.

**Sizes** are rough and assume agents do most of the typing: **S** is a session or two, **M** is about a weekend, **L**
is several weekends. They are for ordering, not for promises.

**Spikes** are short experiments that answer one question before work depends on the answer. Do them first in their
phase and write the result into [DECISIONS.md](./DECISIONS.md) or the exhibit's notes.

Exhibit numbers (E2.2, E3.3, ...) refer to [EXHIBITS.md](./EXHIBITS.md).

## The learning loop

Agents write most of the code. That makes it easy to end up with impressive demos and no new understanding, so every
exhibit goes through four steps, and the first and last belong to the human.

1. **Predict.** Before any code exists, write three sentences in the exhibit's `NOTES.md`: what the technique does, what
   the headline number will be ("culling 50,000 spheres on the CPU will cost about 3 ms on my phone"), and what will
   happen when the technique is switched off.
2. **Build.** The agent implements against the exhibit brief: technique first, headless and tested; then the scene; then
   the X-ray view; then the lesson script.
3. **Measure.** Run it on the reference phone. Write the real numbers beside the predictions. The gap between the two is
   where the learning is.
4. **Explain.** Read `technique.ts`, which is kept short for exactly this purpose, then write or rewrite the in-world
   captions yourself. A line you cannot explain is the next question to ask.

## Phases at a glance

| Phase | Name                 | Size | Ships                                                                   |
| ----- | -------------------- | ---- | ----------------------------------------------------------------------- |
| 0     | Bootstrap            | S    | A deployed page on the phone, every gate working                        |
| 1     | Shell and X-ray kit  | L    | E1.1 Hello, X-ray                                                       |
| 2     | Culling on the CPU   | M    | E2.1 The Draw Call Tax, E2.2 The Frozen Frustum, E2.3 Divide the World  |
| 3     | Streaming            | L    | E3.1 First Frame, E3.3 The Conveyor, E3.4 Hitch Hunter                  |
| 4     | Onto the GPU         | L    | E4.1 Swarm, E2.4 The Sieve, E2.5 Hide and Seek                          |
| 5     | Detail               | L    | E2.6 Far Enough, E3.2 Sharpen on Approach, E3.5 Horizon                 |
| 6     | Scale                | M–L  | E4.2 Flow, E4.3 Crowd                                                   |
| 7     | The frame            | M    | E5.1 Where the Milliseconds Go, E5.3 Fewer Pixels                       |
| 8     | Capstone             | L    | E7.1 The Tour                                                           |
| 9     | The visitor's loop   | M    | Proposed: a guess, an early break-it, a goal, a watched minute          |
| 10    | Light, and no engine | L    | E5.4 Bounce, E5.5 No Engine                                             |
| W     | Worlds (a track)     | L    | E6.1 Seed to E6.6 Doorways, then E3.6 Infinite                          |
| W2    | Worlds, second set   | L    | E6.10 Elbow Room to E6.19 Small Planet; E6.17 next, SW3 answered        |
| R     | Rays (a track)       | L    | E5.6 One Ray to E5.9 A Thousand Guesses; E5.10 Yesterday's Samples next |

Why this order. Culling on the CPU comes first because it needs nothing but math and has the best first reveal.
Streaming comes second because it is the other headline goal and it forces the headless architecture to prove itself.
GPU work comes third, once CPU versions exist to compare against: the "break it" switch of every GPU exhibit is the CPU
exhibit that came before it.

A second track, R (Rays), was accepted on 2026-12-05 (D80): a town drawn by rays, first ray traced and then path traced,
in five exhibits. It is set out after Track W2.

A third track, M (Modern techniques), is proposed and not accepted: six exhibits of techniques engines took up between
about 2015 and 2026. It is set out after Track R, and gets a row in the table when it is accepted.

---

## Phase 0. Bootstrap (S)

**Goal.** A public URL showing a lit, spinning low-poly mesh at 60 fps on the reference phone, with every quality gate
in place.

- [x] Create the repository and add the files from [TOOLING.md](./TOOLING.md). Install, run `npm run fmt` once, commit
      with the lockfile.
- [x] Create `core`, `gfx`, `shell`, `kit`, `apps/lab` and `exhibits/hello-xray`, each with the minimum that compiles.
- [x] Renderer bootstrap in `gfx`: init, capability tier, resize, pixel-ratio cap, pause when the tab is hidden.
- [x] CI workflow green on pull requests. _Both jobs passed on pull request 2. Every action is pinned to a commit SHA
      with its version in a comment (since pull request 6); the four SHAs were checked against their tags on
      2026-12-02._
- [x] Vercel connected (human): `main` live at `cutaway.eddie.land`, a preview deployment on each pull request. _Pull
      request 3 got a preview deployment and a comment with its URL. The human opened the site on a phone on
      2026-11-30._
- [ ] Phone loop: tunnel URL opens on the phone, hot reload works, a `console.warn` on the phone lands in
      `.lab/device.ndjson`. _The dev-server half was checked with a POST from the dev machine; the tunnel and a real
      phone were not._
- [ ] Choose the reference phone. Record model, OS and browser version in the README, along with the desktop browser you
      test on. The phone is where the numbers come from; the desktop keeps mouse and keyboard honest. _The phone is an
      iPhone 18 Pro Max (iOS 27.2.1, Chrome 158), recorded in the README from its device pass on 2026-12-02. The plan
      asked for two, the second a mid-range Android to set the floor; there will be one (D68). The desktop browser is
      open._
- [x] Choose a license for the code (MIT).
- [ ] **Spike S0, soak.** Leave the page running for ten minutes on the phone. Record frame time at the start and end,
      and whether the tab survives. _Automated: the device pass (`/?pass`, D41) ends with a five-minute soak of E3.3 and
      writes this line. `&soak=600` makes it ten._ **iPhone 18 Pro Max, 2026-12-02:** 5.0 min of E3.3 The Conveyor,
      playing itself; the tab survived. First 30 s: p50 17.0, p95 17.0, max 33.0 ms; 3 long of 1800. Last 30 s: p50
      17.0, p95 18.0, max 34.0 ms; 5 long of 1801. Median by minute: 17.0, 17.0, 17.0, 17.0, 17.0 ms. Pixel ratio 2.00
      to 2.00. **iPhone, 2026-12-04:** 5.0 min of E3.3 The Conveyor, playing itself; the tab survived. First 30 s: p50
      17.0, p95 17.0, max 33.0 ms; 6 long of 1800. Last 30 s: p50 17.0, p95 17.0, max 34.0 ms; 10 long of 1801. Median
      by minute: 17.0, 17.0, 17.0, 17.0, 17.0 ms. Pixel ratio 2.00 to 2.00. **iPhone, 2026-12-17:** 5.0 min of E3.3 The
      Conveyor, playing itself; the tab survived. First 30 s: p50 17.0, p95 18.0, max 47.0 ms; 12 long of 1800. Last 30
      s: p50 17.0, p95 19.0, max 67.0 ms; 13 long of 1790. Median by minute: 17.0, 17.0, 17.0, 17.0, 17.0 ms. Pixel
      ratio 2.00 to 2.00.
- [x] **Spike S1, feature check.** Open three's own WebGPU examples for compute particles and for indirect drawing on
      the phone. Record what works. This is ten minutes of effort and tells you early whether Phase 4 has a problem on
      iOS. _Automated: the device pass runs two probes of our own through three's API (compute with a buffer read back;
      a compute-written indirect draw, read back) and writes this line. Both pass on headless Chromium's software
      adapter (D41)._ **iPhone 18 Pro Max, 2026-12-02:** compute with a buffer read back, **pass** (counted 682 of 1024,
      expected 682; 0 wrong entries in the list); indirect drawing, **pass** (indirect instance count 10, expected 10;
      10 of 16 columns lit, 0 wrong). **iPhone, 2026-12-04:** both **pass** again, with the same numbers. **iPhone,
      2026-12-17:** both **pass** again, with the same numbers.
- [ ] Replace the guessed numbers in the budgets table in [ARCHITECTURE.md](./ARCHITECTURE.md) with calibrated ones.
      _The iPhone's numbers are recorded there: every exhibit at 60 fps, the most script about 6 ms at p95 (E2.6). No
      second phone is coming (D68), so nothing is left to wait for: whether the budgets stay as written, with E2.6 over
      its script line, is the human's call._

**Done when.** The URL runs at 60 fps on the phone, `npm run verify` is green locally and in CI, and the two spikes are
written up.

---

## Phase 1. Shell and X-ray kit (L)

**Goal.** The platform every exhibit stands on. This is the largest single investment in the plan and the one that makes
each later exhibit cheap.

Time and state (`core`)

- [x] Fixed-step clock with pause, slow motion and single step.
- [x] Seeded random number generator.
- [x] URL-state codec: typed parameters to and from the query string.
- [x] Frame-budget meter.

Rendering (`gfx`)

- [x] View camera and culling camera as separate concepts, with freeze.
- [x] Camera rigs: orbit, fly, and the observer. _Orbit, walk (the fly rig at eye height) and the observer. A free-fly
      rig waits for an exhibit that needs one._
- [x] Debug draw: lines, boxes, spheres, frusta, labels, in one batched draw.
- [x] The Lens: shared uniform, circle and wipe modes, a helper that adds the diagnostic branch to a material.
- [x] Resolution governor that trades pixels for frame time.
- [x] GPU timing where timestamp queries are available, CPU timing everywhere.

Interface (`shell`)

- [x] Input: touch (one-finger orbit, two-finger pan and pinch, virtual stick, tap) and mouse and keyboard (drag, wheel,
      WASD), mapped to the same intents. _Written and exercised with synthetic events only. Feel on a real touchscreen
      is unconfirmed._
- [x] HUD: frame-time strip and named counters.
- [x] Control panel: sliders and toggles in a bottom sheet, each bound to URL state.
- [x] Captions and the lesson engine: steps, camera cues, "do this to continue" gates.
- [x] Gallery: the list of exhibits, with a card for anything the device cannot run.
- [x] Gallery search: every word of the query must appear in a card's number, title, wing, note or Teaches line; a word
      of three letters or more also matches initials, so `LOD` finds "Level of detail". A "Live only" switch, and `/` to
      focus it on a keyboard. _Added after Phase 5; the on-screen keyboard is unconfirmed on a real phone._
- [x] Gallery section navigator: a floating button in the corner, past the hero, that names the wing being read and pops
      open a list of the wings to jump to. _Added after Phase 8; unconfirmed on a real phone._
- [x] "Send report" button that posts a perf snapshot through the device bridge.

Wiring (`kit`, `tools/capture`)

- [x] `defineExhibit`, the context, mount and dispose, the leak check.
- [x] `?shot=<name>` mode and the Playwright harness that saves a screenshot and counters.
- [x] **Spike S2, headless GPU.** Does headless Chromium give a WebGPU adapter on the dev machine and in CI? Decide what
      CI captures and what stays local. _Answer: an adapter, yes; a canvas that presents, no. See D13._
- [x] **E1.1 Hello, X-ray**, built with everything above.
- [x] E1.1 in portrait: Lens labels overlap each other and one runs off the right edge. _Fixed in the shell for every
      exhibit: labels are placed first come, first served, flip to the left of their anchor at the right edge, move up
      or down a row to clear each other, and are left out when there is nowhere to go
      (`packages/shell/src/label-layout.ts`). Seen in the phone capture; not yet checked on a real phone. A moved label
      has no line back to its anchor._
- [x] **E1.2 From Scratch**, added later: computer graphics for someone who has never drawn a triangle, as five games in
      a gallery (platformer, isometric, 2.5D, block world, shooter), each with its world on a plinth and its screen
      drawn by a renderer written in script (D90). _Captured headless on WebGL 2. Measured untouched by the device pass
      on the iPhone, on WebGPU (2026-12-17): 60 fps, 2.0 ms of script and 1.1 ms of GPU in the hall. Its device
      checklist is open._

**Done when.** E1.1 passes the exhibit checklist on the phone, and one command captures it.

---

## Phase 2. Culling on the CPU (M)

**Goal.** Three exhibits that teach why you cull, how a frustum test works, and how a hierarchy makes it cheap. The
first set worth showing people.

- [x] Pick a CC0 low-poly pack and commit the handful of models needed. _KayKit City Builder Bits, see D15._
- [x] Seeded world scatter: a function from seed to tens of thousands of placed objects.
- [x] Instance buffers in `gfx`: one draw for many objects, visibility driven by an index list. _Data textures, not
      vertex buffers; see D12._
- [x] `core`: plane extraction from a view-projection matrix, sphere and box tests, uniform grid, bounding-volume
      hierarchy. All unit-tested. _Planes and the sphere and box tests are in `core/frustum.ts`, where E6.6 first needed
      them, now with a three-way box test and the frustum's corners. The grid and the hierarchy are
      `core/hierarchy.ts`._
- [x] **E2.1 The Draw Call Tax.** _Built; the device pass and the human's Prediction and Explanation are open. A park of
      bushes, since the kit has no tree; the plot stands in the world (D34)._
- [x] **E2.2 The Frozen Frustum.** _Built; the device pass and the human's Prediction and Explanation are open._
- [x] **E2.3 Divide the World.** _Built; the device pass and the human's Prediction and Explanation are open. Half a
      million objects cull in 0.1 ms in Node and under 1 ms in headless Chromium; a phone has not been asked. See D32._

**Done when.** All three pass the checklist. **Share point 1:** send the gallery link to someone.

---

## Phase 3. Streaming (L)

**Goal.** A world that arrives while you move through it, and the tools to see why it does or does not hitch.

- [x] `stream` package: scheduler, priority, two-radius hysteresis, concurrency cap, cancellation, byte-accounted LRU.
      Driven entirely by tests against the simulated transport before any browser code exists. _The rules are in
      `policy.ts`, the machinery in `streamer.ts`. The journey tests found one design flaw before any browser code
      existed: a keep region that leans with the heading thrashes when you turn round. It is a plain circle now._
- [x] Simulated transport with seeded latency, bandwidth and failure; real `fetch` transport. _See D21 for the model and
      what it leaves out._
- [x] Worker pool with a typed message protocol and transferable results. _Tested in Node against fake workers. Real
      workers have only run in headless Chromium. Since E6.3 the pool is general (`WorkerPool`) and decoding is one kind
      of job on it._
- [x] `tools/bake`, first version: cut a world into chunks, write payloads and a manifest. _A 32 x 32 chunk world that
      wraps (D22): 443 kB of chunk recipes and a 19 kB manifest._
- [x] **Spike S3, payload format.** A small in-house binary layout decoded in a worker, or glTF per chunk? Measure
      decode time on a phone for both. Record the choice as a decision. _Measured in Node and in a Chromium worker; the
      answer is D20. The phone column is open: open `/spike-s3.html` on the phone._
- [x] Time-sliced GPU upload in `gfx`, and pipeline warm-up before first use. _D21. Run on WebGL 2 on a software
      renderer only._
- [x] **E3.1 First Frame.** _Built; the device pass and the human's Prediction and Explanation are open. The load is a
      replay on the simulated network, with the real files' sizes (D31). No real first frame on a real network was
      measured._
- [x] **E3.3 The Conveyor.** _Built; the device pass and the human's Prediction and Explanation are open. Its third
      break-it switch does not behave as the catalog says: D21._
- [x] **E3.4 Hitch Hunter.** _Built; the device pass and the human's Prediction and Explanation are open. Whether "no
      flags with everything on" holds can only be answered on a real GPU: D24._

**Done when.** You can travel across the E3.3 world for five minutes on a phone at simulated 4G speed with no frame over
budget, and E3.4 can make a hitch appear and disappear on demand. **Share point 2.**

---

## Phase 4. Onto the GPU (L)

**Goal.** Move the work off the CPU and show the counter that makes people look twice.

- [x] **Spike S4, indirect on device.** A minimal compute-writes-instance-count, indirect-draw test of our own, on the
      phone. If iOS fails, find out whether a different buffer arrangement works before designing E2.4 around it. _The
      test exists (`packages/gfx/src/probes.ts`) and the device pass runs it: sixteen quads, every third rejected in a
      compute pass, survivors appended through an atomic counter, the count written into indirect arguments, one
      indirect draw into an off-screen target, pixels read back. It passes on headless Chromium's software WebGPU
      adapter, compute half and draw half. `/?pass=probes` runs it alone (D41)._ **iPhone 18 Pro Max, 2026-12-02:**
      compute writes the instance count, one indirect draw, result read back: **pass** (indirect instance count 10,
      expected 10; 10 of 16 columns lit, 0 wrong). The GPU culler against the CPU's test: **pass** (GPU kept 34325 of
      200000, CPU 34325; 0 disagree). **iPhone, 2026-12-04:** both **pass** again, with the same numbers. **iPhone,
      2026-12-17:** both **pass** again, with the same numbers.
- [x] **Capture `full` exhibits headless.** _Added at the start of the phase: `?offscreen=1` draws on WebGPU into a
      target that is never presented, and a capture's held frame is read back and painted into a 2D canvas (D52). Every
      shot up to E6.3 passes that way on the software adapter with the WebGL 2 counters. `npm run pass-check` measures
      the `full` exhibits the same way._
- [x] **E4.1 Swarm.** The gentle introduction to compute: buffers, dispatch, reading a result back into a draw. _Built;
      the device pass and the human's Prediction and Explanation are open. Half a million particles by default, a
      million on the slider; the script path's picture matches the GPU's to 44 pixels in the capture._
- [x] Compute culling and compaction in `gfx`, following the layout in ARCHITECTURE. _`GpuCuller`: the survivor's atomic
      add is on the indirect draw's own count, so one pass compacts and writes the arguments (D53). A third device-pass
      probe culls 200,000 seeded spheres and agrees with core's CPU test exactly on the software adapter._
- [x] **E2.4 The Sieve.** _Built; the device pass and the human's Prediction and Explanation are open. A field of a
      million crates and bushes; about 10,500 drawn on the desktop capture; the main thread's cull is about 1 ms to
      dispatch on the GPU path and 12.8 ms on the CPU path at a million, in headless Chromium. The GPU's count read back
      agrees with the CPU's in every capture._
- [x] **Spike S5, depth pyramid.** Can a compute pass read the scene's depth and build a mip chain inside three's
      pipeline? If not, do it on the raw device, or fall back to occlusion queries, and note it under D1. _Yes, on the
      software adapter: compute reads a `DepthTexture` with `textureLoad` and writes the levels into a storage buffer
      (D54). A fourth device-pass probe checks it texel by texel._ **iPhone 18 Pro Max, 2026-12-02:** compute builds a
      depth pyramid from a drawn depth texture, read back: **pass** (6 levels, 683 texels, 0 wrong; nearest corner 0.250
      (drawn at 0.25), top 1.000). **iPhone, 2026-12-04:** **pass** again, with the same numbers. **iPhone,
      2026-12-17:** **pass** again, with the same numbers.
- [x] **E4.2's compute step** (D42's promise). _The field stays in script; the agent step is a kernel, and the slider
      goes to 200,000 on a `full` device. 0.57 ms of main thread a tick for 200,000 on the software adapter (D56)._
- [x] **E2.5 Hide and Seek.** _Built; the device pass and the human's Prediction and Explanation are open. A city of
      193,600 objects: 2,282 drawn of 73,840 in view on the desktop capture. Mid head-turn, one phase leaves 115 objects
      a frame late and two phases none (D55). three's occlusion queries, the catalog's contrast, are not built._

**Done when.** E2.4 holds 60 fps on a phone with an instance count that E2.2's CPU path cannot survive, and switching
between the two paths in one exhibit shows it. **Share point 3.**

---

## Phase 5. Detail (L)

**Goal.** Spend triangles and texels only where they can be seen.

- [x] `tools/bake`, second version: LOD chains via mesh simplification. _Each kit model gets a chain made with the
      meshopt simplifier in three's addons, ending in its bounding box: 63 levels, 597 kB, each level's error in
      `kit.json` (D35). KTX2 textures are not done: see the next line but two._
- [x] Screen-space-error LOD selection with hysteresis and dithered cross-fade. _The rule and the per-object state are
      `core/lod.ts`, tested on counts; `gfx/lod.ts` draws the result through the slot list (D36)._
- [x] **E2.6 Far Enough.** _Built; the device pass and the human's Prediction and Explanation are open. A town of 50,000
      objects, since the kit has no statue (D36)._
- [x] KTX2 textures in the bake. _Eight 2,048-pixel CC0 photographs from Poly Haven, committed as the JPEGs Poly Haven
      publishes, each baked into a KTX2 file: twelve levels, RGBA8 in sRGB, each level compressed alone with Zstandard.
      80 MB in all (D40, accepted by the human; "As built" there)._
- [x] **Spike S6, range requests.** Does the host honor HTTP Range for one mip level of a KTX2 file? If not, bake one
      file per resolution tier. _Yes: Vercel answers 206 with the exact bytes, cold or cached, and never compresses a
      ranged answer (D46). Asked of the live site; the preview is behind a sign-in, so the `.ktx2` files themselves are
      answered by E3.2's first visit after the merge._
- [x] Texture streaming in `stream` and `gfx`: smallest mips first, wanted mip from screen coverage, memory budget.
      _`stream/textures.ts` reads a KTX2 file's index by Range, fetches the tail in one more, then one level at a time,
      under a byte budget with an LRU over levels; tested on counts. `gfx/texture-levels.ts` decompresses in workers and
      makes a texture of what is held (D47)._
- [x] **E3.2 Sharpen on Approach.** _Built; the device pass and the human's Prediction and Explanation are open. Eight
      2,048-pixel photographs; streaming holds a walk of the wall at 8 MB of a 40 MB budget in the capture's small
      window, and streaming off reaches 85 MB and the simulated out-of-memory (D47)._
- [x] Hierarchical LOD: merged, simplified proxies for distant regions, refined as you approach. _The bake writes a tile
      tree over E3.3's world: six levels, a stand-in per tile, 1.4 MB (D37, D38). Refinement by screen-space error is
      `core/tile-select.ts` (first written as E3.5's `technique.ts`); each level loads through one of E3.3's streamers,
      wired by `kit/horizon-world.ts`._
- [x] **E3.5 Horizon.** _Built; the device pass and the human's Prediction and Explanation are open. The world is flat:
      the "peak" is a height slider (D38)._
- [x] Stretch: **E2.7 Meshlets.** _Built; device pass run 2026-12-04 on the iPhone: 60 fps, the cull 0.04 ms and the
      scene 3.25 ms of GPU. The human's Prediction and Explanation are open. A seeded moon of 327,680 triangles, cut at
      bake time into clusters of 32, 64 or 124 with meshopt's clusterizer; one compute pass culls them by frustum and
      normal cone into three indirect draws. From outside, 2,856 of 5,120 clusters face away and 144,896 triangles are
      drawn; the GPU agrees with the CPU (D62)._
- [x] **E2.8 Near and Far.** _Built on request (2026-12-14), outside the plan. Measured untouched by the device pass on
      the iPhone (2026-12-17): 60 fps, 14,241 of 524,288 triangles drawn in 7 levels, the cut 0.24 ms of GPU and the
      scene 0.99, 0 clusters unlike the CPU's and 0 open edges. The device checklist and the human's Prediction and
      Explanation are open. Virtual geometry: E2.7's clusters given a hierarchy. A seeded island of 524,288 triangles is
      baked into 17,617 clusters in 14 levels, each group's error measured against the island; one compute pass asks
      every cluster whether its own error fits and its parent's does not, and draws five to eight levels in one frame
      with no seam. From the hill on a phone's canvas 12,903 triangles are drawn, against 97,199 at one level for the
      whole island; seen whole from far off, one simpler model does as well, and the last step says so (D89)._

**Done when.** E3.5 shows the whole world to the horizon on a phone, inside the frame and memory budgets.

---

## Phase 6. Scale (M–L)

**Goal.** Very large numbers of things that move with purpose.

- [x] `sim` package: grid, flow field, agent stepping. Headless, deterministic, tested by running thousands of ticks. _A
      grid, a flood-fill solver that can be sliced over ticks, an agent step with a lean away from crowded cells, an A\*
      search for comparison, and E7.2's rules. Tested on counts: every reachable cell has a path, no agent is ever in a
      wall, the same seed gives the same positions to the bit._
- [x] **E4.2 Flow.** _Built CPU-first on the `basic` tier; the device pass and the human's Prediction and Explanation
      are open. Agents step in script: 20,000 by default, 50,000 on the slider. The compute step came in Phase 4: where
      the device has compute, "Agents stepped by GPU" steps up to 200,000 with the same field, and the script stays as
      the comparison (D56)._
- [x] Baked animation textures for instanced, individually animated characters. _The bake reads a CC0 rigged character
      (KayKit Skeleton Minion, D43), simplifies it to 416 triangles and samples twelve clips into a half-float table of
      bone matrices; `gfx` draws any number in one call (D44)._
- [x] **E4.3 Crowd.** _Built on the `basic` tier, which holds up: it runs on WebGL 2. The device pass and the human's
      Prediction and Explanation are open. 3,000 characters by default, 10,000 on the slider (D44)._
- [ ] Stretch: **E4.4 Neighbors.**
- [x] **E4.5 Let It Settle.** _Added at the human's request: a kinetic sand table that teaches sleeping, the active set
      physics engines keep. Built on the `basic` tier; the device pass and the human's Prediction and Explanation are
      open. Grains are counted per cell, not tracked one by one (D51)._

**Done when.** Tens of thousands of animated agents route around obstacles you place with a finger, at 60 fps. _Not yet:
E4.2 routes 20,000 plain agents and E4.3 animates 3,000 standing ones; E7.2 does both for about 1,400 at once. No frame
rate has been measured on a phone._

---

## Phase 7. The frame (M)

**Goal.** Turn the tools on the frame itself.

- [x] Per-pass GPU timings surfaced as data, not only as a HUD strip. _Three's own timestamp pools, read by label (D57):
      `ctx.gfx.passes` labels a stretch of drawing, `core/pass-ledger.ts` settles the answers per frame, the frame meter
      opens a breakdown on a tap (`ms=1`), the capture prints a line per shot, and the device pass reports p50 and p95
      per pass. Where the device has no timestamp queries every number is the CPU's time to submit, labeled as such.
      Headless Chromium's software adapter has timestamp queries, so the off-screen captures run the GPU path._ **iPhone
      18 Pro Max, 2026-12-02:** the device pass's Passes table filled from timestamp queries for every exhibit.
- [x] **E5.1 Where the Milliseconds Go.** _Built; the device pass and the human's Prediction and Explanation are open.
      Its own shadow map, scene, bloom and composite, each labeled; exploded, the layers stand as far apart as their GPU
      time (D58)._ **iPhone 18 Pro Max:** 60 fps, about 4 ms of GPU; the bloom (1.9 ms) costs three times the scene,
      which reopens D58.
- [x] **E5.3 Fewer Pixels**, which explains the resolution governor that has been running since Phase 1. _Built ahead of
      its phase, with Phase 5; the device pass and the human's Prediction and Explanation are open. Nothing about real
      frame times could be checked without a GPU (D39)._
- [x] Stretch: **E5.2 Many Lights.** _Built; explains three's own clustered lighting addon rather than replacing it, as
      its catalog entry allows. The human's Prediction and Explanation are open. 256 lights, 6 in a lit cell on average
      in the capture, the addon's lists read back and matched by `technique.ts` (D63). Device pass run 2026-12-04 on the
      iPhone: 60 fps, but frame p95 20.0 ms, the only exhibit yet whose p95 is over 17; the scene 5.87 ms of GPU at p50
      and 7.64 at p95. One cell (the break-it) was not measured._

---

## Phase 8. Capstone (L)

**Goal.** One continuous world with everything switched on, and a guided flight through it.

- [x] A single world that streams (E3.3, E3.5), culls on the GPU (E2.4, E2.5), uses LOD (E2.6) and is populated (E4.2,
      E4.3). _E3.5's tile tree over E3.3's streamer (moved into `kit` and `core`), 10,000 of E4.3's walkers on E4.2's
      flow field over the city's streets, culled on the GPU against the frustum, E2.6's pixel rule and the city's own
      depth pyramid (D59). Every system has its own switch. What did not compose cleanly is in E7.1's notes, under
      "Composition"._
- [x] **E7.1 The Tour:** a director's-commentary flight; pause anywhere and pull out the Lens. _Built, and the gallery's
      hero on a `full` device; the device pass and the human's Prediction and Explanation are open. Eight chapters, each
      with a line, an instrument (Lens, observer, or E5.1's exploded frame) and a link to the exhibit that taught it._
      **iPhone 18 Pro Max:** 60 fps, script p95 5.0 ms (at the budget), GPU about 3.7 ms, 81 draws.
- [x] Optional: **E7.2 Siege**, a small playable tower-defense slice built from Flow, Crowd and the Conveyor. _Built
      ahead of its phase, with Phase 6, on the `basic` tier; the device pass and the human's Prediction and Explanation
      are open. Its rules are `packages/sim/src/siege.ts`; its lesson is that the path is the weapon (D45)._
- [x] Polish: landing page, short captured clips, one written piece per wing drawn from the `NOTES.md` files. _A clip of
      every exhibit, filmed by the capture harness at a fixed step and encoded by the browser (D60), playing on its
      card; under the hero, what Cutaway is, each wing opened by its best clip, and "how this was made" with the device
      pass's numbers; seven written pieces at `?read=<wing>` (D61, D65). The wings' clips were filmed again, larger and
      less compressed (D75)._

**Done when.** A stranger can open one link on a phone or a laptop, be impressed in ten seconds, and understand
something after two minutes.

---

## Phase 9. The visitor's loop (M, proposed)

**Status.** Proposed, not accepted; nothing here is started. It comes from the research in
[reports/Teaching tools for Cutaway exhibits.md](../reports/Teaching%20tools%20for%20Cutaway%20exhibits.md) and from
where pull request 27 leaves the plan: every phase's main line built, and D64's three directions waiting on a choice.
The human accepts it, changes it or refuses it, and writes the decision. The report's limits apply to all of it: its
claims were checked against primary pages where those could be reached, some rest on abstracts or summaries, and none of
it was measured on a visitor to this gallery.

**Goal.** Give the visitor the loop the human already has (predict, measure, explain), and find out whether a stranger
understands anything. Phase 8's "done when" has no instrument; this phase builds one.

**Why before D64's directions.** The best-supported finding in the report is that a demonstration which is only watched
adds little or no understanding, and that a committed guess, an early contrast and a goal each help. Those are small
changes to every exhibit that exists, and they cost little script, which D64 records as the budget the phone is shortest
of. An exhibit added first would be built to the same watch-only template and reworked afterwards.

- [ ] **Spike S7, does a guess change what a stranger says?** Add the guess to E2.1, E2.5 and E2.4 only, the three whose
      break-it contradicts a common belief. Watch two or three people use each, with and without it, and ask "what was
      that showing you?". Write the answers in the exhibits' notes. If the guess changes nothing, stop here and say so.
- [ ] **A lesson step that asks.** `LessonStep` gains a step that takes one number by a gesture and keeps it for the
      session, shown beside the measured value in the HUD headline. No score, no gate, skippable. Headless and tested in
      `core` first. The question takes one of the five captions.
- [ ] **The break-it by the third step.** In 19 of the first 30 scripts the break-it is gated on the last step, and
      nothing follows it. Reorder each so the switch comes early and the principle caption comes straight after. The
      agent moves the gates; the words stay the human's, as in step 4 of the learning loop.
- [ ] **A goal for Play, and an end.** A goal is one counter in a range ("under 50 draw calls, no visible tree lost"),
      checked the way gates and capture counters already are. Reaching it, or the last caption, shows an end state where
      `next()` now does nothing. First in E2.3, E2.6, E3.3 and E7.2, whose Play has more than one interesting setting.
- [ ] **Steps that stage themselves.** Use the `enter` hook no exhibit uses, so a step sets the scene it talks about and
      a `step=N` link restores a view, not a caption over whatever the URL held. The clips' fixed-step filming (D60)
      already drives an exhibit through named states; an untouched exhibit performing its own reveal, and stopping on
      touch, reuses the same states.
- [ ] **"Builds on" and "next" in the catalog.** Two fields on `ExhibitMeta`, one onward link in the chrome and at the
      lesson's end, and a path of five or six `basic` exhibits offered on the landing page (D61) beside the wings. The
      build-order reasoning in this file is the data; it appears nowhere in the app today.
- [ ] **A legend on the Lens.** Only the rows of the shared visual language the open exhibit uses. A caption that names
      a color pulses the things of that color while it is current.
- [ ] **Reduced motion in the canvas, and the Lens without a drag.** Pull request 27's clips respect
      `prefers-reduced-motion`; the hero, the autopilots and the tour's flight do not. Cut to the observer view where a
      flight is not the lesson. Tap to place the Lens (WCAG 2.2, 2.5.7). A hidden live line of text fed by the HUD on a
      change of state.
- [ ] **The capture walks a lesson.** Drive each script from its first step to its end, tapping in the canvas where a
      gate needs it, so that E4.2, E4.3, E7.2, E6.3 and E6.6 are exercised end to end. Render the existing shots through
      a color-deficiency transform, to replace reasoning about which status colors collide with a picture.
- [ ] **A watched minute for every exhibit (human).** Hand someone a phone with one exhibit open, stay silent for a
      minute, ask what it showed, and write one line in the exhibit's notes. This is the measurement the phase turns on.
- [ ] **Decide: count behavior, or keep page views (human).** D33 deferred custom events until "something is worth
      counting". The candidates are seconds before the first touch, break-it toggled, the furthest step, and onward or
      exit, per exhibit, with no identifier. Confirm first that page views arrive at all, which D33 leaves unverified.
- [ ] **Decide: four questions about the visual language (human, on a phone outdoors).** They are set out in the
      report's "Decisions for the owner" table: whether the red end of the detail ramp reads as an alarm; whether
      hatching is an ordinary channel (E2.7's culled clusters are hatched as of D62) or reserved for exceptions; which
      status colors survive color deficiency; and whether the X-ray's thin bright lines survive daylight.

Recommended against, with the evidence in the report: badges, points, streaks, leaderboards, accounts, spaced
repetition, an introductory tutorial, a progress map, and a "seen" mark on cards (it would be the first visitor state in
storage, against D9).

**Done when.** A stranger handed any exhibit on the path, cold, can say its one idea after a minute; and every lesson
has a guess, a break-it by its third step, and an end.

### What the research says about D64's directions

D64 asks the human to choose between raw WebGPU (A), light probes (B) and clipmaps with virtual texturing (C). The
research does not choose for them. It bears on each:

- **B, light that bounces.** Shadows are the largest topic the standard references treat as core and Cutaway does not
  teach, and D23 names "a real shadow technique arrives" as a reason to reopen its baked occlusion. B would teach
  indirect light before direct shadow. If B is chosen, open its wing with shadow-map bias, which reuses E5.1's shadow
  pass and E2.2's frustum seen from outside and runs on `basic`, then E5.2 (built), then E5.4. The device pass's finding
  that full-screen passes are the expensive GPU work argues for one cascade before four.
- **A, without the engine.** The view the report found most reused in teaching is a frame scrubbed draw by draw, with
  the image so far. Whether three can stop after N draws is unchecked; a raw command encoder can. The scrubber fits A as
  its second exhibit, and with batching off it makes E2.1's 20,000 calls a slider.
- **C, detail without limit.** Mip aliasing (sample a texture at the scale it appears) is the idea virtual texturing
  rests on and the cheapest exhibit the report lists; it belongs before E3.8. Sixteen kilometers of terrain also meets
  the float precision that D29 documented, which the floating-origin candidate would show.
- **None of the three.** The same finding about fill rate makes overdraw the lesson the measured phone most wants: a
  pixel shaded and then covered was paid for twice. It needs no direction chosen, and it runs on `basic`.

The candidates the report lists that no direction covers are in the parking lot below.

---

## Phase 10. Light that bounces, and no engine (L)

**Goal.** D64's choice, decided on 2026-12-03: Direction B as the phase, Direction A as a short track beside it.
Indirect light the cheap way, shown with its failure modes; and the renderer under every other exhibit, written out by
hand.

**Why now, and not after Phase 9.** Phase 9 stays proposed. These two exhibits are built to the lesson template as it
stands, so they are two more for Phase 9 to rework if it is accepted: see "What Phase 10 leaves for Phase 9" below.

### B. Light that bounces

- [x] **Spherical harmonics and the probe blend, in `core`.** Two bands, projection and reconstruction; the grid, the
      trilinear blend between eight probes, and the visibility test. Headless and tested: known lighting comes back
      within a measured tolerance, a probe inside a building is detected, light leaks through a thin wall with the plain
      blend and not with the test. _`sh.ts`, `probe-grid.ts`, `box-tracer.ts`, `probe-gather.ts`, `probe-file.ts` (D69,
      D70)._
- [x] **The bake, on the CPU in Node.** The art kit's palette as albedo; three probe spacings; bake time, probe count
      and file size printed by `npm run bake`. _0.35 s, 0.76 s and 1.44 s for 504, 1,080 and 2,392 probes; 87, 187 and
      413 kB (D70)._
- [x] **A lit path beside the stage's `lit()`.** The grid as two textures and the per-pixel blend, in `gfx`
      (`probe-field.ts`, `probe-light.tsl.ts`). three's `LightProbeGrid` addon was read and not used (rule 4).
- [x] **E5.4 Bounce:** all five beats, both failure modes with their switches, probe spacing as Play. _Built on the
      `basic` tier (D71); device pass run 2026-12-04 on the iPhone. The human's Prediction and Explanation are open._
- [ ] **The device pass on E5.4 (human).** What only the phone can say: the cost of 32 texture reads a pixel and a 2048
      shadow map; script time while the wall moves and four probes a frame are gathered; whether both whole-texture
      uploads a frame are felt. _Untouched, on the iPhone, 2026-12-04: 60 fps, the scene 3.25 ms of GPU at p50 with its
      32 reads a pixel and the shadow map. The wall did not move, so the script while relighting and the uploads are
      still open._
- [x] **Bake on the GPU.** D64's later step: every probe live. Built as the "Every probe live" switch in E5.4 (Track R,
      D83): the gather in the fragment stage, every probe in the frame the wall moves. The build-time bake stays in Node
      (D70).
- [ ] **Shadow-map bias, as its own exhibit.** The research report's suggestion for opening this wing, and now the third
      shadow map written by hand (E5.1, E5.4). Not started.

### A. Without the engine

- [x] **E5.5 No Engine:** E2.2's town drawn by three and by raw WebGPU in the same frame, side by side; every pipeline,
      bind group and buffer listed by its label with its commands a frame; three's commands counted beside. _Built,
      `full` only; the raw renderer is inside the exhibit (D72). Device pass run 2026-12-04 on the iPhone. The human's
      Prediction and Explanation are open._
- [x] **The capture reads the raw target back.** _`shotPictures` (D73). In the captures the two pictures differ on about
      400 of 518,400 pixels._
- [x] **Render bundles.** _A Play control of E5.5 and not a separate exhibit: the town's draws recorded once and
      replayed, with the main thread's time for a frame beside the unbundled time (D72)._
- [ ] **The device pass on E5.5 (human).** It has never run on a real GPU or on WebKit: whether the raw pass draws at
      all on iOS; the script time of thousands of draws with and without the bundle; what Reuse off does to the frame.
      _Untouched, on the iPhone, 2026-12-04: the raw pass draws on iOS, 19 draws in 1.59 ms of GPU against 2.80 for
      three's, at 60 fps. The two pictures differ on 2,006 pixels (411 headless), and three counted 136 commands a frame
      (271 headless); neither has been looked into. The bundle and Reuse off are still open._
- [ ] **A pipeline cache exhibit.** D64's other follow-on: E3.4's compile hitch at the API's level. Not started.

**Done when.** On the phone, the red on the street reads as bounced light with the captions hidden, both of E5.4's
failure modes can be made and fixed with a thumb, and E5.5's line can be dragged across a town that does not change.

### What Phase 10 leaves for Phase 9

Phase 9 is not started. Three of its items now have two more exhibits to cover, and one is made a little harder:

- **The break-it by the third step.** Both new scripts already put the break-it at step three (E5.4) or last (E5.5,
  where the bundle is the better fourth step). E5.5's is one more script to reorder.
- **Steps that stage themselves.** Neither script uses the `enter` hook. E5.4's last two steps want a camera behind the
  wall and a wall that has moved; today the viewer has to do both.
- **The capture walks a lesson.** E5.4's gates are switches, which a walk can tap. E5.5's third gate is a choice in the
  sheet, not a primary control: the walk has to open the sheet, or the control has to move.
- **A legend on the Lens.** Harder for E5.5: its Lens gives every draw call its own color, which is a meaning with no
  row in the visual language's table, and a legend built from the table's rows will have nothing to say about it. E5.4
  adds two rows (stale and solid probes).
- **Reduced motion.** E5.4's wall tours the square by itself until the slider is touched: one more autopilot to still.

---

## Track W. Worlds (L)

**Goal.** Places made from rules: a seeded island, noise terrain, a voxel world, a generated dungeon. See D17 for why
this is in scope.

This is a track, not a phase: it runs beside the numbered phases, and each step lists what it waits for. Steps are in
build order.

- [x] **E6.1 Seed.** Waits for nothing. Brief is in `exhibits/seed/NOTES.md`. _Built; the device pass and the human's
      Prediction and Explanation are open._
- [x] **E6.2 Octaves.** After E6.1. Hash and noise move to `core` here, when a second exhibit needs them. _Built; `core`
      has `hash.ts` and `noise.ts`. The device pass and the human's Prediction and Explanation are open._
- [x] **E6.5 Rooms.** Waits for nothing but E6.1's hash. _Built; the device pass and the human's Prediction and
      Explanation are open. Its reveal is the Lens, not the observer: see its notes._
- [x] **E6.6 Doorways.** After E6.5. Reuses E2.2's plane tests. _Built; the device pass and the human's Prediction and
      Explanation are open. The plane tests, the dungeon generator and its mesh are in `core` now._
- [x] **Spike SW1, is a main-thread fallback ever needed?** _Reworded when E6.3 was built. The spike first asked how
      long one 32-cubed chunk takes to mesh on the main thread, to decide whether E6.3 could ship before the worker pool
      existed. The pool exists and E6.3 meshes in it, with no main-thread path (D27). What is left for a phone: open
      E6.3 on the reference phone and record "last chunk, in a worker" from the HUD, how long the landscape takes to
      appear, and whether a dig lands within a frame or two. If a phone has too few cores for the pool to keep up, or
      workers fail to start, that is the case for a fallback. In a worker in headless Chromium on the agent's machine a
      chunk takes 1.8 to 5.3 ms._ **iPhone, 2026-12-04:** tried for 18 s in `blocks`, which took 926 ms to arrive. Did
      each hole appear at once, within a frame or two of the tap? **yes**. Counted: headline 93,495, headlineOf
      12,487,500, blocks 2,081,250, chunks 128, meshMs 1, editedFaces 865, edits 54, drawCalls 114, triangles 186,991.
      _No fallback: on four cores the workers started and kept up, the human saw each of 54 edits within a frame or two,
      and a chunk's last mesh read 1 ms (the clock is whole milliseconds), against 1.8 to 5.3 headless. D27 stands._
- [x] **E6.3 Blocks.** After E6.2 and SW1. Better after Phase 3's worker pool. _Built on the worker pool; measured on
      the iPhone on 2026-12-02, SW1 answered on 2026-12-04. The human's Prediction and Explanation are open. Digging and
      placing were not driven in a browser: the capture harness cannot tap._
- [x] **E6.4 Bigger Quads.** After E6.3. _Built; the device pass and the human's Prediction and Explanation are open.
      The chunk fill and the greedy mesher are in `core` (D28). The catalog's "pixel-identical" does not hold: the
      capture counts 2,057 pixels of T-junction cracks, which the notes take as the lesson._
- [x] **E3.6 Infinite.** After E6.4 and all of Phase 3. _Built on `stream`'s scheduler with a generator transport (D29);
      the device pass and the human's Prediction and Explanation are open. Journey results are in its notes. "No edge"
      has a size: see "No edge" there._
- [x] Stretch: **E6.7 Tiles That Fit.** _Built; the device pass and the human's Prediction and Explanation are open. The
      solver is `core/wfc.ts`, tested on counts: every one of 200 towns satisfies every rule with backtracking, the same
      seed gives the same town, and towns with holes fall from 168 of 200 to none (D48)._
- [x] Stretch: **E6.8 Caves.** _Built; the device pass and the human's Prediction and Explanation are open. A 64 by 48
      by 64 diorama from 3D value noise (new in `core`) minus a height gradient; about 2,000 blocks over air, and 0 with
      the noise made 2D, which a test holds. Meshed on the main thread with E6.4's mesher (D49)._
- [x] Stretch: **E6.9 Biomes.** _Built; the device pass and the human's Prediction and Explanation are open. Five biomes
      mixed by weights from two slow fields; the worst seam at a border is about 1 m blended and 7 to 13 m without,
      which a test holds (D50)._

**Done when.** You can walk a voxel world with no edge on a phone, and a stranger can explain from E6.5 and E6.6 why a
dungeon is a graph.

---

## Track W2. Worlds, second set (L)

**Status.** Built, all ten (D77, D79, D81). The human asked for more Worlds exhibits on 2026-12-03; which ten and in
what order was an agent's proposal (D74). Strike, reorder or replace before a brief gets its Prediction. Phase 9, also
proposed, argues that the visitor's loop should come before any new exhibit; D74 says what that means for this track.

**Goal.** What a game needs next from the places the first set makes: light in the caves, room between the trees, water
that reaches the sea, a dungeon that can be finished, things larger than a chunk, and a save.

A track like the first: each step lists what it waits for, and steps are in build order. Every exhibit is on the `basic`
tier. Sizes are S to M each, the two voxel-world ones (E6.16, E6.17) M.

- [x] **Spike SW2, light to the pixel.** For E6.15. Two ways for a level per cell to reach a fragment: a 3D texture of
      the hill's 196,608 levels, read at the fragment's own cell (r187 exports `texture3D` and `texture3DLoad` from TSL
      and its WebGL 2 fallback has 3D textures; neither has been run here), or the level baked into vertex colors, with
      every chunk a change touches meshed again. Record what one changed torch costs each way in headless Chromium, and
      whether the capture's software renderer draws the first. The phone's number is the human's. _Answered: the 3D
      texture. It draws on both backends in the capture; a changed light costs 0.7 ms to pack and one 192 kB upload,
      against 2 to 3 ms for every chunk meshed again (D76)._
- [x] **E6.15 Torchlight.** After SW2, and waits for nothing else: E6.8's hill and E6.4's mesher are built. First
      because its hook is the strongest of the ten and it stands alone. Its brief is drafted when the build starts, as
      every brief in this track is: an exhibit's folder is how the build's sitemap knows an exhibit is built, so none is
      made before then.
- [x] **E6.10 Elbow Room.** Waits for nothing but E6.1's hash.
- [x] **E6.11 Downhill.** Waits for nothing but E6.2's terrain.
- [x] **E6.13 Keys Before Locks.** Waits for nothing but `core`'s dungeon.
- [x] **E6.14 A Thousand Dungeons.** After E6.13, whose solver is one of its measures.
- [x] **E6.16 Bigger Than a Chunk.** After E3.6, which is built. E3.6's `generateColumn` moved to `core` here, and its
      reader `parseColumn` to `stream`. _Built; device pass run 2026-12-04 on the iPhone. The human's Prediction and
      Explanation are open._
- [x] **Spike SW3, one thumb walks and digs (human, on the phone).** E6.3 digs on a diorama that orbits; E3.6 is walked.
      Find out whether a tap can dig while the same thumb steers, before E6.17 is designed round it. **iPhone,
      2026-12-04:** tried for 39 s in `infinite?dig=1`, which took 758 ms to arrive. With the thumb that steers, can you
      tap to dig without the walk stopping for more than a moment? **yes**. Did the taps dig where you aimed? **yes**.
      Counted: headline 64, downloaded 0, live 49, holes 0, inFlight 0, queued 0, memoryMb 4.59, traveledM 201.77,
      generateMs 2, hitches 0, digs 29, digsWalking 0, drawCalls 18, triangles 13,239. _Read with the counters: all 29
      digs were made with the stick let go (`digsWalking`, "dug with the stick held", is 0), over 202 m of walking. The
      thumb takes turns: steer, lift, tap, steer again, and the pause was short enough to answer yes. E6.17 should
      expect a dig between steps, not during one._
- [x] **E6.17 Only What Changed.** After E6.16 and SW3. _Built, round SW3's answer: a tap digs between steps, and
      nothing needs two thumbs. The save is three variable-length integers an edit, carried in the link: 120 blocks of
      tunnel are 362 bytes. The terrain update moves the roughness from 0.5 to 0.6 (D81). The device pass, and the
      human's Prediction and Explanation, are open. Digging and placing were not driven in a browser: the capture
      harness cannot tap, so its shots open a link that carries a save._
- [x] **E6.12 Switchbacks.** After E6.11, whose rivers are part of a road's price.
- [x] Stretch: **E6.18 Round the Corners.** After E6.8. The line in EXHIBITS' art direction is written: the wing's
      second look is faceted rock, beside the flat-shaded blocks (D17), and it says where each applies. _Built. Seed 1:
      29,748 vertices, one a crossed cell; 59,632 triangles against 25,092 for the same hill through E6.4's mesher; mean
      gap to the surface 0.01 of a block, 0.32 with the vertices left at cell centers (D79). The device pass, and the
      human's Prediction and Explanation, are open._
- [x] Stretch: **E6.19 Small Planet.** Waits for nothing but `core`'s 3D noise. _Built, on `core/cube-sphere.ts`.
      Measured: largest cell to smallest 1.39 to 1 with even cells, 4.97 to 1 without, and 46 to 1 for a flat map of the
      same 13,824 cells, where the catalog expected hundreds (D79). The device pass, and the human's Prediction and
      Explanation, are open._

**Done when.** On a phone you can light a cave, watch an explorer finish a dungeon nobody authored, and send someone a
link to a world with no edge that has your tower in it.

---

## Track R. Rays (L)

**Status.** Accepted by the human on 2026-12-05 (D80), as an agent proposed it on 2026-12-03. The track is `basic`: SR1
passed on both backends on the iPhone. Its rays are budgeted from SR2's warm number, 185,000 a millisecond, and the
budget and each exhibit's trace size are in D80 and under "Rules for the track" below. The exhibits have entries in
[EXHIBITS.md](./EXHIBITS.md), in "The frame"; whether Rays becomes a wing of its own is still the human's to decide.

**Goal.** A picture made by asking questions along lines instead of by drawing triangles. First one ray; then the tree
of boxes that makes a ray cheap; then a second ray, for shadow; then light that bounces, averaged out of noise; then the
reuse that lets it hold while you walk. On a phone, with the rays themselves standing in the world to be walked round.

**What "simulated" means here.** WebGPU has no ray tracing. Two proposals for it, acceleration structures
([gpuweb 11054](https://github.com/gpuweb/gpuweb/pull/11054)) and ray queries in WGSL
([gpuweb 11056](https://github.com/gpuweb/gpuweb/pull/11056)), were opened in October 2026 and were still open on
2026-12-03, with neither in the specification. So every ray here is traced by shader code we write, through a tree we
build. Rule 4 asks that of every exhibit anyway, and for once there is no built-in to switch off. three's screen-space
and temporal nodes (`SSGINode`, `SSRNode`, `TRAANode`, `TemporalReprojectNode`, `DenoiseNode`) are references only, as
its `LightProbeGrid` was for E5.4.

**Why this, after Phase 10.**

- **Phase 10 names the gap twice.** D70 gathers E5.4's probes with rays against boxes, in script, and says a bake on the
  GPU "would need a scene the GPU can trace". D71 says a shadow cannot be asked of the tracer for each pixel "without
  the scene in a texture". This track is the scene in a texture.
- **E5.4 shows the approximation; this shows what it approximates.** A light probe stores a blurred answer to the
  question a path tracer asks at every pixel. The same square, traced, is the picture E5.4's probes can be held against.
- **It spends the budget the phone has.** The device pass says the GPU has room and script does not (D64). A ray is
  texture reads in a loop on the GPU, and no script. The same pass says full-screen work is what this phone pays for,
  which is why rays are treated as a budget below and not as a given.

**The case against, from our own research.** The
[report on teaching tools](../reports/Teaching%20tools%20for%20Cutaway%20exhibits.md) ends its list of weak fits with
"SDF raymarching and shader play are saturated elsewhere", and ray tracing is taught well in many places. What those
places do not have is this gallery's view from outside: freeze, fly out, and the camera is an object in the town with
its rays leaving it, each one a line that can be walked round, with the boxes it asked about lit in order. The track
stands or falls on that reveal. E5.6 is small, and it is the test: if a stranger learns no more from it than from a
diagram, stop there and say so.

**What was checked, and what was not.** One throwaway page on 2026-12-03, not committed: a seeded town of boxes; a tree
over them in which every node also knows where to go when it is missed; the tree packed two texels a node into a float
texture; and a TSL `Loop` in the fragment stage of a full-screen quad that walks it with `textureLoad` and no stack.
Headless Chromium, software rendering, 960 by 540, towns of 4,096 and of 65,536 boxes.

| Question                                                           | WebGL 2      | WebGPU       |
| ------------------------------------------------------------------ | ------------ | ------------ |
| Does it compile and draw?                                          | Yes          | Yes          |
| Pixels that disagree with the same walk in script, of 57,600 tried | 0            | 0            |
| Box tests a ray, against the script's count                        | The same     | The same     |
| 518,400 rays drawn and read back                                   | About 100 ms | About 150 ms |
| The first frame, with the shader's compile                         | About 170 ms | About 220 ms |

So the walk can be written in TSL for both tiers, and it gives the script's answer. The count of tests a ray is left out
on purpose: it is E5.7's headline number, and the prediction is the human's. The check did not try a phone or any real
GPU, triangles, a second ray from the hit, a loop inside a loop, or adding frames together. Times on a software renderer
say what a capture costs and nothing about a phone.

**The agent's half of the spikes, 2026-12-04.** The track was still proposed then; this is the checking its spikes asked
for, committed this time. The walk is `core/ray-walk.ts` (script, with every sum rounded to 32 bits in the shader's
order) and `gfx/ray-walk.tsl.ts` (the fragment stage), tested in `core` against asking every box. `npm run pass-check`
runs all of it; the numbers below are from the agent's cloud machine, four cores and software renderers, and say nothing
about a phone.

| Asked, of 57,600 pixels into a town of 4,097 boxes | WebGL 2                    | WebGPU, off screen                | Phone, WebGPU             | Phone, WebGL 2     |
| -------------------------------------------------- | -------------------------- | --------------------------------- | ------------------------- | ------------------ |
| One walk a pixel: pixels that disagree with script | 0                          | 0                                 | 0                         | 0                  |
| ... first draw, then each draw after               | 110 ms, then 33 ms         | 100 ms, then 34 to 44 ms          | 462 ms, then 1 ms         | 184 ms, then 17 ms |
| A second ray from the hit, towards the sun         | 0 disagree                 | 0 disagree                        | 0 disagree                | 0 disagree         |
| ... first draw, then each draw after               | 130 to 160 ms, then 50 ms  | 113 to 128 ms, then 49 to 64 ms   | 211 ms, then 2 ms         | 150 ms, then 17 ms |
| A loop of walks: 2 paths of 3 walks, in two loops  | 0 disagree                 | 0 disagree                        | 0 disagree                | 0 disagree         |
| ... first draw, then each draw after               | 220 to 280 ms, then 150 ms | 216 to 288 ms, then 160 to 190 ms | 215 ms, then 4 ms         | 172 ms, then 16 ms |
| Box tests a pixel: one walk, two, a loop           | 67, 111, 296               | the same                          | the same                  | the same           |
| A million first rays into 50,001 boxes (SR2)       | 500 ms: 2,000 rays a ms    | 780 ms: 1,280 rays a ms           | 5.1 ms: 197,790 rays a ms | not run            |
| ... the same after the exhibits, and after a soak  | 500 ms, 533 ms             | not run headless                  | 5.4 ms, 3.8 ms            | not run            |

The first draw carries the pipeline's compile, so compiling costs about its difference from the next: 50 to 140 ms here,
the loop of walks the most. Each draw's time includes a read-back, which this machine rounds to a sixtieth of a second.
No walk ran out of its 512 steps. One thing three did need: a `Break()` followed by more statements in the same branch
compiles, with a WGSL warning that the rest is unreachable, so the walk's two exits are an if and an else.

**The phone's half, 2026-12-04.** The iPhone ran the same probes in the device pass; the two right-hand columns above
are its numbers, and the spikes below have its lines. Every walk agrees with script on every pixel, on both backends,
with no walk cut off. Compiling costs 130 to 170 ms on WebGL 2 and about 210 ms on WebGPU, except the first walk's
pipeline on WebGPU at about 460 ms. WebGL 2's 16 to 17 ms after the first draw is a frame's length: the read-back waits
for one, as it does headless, so it says nothing about the walk. The million rays are timed by the GPU's clock (D57);
the wall clock read 6, 7 and 5 ms. That is about 150 times the software adapter, and the run after the soak was the
fastest of the three, not the slowest. The probe traces first rays only, which leave the camera together and walk
similar paths; a bounce's rays scatter, and no probe has timed those.

**Spikes.**

- [x] **Spike SR1, the walk on the phone.** A page like `spike-s3.html`, with the walk above on WebGPU and, with
      `?gl=1`, on WebGL 2: does it draw, how many pixels disagree with script, and how long does its pipeline take to
      compile? Before the phone sees it, add headless what E5.8 and E5.9 need and the check did not try: a second ray
      from the hit, and a loop of walks. _The headless half of the first question is answered above._ If the fragment
      stage fails on the phone, the track is `full` and the walk moves into a compute pass. _Agent half done,
      2026-12-04: the page is `/spike-sr1.html` (`?gl=1` for WebGL 2), and the device pass runs the same three probes on
      both backends at once, a WebGL 2 renderer being made beside the WebGPU one, so `/?pass&pending=1` answers this
      without the page. Headless, a second ray from the hit and a loop of walks inside a loop both compile and agree
      with script on every pixel, on both backends (table above)._ **iPhone, 2026-12-04:** all three walks **pass** on
      both backends, webgpu and webgl2: 0 of 57,600 pixels disagree with script, 0 walks cut off, 66.9, 111.0 and 296.0
      box tests a pixel. About 461, 209 and 211 ms to compile on webgpu; 167, 133 and 156 ms on webgl2. The fragment
      stage does the work, so the track stays `basic`. **iPhone, 2026-12-17:** all three **pass** again on both
      backends, with the same counts. The first draws were 4, 6 and 9 ms on webgpu and 11, 15 and 22 ms on webgl2, so
      nothing like the 130 to 460 ms of 2026-12-04 was spent compiling; why is not known (a pipeline cache kept from the
      earlier passes is a guess, unchecked).
- [x] **Spike SR2, rays a millisecond.** A fifth probe for the device pass (`gfx/probes.ts`, D41): a million first rays
      into E2.2's town as boxes, off screen, timed by timestamp queries (D57), once after the warm-up and again after
      the soak, because a tracer runs the GPU flat out and heat is the risk. Every size below follows from this one
      number. E5.4's own device pass, still open, is an earlier hint: its 32 texture reads at every pixel are the same
      kind of work as one ray's walk, and lighter. _Agent half done, 2026-12-04: `RayRateProbe` in `gfx/probes.ts`. The
      pass runs it cold with the other probes, again once the exhibits are measured and again after the soak, and writes
      three lines under Spikes. It needs no compute, so a `basic` device runs it too, on the wall clock where there are
      no timestamp queries. The town is E2.2's placement with a nominal box for each kind, because the probes run before
      the art kit has loaded. Headless: 1,280 rays a millisecond on software WebGPU and 2,000 on software WebGL 2, at 90
      box tests a ray._ **iPhone, 2026-12-04:** **pass** all three times (0 of 10,000 disagree with script; 90.2 box
      tests a ray). A million rays into 50,000 boxes, by the GPU's clock: cold 5.1 ms, 197,790 rays a millisecond (wall
      6.0 ms, first draw 211 ms); warm 5.4 ms, 184,374 (wall 7.0, first draw 29 ms); after the soak 3.8 ms, 262,269
      (wall 5.0, first draw 23 ms). **iPhone, 2026-12-17:** **pass** all three times, with the same counts: cold 4.4 ms,
      229,003 rays a millisecond (wall 6.0 ms, first draw 17 ms); warm 4.3 ms, 230,523 (wall 5.0, first draw 30 ms);
      after the soak 4.8 ms, 207,082 (wall 7.0, first draw 32 ms).
- [x] **Spike SR3, what a capture costs.** The software renderer walked between 3 and 5 million rays a second in the
      check. A shot of 64 samples at 960 by 540, four rays a sample, is about 130 million rays: half a minute. Choose
      the shots' trace size and sample counts so that `npm run capture` and the clips (D60) stay quick. A shot's sample
      count goes in its URL, as every control does. _Answered, 2026-12-04 (D78). On this machine the committed walk does
      1.3 to 2 million rays a second into E2.2's town, less than the first check's smaller towns gave. A capture shot of
      a path traced exhibit traces 240 by 135, a quarter of the canvas each way, at `spp=8`: about a million rays, under
      a second. A shot of first rays only (E5.6, E5.7) traces 480 by 270, a tenth of a second a frame. A clip traces 240
      by 135 at one sample a frame and lets the frames add up, which is E5.9's lesson anyway: a tenth of a second a
      frame, about 17 s on a seven-second film._

**Rules for the track.**

1. **Rays are a budget**, as bytes are in Streaming and milliseconds in The frame. Every exhibit shows "rays this
   frame". The picture is traced into a target of its own size and stretched over the canvas, as `ScaledFrame` does for
   E5.3, and that size is what gives way when a frame is slow.
2. **Settle, then stop.** When nothing has moved and the picture has its samples, trace nothing: "rays this frame 0".
   E4.5's lesson, spent on heat.
3. **Every loop ends.** A walk has a fixed number of steps. A ray that runs out of them is counted on the HUD and drawn
   hatched, not hidden.
4. **Script is the reference.** The walk and the path are written in `core`, tested on counts, and draw the rays the
   observer shows. The shader takes its random numbers from `core/hash.ts` by pixel, sample and bounce, as script does,
   so the paths drawn in the world for a pixel are that pixel's paths, and a capture counts the pixels where the two
   disagree, as E2.4's and E5.5's do. Nothing is sampled from the clock (rule 5).
5. **Nothing ahead of need** (rule 10). `core` and `gfx` get each piece from the exhibit that first needs it. A ray
   against a box is already `box-tracer.ts`; the tree's walk arrives with E5.7, the sampler with E5.8, the adding-up
   with E5.9.

The arithmetic that sizes everything: a phone that walks R rays a millisecond, in an exhibit that gives rays G
milliseconds of the frame, has R times G rays. Path tracing spends about four a pixel a sample (the first hit, the sun,
one bounce, the sun again), so it lights a quarter of that many pixels each frame. The trace target's size comes from
there, not from the canvas.

**The budget (D80).** R is 185,000 first rays a millisecond: SR2's warm run on the iPhone, the slowest of its three. G
is 4 ms. So a frame has 740,000 rays, `RAYS_PER_FRAME` in `core/ray-budget.ts`, and each exhibit traces as many pixels
as that allows at its rays a pixel, in the canvas's shape, and never more than the canvas has. On the iPhone's canvas of
880 by 1,532:

| Exhibit                             | Rays a pixel a frame | Pixels a frame | Trace target, portrait | Of each side |
| ----------------------------------- | -------------------- | -------------- | ---------------------- | ------------ |
| E5.6 One Ray, E5.7 Twenty Questions | 1                    | 740,000        | 651 by 1,135           | 0.74         |
| E5.8 Line of Sight, 4 shadow rays   | 5                    | 148,000        | 291 by 507             | 0.33         |
| E5.8 with one shadow ray            | 2                    | 370,000        | 461 by 802             | 0.52         |
| E5.9 A Thousand Guesses             | 4                    | 185,000        | 325 by 567             | 0.37         |

Shadow and bounce rays will be slower than first rays by an amount nobody has measured, so these are ceilings: the
budget is one number, and it is what changes when the phone has timed them.

**Steps, in build order.** Each lists what it waits for.

- [x] **E5.6 One Ray** (S). Built: 26 boxes of E5.4's square, a ray a traced pixel, checked against script pixel by
      pixel in every capture.
- [x] **E5.7 Twenty Questions** (M). Built: 50,001 boxes, about 75 tests a ray, and the walk checked against script on
      both backends (D82).
- [x] **E5.8 Line of Sight** (M). Built: the dusk town with ray traced shadows, 291 by 507 on the iPhone at four rays to
      the sun, the camera and its rays as objects in the town, and the check on both backends (D82).
- [x] **Every probe live** (M). Built: a switch in E5.4 (D83). The gather is five draws in the fragment stage (D88),
      every probe's 192 walks and their rays to the sun in the frame the wall moves and none in a frame it does not; a
      capture holds all 1,080 probes to script's bake on both backends. _Needs the phone: what the five draws cost while
      the wall moves, at 2 m and at 1.5 m._
- [x] **E5.9 A Thousand Guesses** (M). Built: E5.4's square path traced, 325 by 567 on the iPhone at one bounce, two
      averages of half floats and the difference between them as the noise number, one pixel's last 64 paths standing in
      the town, and the check on both backends (D84).
- [ ] **E5.4 against the truth** (S). After E5.9. A wipe Lens in E5.4 or E5.9: the probes' light on one side, the traced
      light on the other, over the same boxes.
- [ ] **E5.10 Yesterday's Samples** (M). After E5.9.
- [ ] **The device pass on each (human).** What only the phone can say: rays a millisecond warm and after five minutes,
      whether grain on a small screen in daylight reads as light settling or as a fault, and whether a tap finds one
      pixel's rays under a thumb. _The measured half, iPhone, 2026-12-17: each of E5.6 to E5.9 was measured for ten
      seconds in its `moving` shot, tracing about 739,000 rays every frame, and each held 60 fps (frame p95 17.0 ms).
      The rays pass, by the GPU's clock at p50: E5.6 1.56 ms (about 474,000 rays a millisecond into 26 boxes), E5.8 2.69
      ms (274,000, one first ray and four to the sun), E5.7 5.44 ms (136,000 into 50,001 boxes, 71 tests a ray), E5.9
      7.42 ms (99,000, scattered). E5.7 and E5.9 are over the 4 ms the budget gives rays (D80), and E5.9's scattered
      rays run at about half of R; the budget has not been changed for it. With the pass that shows the picture, the GPU
      frame was 3.5, 9.6, 4.5 and 11.8 ms. Not measured: five minutes of tracing, and everything a hand or an eye has to
      judge._
- [ ] Stretch: **E5.11 The Same House Twice**, **E5.12 Aim**, **E5.13 Mirror**, **E5.14 Smooth What Agrees**.

The track is worth having at three stopping points. After E5.7 the gallery says what a ray is and why one is affordable.
After E5.8 it has ray traced shadows and E5.4's probes relit on the GPU. After E5.10 it path traces on a phone.

### The exhibits, as briefs

The track's exhibits are E5.6 to E5.14, at the end of "The frame" (D85). All are `basic` if SR1 holds on the phone, and
it held on the iPhone (2026-12-04). Numbers in the hooks are targets, as in the catalog.

#### E5.6 One Ray

- **Teaches.** A picture can be made by asking one question for every pixel: what is the nearest thing along this line?
- **Hook.** The square of E5.4's town, as the boxes its light bake sees, draws itself in squares the size of a thumb
  that halve until they are pixels. "Rays this frame 921,600."
- **Reveal.** Freeze and fly out, as in E2.2. The camera stays behind with a small screen held in front of it. A ray
  leaves the eye through each square of that screen and stops where it lands, in the color it found. Drag on the inset
  and one ray lights up, with every box it was tested against.
- **Break it.** "Nearest wins" off: the last box tested wins, and the square draws inside out. It is the depth test,
  seen from the other side.
- **Play.** Pixel size. Rays this frame follows the finger from under a hundred to a million.
- **Build.** `technique.ts`: a ray from a pixel, a ray against a box, keep the nearest. The same loop in the fragment
  stage over a data texture of the square's few dozen boxes. Tests a ray is every box, which is the number E5.7 is for.
- **Done when.** The reveal makes sense with captions hidden, and the phone holds 60 fps with a ray for every pixel.

#### E5.7 Twenty Questions

- **Teaches.** A ray does not ask every box. It asks a tree of boxes, and a box it misses rules out everything inside:
  E2.3's hierarchy, asked by a ray instead of by a frustum.
- **Hook.** E2.2's town of 50,000 objects, as boxes, drawn by rays. The HUD reads "tests a ray ?? of 50,000", and the ??
  is the human's to predict.
- **Reveal.** The Lens is a heat map of tests a pixel: cool sky, hot along the roof lines where a ray grazes box after
  box. For the observer one ray's walk is drawn in E2.3's colors: a box it entered yellow, a box it missed red, the box
  it hit green.
- **Break it.** Every box for every ray, on one strip of the screen so the phone survives.
- **Play.** The town's size, from a thousand objects to a hundred thousand, beside a number that hardly moves; and leaf
  size.
- **Build.** One more number a node, where to go on a miss, turns E2.3's tree into a list with shortcuts that script and
  shader walk the same way, with no stack. This is the walk that was checked.
- **Done when.** Tests a ray stays in the tens from a thousand objects to a hundred thousand, on the phone, and the walk
  drawn in the world can be followed box by box.

#### E5.8 Line of Sight

- **Teaches.** A shadow is a second question, asked from where the first ray landed: can the light be seen from here?
- **Hook.** The town at dusk with shadows that are sharp where a wall meets the ground and soft far from it.
- **Reveal.** From every hit a second line runs towards the sun: solid where it arrives, orange and dashed where
  something is in the way. Orange is already "rejected by occlusion".
- **Break it.** No second ray: a town lit like a diagram. A second switch starts the ray exactly on the surface, and the
  surface shadows itself in speckles.
- **Play.** The sun's size: a wider sun, softer shadows, more grain from the same rays. Shadow rays a pixel.
- **Build.** The walk, stopping at the first thing hit, since any hit answers the question; a point on the sun's disk
  from the hash. For contrast, E5.4's shadow map (D71) across a wipe.
- **Done when.** The soft edge reads at four shadow rays a pixel on the phone, and both switches show their failure.

#### E5.9 A Thousand Guesses

- **Teaches.** Light reaches a point from every direction, which is too many to ask. A path tracer asks one at random at
  each bounce and averages the answers: the picture starts as noise, and the noise halves each time the samples
  quadruple.
- **Hook.** E5.4's square at dusk comes out of grain, the wall's red spreading on the paving as "samples a pixel" climbs
  through 1, 4, 16, 64, 256.
- **Reveal.** Tap a pixel in the observer's view and its last 64 paths stand in the world, each a bent line in the color
  of the light it brought back. Most end in the sky. A few touch the sunlit wall and come back red.
- **Break it.** Keep only the last guess: the picture never settles. A second switch, no bounces, is E5.4's own: every
  shadow flat black.
- **Play.** Bounces, none to four. Hold still and the noise number falls; move and it starts again, which is the failure
  E5.10 answers.
- **Build.** `technique.ts`: one path. Hit, ask the sun as E5.8 does, choose a direction from the hash, go again. The
  average is two half-float targets, new into old. "Noise" is the difference between the odd samples' picture and the
  even samples', which needs no finished picture to compare with and which a headless test can hold to its halving.
- **Done when.** At the size SR2 allows, the red reads within a second of standing still on the phone, and the noise
  number halves between 64 samples and 256.

#### E5.10 Yesterday's Samples

- **Teaches.** A moving picture cannot wait for 256 samples. Find where each pixel was a frame ago and keep its average,
  if it is still the same surface.
- **Hook.** Walk the path traced square at one sample a pixel a frame, and it holds together.
- **Reveal.** The Lens shows the age of every pixel's history on the heat ramp. Young pixels trail behind each edge the
  camera passes.
- **Break it.** Reuse off: one raw sample a pixel. A second switch keeps history without asking whether it is the same
  surface, and E5.4's sliding wall leaves a ghost.
- **Play.** How much of the old average to keep: smooth and late, or quick and grainy.
- **Build.** Last frame's view and projection, and a history target that keeps each pixel's distance and normal to
  compare. three's `TemporalReprojectNode` and `TRAANode` are read, not used. It is the machinery the parking lot's
  temporal anti-aliasing needs, and it would retire that entry's phone risk or confirm it.
- **Done when.** A walk across the square shows no grain at walking pace at 60 fps on the phone, and both failures can
  be made and mended with a thumb.

#### Stretch

- **E5.11 The Same House Twice.** Instancing for rays: a tree for each kit model and one over the town's objects, and
  the ray is moved into the model's space instead of the model into the world. The town's 18 models are 3,882 triangles;
  50,000 objects made of them are 2.6 million. Break it: one tree over every triangle. Until it is built the track draws
  boxes, which is all most of the kit's buildings are (D70), and afterwards E5.8 to E5.10 can trace the kit's own
  shapes.
- **E5.12 Aim.** Not every guess is worth the same. Aim rays at a street lamp instead of hoping to hit it, and the same
  rays give a far cleaner picture. The noise number at a fixed sample count is the headline.
- **E5.13 Mirror.** A third kind of ray, the reflection, and a depth slider between two mirrors that face each other.
  For contrast, three's `SSRNode`, which cannot show what is off screen.
- **E5.14 Smooth What Agrees.** Blur the grain, but only between neighbors with the same normal and depth: one sample
  that looks like many. Its failure on show is the detail it rubs out.

**Done when.** On the phone the dusk square is path traced while you walk across it, inside the frame budget, and the
red on the paving settles within a second of standing still. A stranger who freezes, flies out and taps a pixel can say
where that pixel's light came from.

**Left out, on purpose.**

- Glass, and surfaces with textures. The kit is matte and colored from one palette.
- Anything moving in the tree but E5.4's one wall, which every ray tests, as `box-tracer.ts` does its loose boxes. A
  crowd would need the tree rebuilt or refitted every frame.
- A tracer in compute, with rays sorted into queues. Only if SR1 or SR2 says the fragment stage cannot do the work.
- Ray marching a distance field, the technique the report calls saturated. Stepping a ray through E6.3's blocks is a
  cousin of it that belongs to the Worlds wing, if anywhere.
- The browser's own ray tracing. Reopen when ray queries ship on a phone: "ours against the hardware's" is then a
  break-it switch worth having.

**Risks.**

- **The phone's rays a millisecond sizes everything.** SR2 measured first rays: about 185,000 to 262,000 a millisecond
  on the iPhone. Scattered rays, which E5.9 spends most of its budget on, came back short on 2026-12-17: about 99,000 a
  millisecond, so E5.9's 737,000 rays took 7.4 ms and not 4, at 60 fps all the same. If that has to come down, in this
  order: a smaller trace target and more frames to settle; let three draw the first hit and trace only from it; then
  compute, on `full`.
- **One large shader.** A loop of walks may compile slowly somewhere. Reports of WebGL on Windows unrolling such loops
  are old and were not rechecked, and the desktop browser this project tests on is still unrecorded (Phase 0). SR1
  measures the compile; E3.4's warm-up is the answer to a slow one. On the iPhone the slowest was about 460 ms.
- **Heat.** A tracer has no idle frame unless it is given one. Rule 2, and SR2 measured again after the soak. On the
  iPhone the run after the soak was the fastest, but the soak is five minutes of E3.3, not of tracing.
- **Noise is the lesson in E5.9, and it flickers.** Its "last guess" switch needs a slower rate under reduced motion,
  which Phase 9 already asks of the canvas.
- **Half-float targets to add frames into, on WebGL 2 on a phone.** E5.3 uses one, but the device pass has only measured
  WebGPU.

**For the human to decide.**

1. ~~Accept, change or refuse.~~ Accepted, 2026-12-05 (D80).
2. Where to stop: after E5.7, after E5.8 or after E5.10.
3. A wing of its own, "Rays", which is a decision of the kind D17 records, or five more exhibits in "The frame", where
   E5.4 and E5.5 went.
4. Its place beside Phase 9. If Phase 9 is accepted first, these are built to its template, with a guess before each
   break-it; E5.7's and E5.9's headline numbers are good ones to guess.

---

## Track M. Modern techniques (L, proposed)

**Status.** Proposed by an agent on 2026-12-15 and not accepted: nothing here is started, and no exhibit below has a
number, a catalog entry or a folder. On 2026-12-14 the human asked for a virtual geometry exhibit and for "other
exhibits showing 'modern' techniques like this". The first is E2.8 Near and Far, which is built in the same pull request
as this proposal (D89); this track answers the second. Eighteen techniques that engines took up between about 2015 and
2026 were each given a brief and then a skeptic's verdict: one came back build next, five later, ten park and two
refuse. The proposal is written in the pull request that builds E2.8 and stands on what that adds: E2.8's entry,
`gfx/cluster-draw` and D89. Accepting it takes a decision numbered after D89.

**Goal.** The six that came back build next or later, in the order their conditions clear: fog lit in a grid shaped like
the view, the edge collapse that makes E2.8's levels, a distance field asked for a shadow, the visibility buffer,
temporal accumulation, and rays marched through the depth image. One principle ties some of them to virtual geometry,
and it is Epic's own sentence about Nanite: the triangles drawn are "consistent and proportional to the number of
pixels" (Epic's Nanite page for 5.5, read 2026-12-15). Shortened: cost follows the screen, not the scene. It holds
outright for three of the six: the material run once a pixel, the screen used as the scene, and fog priced by a grid the
shape of the view. Two are kin and no closer: a distance field is a second copy of the scene whose cost follows its own
resolution, and temporal accumulation spreads a frame's cost over time. One is not tied to it at all: edge collapse is
the step under E2.8, older than this generation (from memory, unchecked), and here because E2.8 stands on it. The
techniques that hold the principle most exactly, where the frame asks for pages and a fixed pool answers (virtual
texturing, virtual shadow maps, geometry streamed by page), are all left out, because here the asking is answered in
script.

**The case against.** Six things, the first from the verdicts themselves.

- **The gallery's world is too light to need most of this.** These techniques make scenes affordable that are far
  heavier than a phone can draw. The gallery's scenes are a matte low-poly kit on a phone whose GPU has room (D64). In
  brief after brief the break-it moved a counter and nothing else. Drawing the town far side first should cost the
  reference iPhone nothing extra, if its GPU shades "only the visible primitives" as Apple's page on tile-based deferred
  rendering says (read 2026-12-15). Nobody has measured it (SM4), and this roadmap says the opposite under Phase 9: "a
  pixel shaded and then covered was paid for twice". Four bounces against one changes E5.4's square by 0.8 to 1.8 of 255
  on average (the skeptic ran `core`'s path tracer headless). The hardware already draws E2.7's 157,248 small triangles
  in a 3.25 ms scene. Temporal upscaling saves no time on a town that is cheap to draw. The catalog's own rule is that
  "nothing explains a technique faster than its absence", and an absence that costs nothing explains nothing.
- **Engines keep most of this list off their phone renderers.** Godot's renderer table reads "Not supported" in its
  Mobile column for volumetric fog, screen-space reflections, SSAO, SSIL, SDFGI, TAA and FSR 2. Unity's virtual
  texturing "is not supported on platforms that use ARM architecture". Epic says virtual shadow maps without Nanite are
  "likely not a good fit" (all three pages read 2026-12-15). Three of the six chosen are on Godot's list by name, and
  the distance field is there as SDFGI.
- **Phase 9 comes first by its own argument, and other work is open.** Phase 9 says an exhibit built before the
  visitor's loop is built to the watch-only template and reworked. This proposal does not answer that. Also open: E2.8's
  device pass, E5.10 and the device pass on the traced exhibits (Track R), the device passes on E5.4 and E5.5 and the
  shadow-map bias exhibit (Phase 10), and the human's Prediction and Explanation on many built exhibits.
- **Half of it is taught well elsewhere.** Temporal anti-aliasing, screen-space occlusion and reflection, and sphere
  tracing have many good explanations (the agent's recollection; no survey was made). Track R's test applies to each:
  what does the view from outside show that a diagram does not? Track R left out "ray marching a distance field" as "the
  technique the report calls saturated", and this track asks for it back.
- **Not all of it is of the generation asked about.** Edge collapse, sphere tracing and screen-space occlusion are older
  than 2015 (from memory, unchecked). What is recent is where engines put them: levels generated at import (by default
  in Godot; a checkbox in Unity's importer), a distance field as what Lumen's software ray tracing traces by default,
  the screen as the first thing Lumen traces (the last two read on Epic's pages).
- **One phone, a fast one (D68), and nothing here has run on it.** Every cost below is reasoned from a few of the device
  pass's numbers: E5.1's half-size bloom at 1.9 ms, E5.3's fog at 6.4 ms (twelve sheets at pixel ratio 1, so 337,040
  pixels), E5.4's 32 texture reads a pixel inside a 3.25 ms scene, E2.7's 0.04 ms cull of 5,120 clusters and its 3.25 ms
  scene, and E5.2's 5.87 ms scene. Three of the six lean on something three r187 has by source and this repository has
  never run.

**What was checked, and what was not.**

- Three sweeps of engine documentation and papers, and one of this repository, found more than thirty ideas. Those
  already built, and those with nothing to show here, were dropped; the rest were merged into eighteen candidates. Each
  got a brief, with every three r187 symbol it leans on found in `node_modules/three` by file and line, and each brief
  got a skeptic's verdict, which read those citations again.
- An engine or paper sentence in quotation marks below was found on its page on 2026-12-15 by the agent writing this,
  unless it is marked otherwise. The pages are Epic's, Unity's, Godot's and Apple's documentation, arXiv, and the W3C's
  WebGPU draft. "Unchecked" means from memory.
- Not read by anyone in this work: Karis's 2021 Nanite talk, Burns and Hunt's 2013 visibility buffer paper, the first
  ReSTIR paper, Sannikov's first radiance cascades paper, and Haar and Aaltonen's 2015 talk. Everything attributed to
  them is from memory.
- Run: the skeptic's headless runs of `core`'s path tracer for two briefs, and its probe of an integer render target's
  clear on WebGL 2 in headless Chromium, which a checker ran again with the same result. Nothing else. No spike below
  has been run, and nothing has been on a phone.
- The six briefs below are the candidates' briefs with their verdicts' fixes applied. Shade Once is changed the most.
  The facts in them were checked afterwards, as the next point says; the designs were not sent back to a skeptic.
- The finished proposal was checked on 2026-12-15 by three checkers, each against its sources: 110 claims about this
  repository, 42 about three r187 as installed, and 61 about what outside pages say. What they found wrong or loose is
  corrected in the text as printed, each correction against the source its checker cited.
- Still unverified: whatever is marked "unchecked", "from memory" or as a sweep's reading; the talks and papers listed
  above; every cost, since nothing here has been timed on a phone; whatever three r187 has by source and has never run
  in this repository, each named where it is used; and the designs.

**Spikes.** Five. Four need the phone and fit one sitting of the device pass.

- [ ] **Spike SM1, a 3D texture written by compute (phone).** For Light in the Air. Storage textures have never run in
      this repository on any backend. One compute pass writes a 44 by 77 by 64 half-float `Storage3DTexture`, a second
      reads it and writes another, and a fragment reads the result with filtering. Does it compile and run on the iPhone
      and in the capture's off-screen WebGPU path (D52)? Does a read-back agree with script's column, cell for cell?
      What do the two passes cost by timestamp query (D57)? three's `VXGIVolume` addon makes the same write and the same
      filtered read, which is proof by source and no more. If SM1 fails, the route nobody has costed is the 64 slices
      tiled into one 2D half-float target, which would be `basic`.
- [ ] **Spike SM2, the collapse in Node (no phone).** For One Edge Fewer. Run the collapse that only ever keeps an
      existing vertex on E2.8's island. How long does it take? A worker on a phone has seconds; if it is slow, the
      sequence is baked and replayed. What is each level's error against the variant that places new vertices, and
      against meshopt's simplifier at the same counts? Do loose boulders stall the chain the way D35 saw a building
      stall at 366 of 1,333 triangles?
- [ ] **Spike SM3, a march through a 3D texture (both backends, then the phone).** For Near Miss, and run before the
      decision that exhibit needs is spent. A 32-step `Loop` of filtered `texture3D` reads from an R8 `Data3DTexture` in
      a lit material's fragment stage. Filtered 3D reads have never run here: E6.15 reads its texture with
      `texture3DLoad`. Does it compile, do both backends agree with script, and what does it cost on the canvas's
      1,348,160 pixels?
- [ ] **Spike SM4, is shading twice paid for on this phone? (phone)** For Shade Once, and for the parking lot's
      "Overdraw and draw order". Two throwaway scenes, timed by the GPU's clock. E2.2's town with a material that adds
      up 16 lamps, drawn far side first and then near side first. E2.7's moon at its hook's distance with the same
      material, shaded as it is drawn and then shaded from an id target. Apple's page gives reason to expect no
      difference in the town: the GPU shades "only the visible primitives". It does not speak of draw order. If the moon
      shows none either, Shade Once is struck. The same spike proves the one capability the exhibit needs: an `r32uint`
      render target with a flat integer output, read back and compared with script.
- [ ] **Spike SM5, a march through the depth image (headless, then the phone).** For What the Camera Saw. Headless
      first: on E5.4's square, can either use be seen? By the skeptic's run of `core`'s path tracer, the light a bounce
      ray brings back is 1.1 of 255 at the median on the paving, and the sky the same march blocks is 3.6 of 255 on
      average. Then the phone: 16 steps, one ray a pixel, at half size and at full size, by timestamp query, which sizes
      the trace target as SR2 sized Track R's. The pass mark is set before the build: the march and its composite inside
      the 4 ms that D80 gives to rays.
- Half a Pixel Over has no spike of its own. E5.10's device pass is its spike: Track R's brief for E5.10 calls it the
  machinery temporal anti-aliasing needs, which "would retire that entry's phone risk or confirm it".

**Rules for the track.**

1. **A switch must cost the phone something.** A break-it's counter counts work the device in the visitor's hand did,
   and the HUD's GPU time moves with it (the number beside the frame-time strip and the per-pass breakdown, D57; the
   strip itself draws frame and script time). Where only a model can be shown, the HUD says it is a model: WebGPU's only
   queries are occlusion and timestamp (W3C draft of 16 November 2026, read), so nothing counts a shader's runs. A spike
   that finds the switch free on the reference phone strikes the exhibit.
2. **No new world** (D74's third test). Each starts from a scene that is built, or in E2.8's case is built in the same
   pull request as this proposal: E5.4's square, E2.2's town, E2.7's moon, E2.8's island.
3. **Nothing new in per-frame script.** The GPU has room and the main thread does not (D64). The work is in the bake, a
   worker, a compute pass or the fragment stage. This rule is what leaves the page-table family out.
4. **One unproven capability an exhibit, and its spike first.** A 3D storage texture, an integer render target, a
   filtered 3D read in a loop: each is in three r187 by source and has never run here.
5. **Full-screen work is a budget**, as rays are in Track R. A march or a sum goes into a target of its own size, and
   that size is what gives way when a frame is slow.
6. **three's own version is read, not used** (rule 4): `VXGIVolume`, `VolumetricLightingModel`,
   `VisibilityBufferDrawingPipeline`, `TRAANode`, `TAAUNode`, `SSGINode`, `SSRNode`, `GTAONode`, and meshopt's
   simplifier at run time.

**Steps, in build order.** Each lists what it waits for. The order is the order in which each one's conditions clear,
not a ranking. Titles are working titles; a number comes with an exhibit's catalog entry, the next at the end of its
section (D85), and "Risks" below says when that is: when its spike passes.

- [ ] **Light in the Air** (M to L, `full`, The frame). Waits for SM1. Verdict: build next.
- [ ] **One Edge Fewer** (M, `basic`, Culling). Waits for E2.8 to land, and for SM2. Verdict: later.
- [ ] **Near Miss** (M, `basic`, The frame, beside E5.7 and E5.8). Waits for SM3, then for a decision that reverses
      Track R's "left out". Verdict: later.
- [ ] **Shade Once** (M, `full`, The frame). Waits for E2.8 to land, and for SM4, which may strike it. Verdict: later.
- [ ] **Half a Pixel Over** (M, `basic`, The frame). Waits for E5.10 to be built and for its device pass, and for a
      decision that moves temporal anti-aliasing out of the parking lot. Verdict: later.
- [ ] **What the Camera Saw** (M, `basic`, The frame). Waits for SM5, and for E5.10 to be built, for a picture that
      holds while the camera moves. Verdict: later.

The track is worth having at three stopping points. After Light in the Air: one exhibit, the only one the skeptic could
not break, and 3D storage textures proven on the phone for whatever comes later. After Near Miss: three exhibits, none
of which adds a line to per-frame script. After What the Camera Saw: the gallery has the two things Lumen's software
tracing asks, the screen first and then a distance field, each shown from outside. Shade Once is outside those three on
purpose, because SM4 may strike it. The verdicts support the shortest reading: accept the first exhibit and the five
spikes, and decide the rest from what the spikes say.

### The exhibits, as briefs

Numbers in the hooks are targets, as in the catalog. Each brief ends with what the skeptic's verdict changed in it.

#### Light in the Air · `full`

- **Teaches.** Fog with light in it, worked out in a small grid: cut the camera's frustum into cells, light the fog once
  in each cell, add each column up from front to back, and let every pixel read the answer at its own depth. The cost is
  the grid's, whatever the size of the screen.
- **Hook.** E5.4's square at dusk with air in it: shafts of low sun between the houses, a halo round each street light
  (new light for this square: E5.4 is lit by the sun and the sky only, and the lamps round it are unlit models; E5.1's
  town has them glowing), mist drifting along the street. "Fog samples 216,832."
- **Reveal.** Freeze, E2.2's way. The frozen pyramid is no longer empty. One row and one column of its cells are drawn
  as wire, short near the camera and long at the far end, each tinted with the light it holds, and outside the pyramid
  there is no fog at all. E5.2 already shows a frustum cut into slices, so the new thing is the sum: single-step one
  column and its cells add up from the camera outward, each dimming what is behind it, and the last value is what a
  pixel reads.
- **Break it.** "Light the grid" off: the fog is marched for every pixel instead, at three's own 25 steps a pixel, on
  one strip of the screen so the phone survives. The picture does not change. The HUD's GPU time does, and "fog samples"
  reads the rate for a whole screen: 33,704,000 on the iPhone's 1,348,160 pixels.
- **Play.** Slices along the view, 16 to 128: at 16 every shaft is a stack of slabs, which is the grid's own flaw on
  show. A street light to drag with a thumb.
- **Build.** `technique.ts`: where cell (x, y, k) is in the world, with slice k at near times (far over near) to the
  power k over N, so cells lengthen with distance; and one column added up front to back. Tests on counts: a column of
  even fog matches the closed form within a tolerance, the cells tile the frustum with no gap, and the cell count does
  not depend on the canvas. `gfx`: two compute passes. One thread a cell writes the fog's density and the light
  scattered toward the camera (the sun through E5.4's shadow map, read as S5 read depth, and up to eight street lights
  in a plain loop) into a 3D storage texture. One thread a column adds its cells up into a second. There is no new
  full-screen pass: the stage's own fog term becomes one filtered read at the pixel's place and depth. The observer
  draws a capped set of cells, never 64 blended sheets, which is the cost E5.3 measured. Left out: sorting lights into
  cells, which is E5.2's idea. Also left out: a different sample point in each cell every frame, blended with the frame
  before. That is how the engines hide the slabs, and it is E5.10's idea in a volume; add it after E5.10, and only if
  slabs still show at 64 slices. Switched off: three's scene fog.
- **Done when.** The two compute passes and the read hold 60 fps on the phone at pixel ratio 2, "fog samples" does not
  change when the canvas does, and a stranger who has done E2.2 can say from the frozen pyramid where the fog was worked
  out.
- **Spike.** SM1.
- **Ships in.** Unreal: volume textures "relatively low-resolution and aligned to the camera frustum", smoothed by "a
  heavy temporal reprojection filter with a different sub-voxel jitter per frame", at "1 millisecond on PlayStation 4 at
  High settings". Godot calls it a "froxel buffer" and supports it "only ... in the Forward+ renderer, not the Mobile or
  Compatibility renderers". Unity HDRP's version is the sweep's reading, not read again here.
- **After the verdict.** The temporal blend came out as a second idea. The observer's draw got a budget. The break-it's
  denominator became three's 25 steps and not 64. The size went from M to M to L. The skeptic could not break the rest:
  no script, no new full-screen pass, and compute over 217,000 cells on a phone where E2.7's cull takes 0.04 ms.

#### One Edge Fewer · `basic`

- **Teaches.** Where a chain of levels comes from when nobody models it: collapse the edge that changes the shape least
  onto one of its own ends, again and again. No vertex is added or moved, so every level is a shorter list of triangles
  over the same points, and each level carries the error it cost, in meters. That stored error is what lets E2.6 and
  E2.8 choose a level by comparing pixels.
- **Hook.** E2.8's island, 524,288 triangles. A band of light sweeps it from shore to shore and the facets behind the
  band are larger; it sweeps again, and again. "Level 5: 16,384 triangles, error ?? m. Vertices added 0." The ?? is
  SM2's to supply and the human's to predict.
- **Reveal.** The Lens draws the current level's triangles as wire and every vertex of the original as a dot. Move the
  level slider: the wire spans fewer dots, dots that fell out of use go hollow, and no dot moves. At the slow end of the
  slider a step is one collapse: the next edge to go is lit, labeled with its error, and shrinks to one of its ends as
  two triangles close. Wire is drawn only where triangles are a few pixels across, and hatching elsewhere, as E2.7
  found.
- **Break it.** "Cheapest first" off: at the same triangle count, edges are collapsed shortest first, with no measure of
  what each one costs. Ridges and the shoreline cave in, and the level's error jumps. A second switch is the failure the
  engines document: "Boulders" scatters loose rocks on the island, a collapse cannot remove a part, and the chain stalls
  short of the count it was asked for.
- **Play.** The level, with single collapses at the slow end. "Keep the mesh's own vertices" off: each collapse puts a
  new vertex where the error is least, the dots drift off the originals, and every level needs a vertex buffer of its
  own, with "bytes for the chain" beside it.
- **Build.** `technique.ts`, plain typed arrays: a quadric for each vertex (the sum of squared distances to its
  triangles' planes), a heap of edges keyed by the cheaper of the two end-point collapses (`core/heap.ts`), a refusal of
  any collapse that flips a neighbor, and the live triangles appended to one index list each time the count halves. It
  runs in a worker at load, or replays a baked sequence if SM2 says the worker is too slow; the main thread's share of a
  frame is a draw range. The world is the island and not E2.7's moon, so the edge a visitor steps is the kind E2.8's
  groups collapse. The tests hold its counts and errors against three's bundled meshopt simplifier, which is not called
  at run time. three's `LOD` object is not used. D35's two findings are part of the lesson: "edge collapse cannot remove
  a part", and "an error in meters does not see a missing face".
- **Done when.** One collapse can be followed with captions hidden, "Cheapest first" off caves a ridge at the same
  count, and a test holds the whole chain to less than one more copy of the index list.
- **Spike.** SM2.
- **Ships in.** Unity's Mesh LOD: "The generator doesn't add any new vertices. All LODs reuse the same vertex buffer";
  "the maximum increase in size of the original index buffer is 100%"; and it may do badly on "meshes that consist of
  many disconnected pieces". Godot makes levels on import with "the meshoptimizer library" and picks them by "a
  screen-space metric". The algorithm is from the 1990s, and that Nanite builds its hierarchy by collapsing groups of
  clusters with locked borders is from a talk; both are from memory, unchecked. E2.8's own bake does it that way, by its
  notes.
- **After the verdict.** The break-it was "keep the mesh's own vertices" off, which swaps one good rule for another and
  breaks nothing on screen; it is now a Play toggle, and the break-it removes the one decision the technique makes. The
  world moved from the moon to E2.8's island. The headline lost a level count that was off by one. The skeptic's
  standing note: this supports E2.8 and is not of this generation, so judge it after E2.8 lands.

#### Near Miss · `basic`

- **Teaches.** Store, at every point of a coarse grid, the distance to the nearest surface. A ray can then jump that far
  without testing anything.
- **Hook.** E5.4's square, with a sun that crosses the sky in ten seconds (new here: E5.4's sun is fixed, D71, and its
  probes are baked for it, so the bounce is gathered again or left out). Every shadow swings with it, soft at its far
  end, with no grain and nothing drawn again. "Boxes tested 0. Steps a ray 11."
- **Reveal.** The Lens cuts the square at a slice, as E6.8's does, and paints the field on the cut: contour lines on
  darkened geometry, crowded against the walls and wide apart in the open. Freeze and fly out, tap the paving: that
  pixel's ray to the sun stands in the world as a chain of bubbles, each as wide as the distance read where it begins,
  large in open air and small where the ray skims a roof. A chain that shrinks to nothing has hit, and is orange and
  dashed.
- **Break it.** "Jump" off: ignore the distances and walk the ray a voxel at a time. "Steps a ray" goes from 11 to about
  90, and the HUD's GPU time follows. The second switch is the failure that ships. A thin fence is baked into the field;
  grow the voxel from the size that holds the fence to 1 m, and no sample falls inside it any more: its shadow thins and
  goes. E5.4's light leaked through its wall for the same reason.
- **Play.** The sun: where it stands, and how wide it is. The nearest a ray came to anything, over how far it had gone,
  says how soft the shadow is, so a wider sun costs no more steps. Across a wipe, the two answers the gallery already
  has to the same question: E5.8's four rays to the sun a pixel, with grain, and E5.4's shadow map, with none, which is
  drawn again whenever the sun or a wall moves.
- **Build.** `technique.ts`: the distance from a point to a box; the field as the least of those over the square's
  boxes, sampled on a grid (about 160 by 32 by 160 at 0.25 m, one byte a voxel, under a megabyte; a target); and the
  march: read the distance, step that far, stop after 32 steps or within a stated threshold of a surface, which a field
  of unsigned bytes needs. The same loop in script draws the bubbles, and counts steps for the tapped pixel and for a
  64-wide read-back, so "steps a ray" is a count and not only a time. Headless counts against `core/box-tracer.ts`,
  which is exact: of 10,000 hashed rays, how many the march calls blocked that are not, and the reverse. GPU: an R8
  `Data3DTexture`, filtered, read inside the town's own lit material, so three draws the first hit and only the shadow
  is marched. E5.4's wall stands still here: a `Data3DTexture` has no partial upload of its own in three r187 (D76), the
  one route by source, `renderer.copyTextureToTexture` with a box, has never run here, and a wall kept out of the field
  as an exact box would never show the failure. three's `RaymarchingBox` helper
  (`three/addons/tsl/utils/Raymarching.js`), which walks a box in equal steps and reads no distance, is read, not used.
- **Done when.** The sun can be dragged at 60 fps on the phone, both failures can be made with a thumb, and the bubbles
  teach more than the usual flat drawing of circles on a line. That last is Track R's own test: if they do not, stop
  after the spike and say so.
- **Spike.** SM3, then the decision.
- **Ships in.** Unreal: the distance is stored "in a volume texture"; a ray can "safely skip through empty space" ("this
  is sometimes called Sphere Tracing"); tracking the closest pass gives "an approximate cone intersection ... with no
  extra cost"; thin surfaces "can only be represented with a negative texel inside the mesh"; and, of Lumen's software
  ray tracing, "By default, Lumen traces only the merged Global Distance Field." Godot's SDFGI is a field that "will
  automatically follow the camera when it moves"; this one is a fixed box round the square.
- **After the verdict.** The failure switch could not happen as first written: the wall it was aimed at was the one
  thing kept out of the texture. Softness moved from the lesson to Play, so the idea is one: the jump. The hook was
  E5.8's sentence again; it is now a moving sun, which a shadow map must be redrawn for and a traced shadow must settle
  after. Steps became a count. "11" and "about 90" are still targets.

#### Shade Once · `full`

- **Teaches.** The rasterizer only has to say whose pixel this is. Write that name, four bytes, and run the material
  afterwards, once for each pixel, however small the triangles are.
- **Hook.** E2.7's moon at the distance where its triangles are a pixel or two across, at night, under 8 drifting
  colored lamps. "Material runs a pixel 1.00."
- **Reveal.** The Lens shows what the first pass wrote: no light and no color, only a flat patch for each triangle,
  colored from its number, as E2.7 colors its clusters. Freeze and fly out, as in E5.6: the camera stays behind holding
  its screen. Tap a pixel on that screen and its number is read out, "cluster 3,104, triangle 41". A line runs from the
  eye through the pixel to the one triangle it names, which lights up with its three corners marked and the three
  weights that place the pixel between them. That lookup is the whole second pass.
- **Break it.** "Shade as you draw": the material runs in the pass that draws the triangles, as E2.7's does today. What
  should move is the scene pass's GPU time, by timestamp query. Beside it is script's count of the 2 by 2 blocks of
  pixels that the frozen frame's triangles touch, labeled on the HUD as a model, since nothing on the device can count a
  shader's runs. Whether the time moves on the phone is SM4's question, and the exhibit is not built if it does not. A
  second switch shows what is given up: the id target cannot be multisampled, so with the technique on the moon's rim is
  stair-stepped, and with it off it is smooth.
- **Play.** Lamps in the material, 0 to 16. At 0 the old way wins, because finding the triangle again costs every pixel
  its table reads whatever the material is. The slider has a crossing point, and finding it is the play. A third state
  on the switch, "Depth first", draws depth alone and then shades only what matches it: the usual remedy for shading
  hidden surfaces, and the honest rival.
- **Build.** `technique.ts`: pack a cluster and a triangle into 32 bits and unpack them; resolve one pixel in script
  (the id, the triangle's three corners from E2.7's tables, where the pixel's ray crosses it, three weights, a normal, a
  color); and count the 2 by 2 blocks a list of triangles touches. Headless counts against a small moon rasterized in
  script: ids that disagree 0, runs a pixel exactly 1. GPU: pass one is E2.7's pulled draw (`gfx/cluster-draw`) into an
  `r32uint` target with depth and no multisampling, its only output a flat integer. Pass two is one quad that loads the
  id, pulls the three corners from the same storage buffers and runs the material, a plain loop over a table of lamps.
  The hook starts at 8 lamps because E5.2, a loop over each cell's lights, is the first exhibit on the phone with a
  frame p95 over 17 ms (5.87 ms of GPU at p50). Empty pixels are found by depth and not by a clear color. three's
  `VisibilityBufferDrawingPipeline` is the thing being taught: read, not used.
- **Done when.** On the phone the scene's GPU time is lower from ids than shaded as drawn at the hook's lamp count, the
  crossing point can be found with a thumb, and the tapped pixel's triangle agrees with script in every capture.
- **Spike.** SM4, which decides whether this is built at all.
- **Ships in.** Unreal's Nanite, by its consequences: it "runs in its own rendering pass that completely bypasses
  traditional draw calls", and some attributes "will be evaluated three times per pixel". Epic's page never says
  "visibility buffer"; that name for Nanite's output is from a 2021 talk, and the name's origin in a 2013 paper is from
  memory too. Both unchecked.
- **After the verdict.** The first brief stood in E2.2's town and broke it by drawing far side first. The skeptic called
  that fatal on the one phone this project measures, for the reason in the case against: the switch would cost nothing,
  and its counter would count runs that phone never made. This version moves to triangles a pixel wide, where shading as
  you draw is said to run the material several times over in 2 by 2 blocks (from memory, unchecked, and unknown on a
  tile-based GPU). It has no `basic` form, because E2.7's vertex pulling is `full`. WebGL 2 has a second obstacle: when
  a pass clears color, three's fallback clears each color attachment with a float call that an integer target rejects
  with a console warning (the skeptic's probe). By source the call is skipped when `renderer.autoClearColor` is false,
  which nobody has run. This brief was written after the verdict: its facts were checked afterwards, and its design has
  not been back to a skeptic.

#### Half a Pixel Over · `basic`

- **Teaches.** Nudge the camera by a different fraction of a pixel each frame and add the frames together. Each frame
  then looks through a new place in every pixel, so frames that each drew one sample hold many between them. Draw fewer
  pixels than the screen has and the same sum fills them in.
- **Hook.** The dusk town drawn at half size each way, with a thumb-sized patch of it magnified from the first second:
  every roof line is a staircase, and the water tower's legs crawl as the camera drifts. Then the edges settle. "Pixels
  drawn 337,040 of 1,348,160. Frames to fill a pixel 4."
- **Reveal.** Freeze and fly out, with E5.6's device: the camera stays behind holding its screen, and the magnified
  patch stands in the town as a grid of large pixels. In each pixel sit the places the last frames looked through it,
  one dot a frame, each in the color it found there. A roof edge runs through a pixel with some dots on the roof and the
  rest on the sky, and the pixel's color is their mix. Single-step the clock and one more dot lands. In the walking view
  the Lens is E5.10's: the age of each pixel's history on the heat ramp.
- **Break it.** "Nudge" off: every frame looks through the same point of each pixel, the history adds the same sample to
  itself, and the staircases are back. "Places seen by a pixel" falls to 1 and the cost does not change at all: the
  frames were always being added, and they had nothing new to say.
- **Play.** Pixels drawn, from all of them down to a quarter: "frames to fill a pixel" follows as 1, 2, 4. Offsets in
  the pattern, 1 to 16. Shake the camera at a quarter and the picture falls back to the pixels it really drew, which is
  the failure on show. The ghost behind something that moves is E5.10's second switch (E5.4's sliding wall) and stays
  there.
- **Build.** `technique.ts`: the sequence of sub-pixel offsets (Halton, bases 2 and 3, by frame number from the clock,
  never from time); the two numbers that shift a projection matrix by an offset; and the blend, with the old color held
  to the range of the nine new ones round it. Where a pixel was a frame ago is E5.10's function, reused. Tests on
  counts: N offsets are N different places and cover the pixel evenly; a straight edge's coverage, summed over N nudged
  samples, is within 1/N of the true area, and stays at 0 or 1 with the nudge off. `gfx`: the scene into a target of the
  chosen size with no multisampling, then one full-screen pass that reads it, its depth and the history and writes the
  new history: two half-float targets, swapped. The count of places seen since the pixel was last rejected is kept in
  alpha, and that count is the headline: it reads 1 behind a moving edge and climbs. There is no motion-vector pass: the
  town is still, and motion vectors are a second idea. three's `TRAANode`, `TAAUNode`, `TemporalReprojectNode` and
  `velocity` are read, not used. The notes on `TRAANode` and `TAAUNode` say "MSAA must be disabled", and the canvas is
  made with `antialias: true`, so the exhibit draws into a target of its own.
- **Done when.** The nudge can be seen to matter in the magnified patch on the phone, and the HUD's per-pass breakdown
  (D57) shows what the extra pass costs beside the scene, with a line on the HUD if it costs more. The town is cheap to
  draw, so the claim is sharpness and not time.
- **Spike.** None of its own: E5.10 and its device pass. The number to take from it is what a full-screen pass of about
  eleven reads a pixel into a half-float target costs on the phone: in GPU milliseconds on WebGPU, and on WebGL 2 as a
  change in frame time, because there the pass timer reads the main thread (D57).
- **Ships in.** Unreal's Temporal Super Resolution, whose page gives the arithmetic for half size each way, "(50 /
  100)^-2 = 4 frames to have at least one sample per pixel", and the failure, a picture that can look like "540p when
  displaying at 1080p while movement is happening". Epic's upscalers page says TAAU, TSR, DLSS, FSR and XeSS "all work
  the same with Unreal Engine": they "plug into the post-processing chain in the same location". Godot's TAA "can
  exhibit ghosting artifacts behind moving objects", and its Mobile renderer has neither TAA nor FSR 2. Unity's versions
  are the sweep's reading, not read again here.
- **After the verdict.** The headline was "samples in each pixel 16", which the frame does not hold: at a quarter of the
  pixels, sixteen samples in every screen pixel take 64 frames, not the third of a second the hook claimed. The ghost
  switch went back to E5.10, which already has it. The hook magnifies from the first second, because a staircase at full
  size cannot be seen at arm's length on this screen.

#### What the Camera Saw · `basic`

- **Teaches.** The picture you just drew, with its depth, is a small model of the scene. March a ray across it,
  comparing the ray's depth with the picture's, and you learn what stands near a pixel with no tree, no bake and no
  boxes asked. But the model is only a skin: nothing behind the first surface, and nothing off the screen.
- **Hook.** E5.4's square at dusk, the camera still. Contact shadow gathers under the eaves and the red wall's glow
  settles onto the paving over a second, as E5.9's picture settles. "Steps a ray 16. Boxes asked 0."
- **Reveal.** Freeze and fly out. What the frozen camera saw stands in the world as a shell: only the faces it could
  see, hanging in place, open behind, cut off at the screen's edges, torn where one building stood in front of another.
  One pixel's rays are drawn through it: green where a ray sinks just behind the shell and takes that point's color, red
  and dashed where it leaves the picture, orange and dashed where it passes behind something the camera saw only the
  front of. Turn the frozen camera and let go: the shell sweeps as E2.2's wedge does, the red wall drops off its edge,
  and the inset settles without the glow.
- **Break it.** "Screen rays" off: every ray answers with the sky, which is also what a miss returns, and the square has
  flat sky light and E5.4's black shadows. The failure needs no switch. It is the turn in the reveal, with "rays with no
  answer" climbing as the wall leaves the view.
- **Play.** Thickness, how deep the picture is taken to be behind each pixel: thin, and light leaks behind the lamp
  posts; thick, and every post drags a dark halo. Steps a ray, 4 to 32: fewer steps jump clean over thin things.
- **Build.** `technique.ts`: one ray against a depth image in plain arrays. Start from a pixel's point and normal, take
  a direction from the hash, step across the picture, call it a hit when the ray is behind the picture by less than the
  thickness, stop at the picture's edge, and count the three outcomes. Script runs it on a read-back of a small depth
  image to draw the observer's rays and to check the shader pixel for pixel in a capture, as Track R does. GPU: the town
  drawn once by three into a color target with a depth texture, as E5.1 already does on the phone. One quad pass at the
  trace target's size loads depth, rebuilds the point, takes the normal from four depth reads, marches, and reads the
  color at each hit. The result is added up while the view is still, in two half-float targets, new into old, as each of
  E5.9's two averages is kept (`gfx/path-tracer.ts`). The shell is the frozen frame's depth as a grid pushed out along
  the frozen camera's rays in the vertex stage, with cells that span a jump in depth dropped. One idea, three uses:
  which of occlusion and bounce this exhibit draws is SM5's to say, and reflection belongs to the planned E5.13 Mirror,
  which should then take this march as its contrast in place of three's `SSRNode`. Asking E5.4's probes on a miss is a
  second idea and is left out.
- **Done when.** The shell makes sense with captions hidden, turning the frozen camera puts the glow out, and the march
  and its composite fit SM5's pass mark on the phone.
- **Spike.** SM5. A picture that holds while the camera moves needs E5.10's reuse, so this waits for E5.10 or stays an
  exhibit for a still camera.
- **Ships in.** Unity HDRP: SSGI "uses the depth and color buffer of the screen to calculate diffuse light bounces",
  with a Mixed mode that "uses ray marching to intersect on-screen geometry and uses ray tracing to intersect off-screen
  geometry". Unreal: "Lumen features trace rays against the screen first ... before using a more reliable method if no
  hit is found, or the ray passes behind a surface." Godot's Mobile renderer has no screen-space reflections, SSAO or
  SSIL. The thickness trade is where a 2023 paper starts: horizon methods "cannot properly simulate light passing behind
  thin surfaces" (arXiv 2301.11376).
- **After the verdict.** The hook walked and turned, and one ray a pixel starts over at every move, so the hook now
  stands still and the turn belongs to the frozen camera. The fallback to probes came out as a second idea. The
  skeptic's measurement is the open risk: in this square the bounce a screen ray can find and the sky it can block are
  both a few parts in 255. If neither reads on a phone, what is left is the shell as the contrast inside E5.13.

**Done when.** On the phone, a visitor who has done E2.2 can freeze Light in the Air and say where the fog was worked
out; and for each exhibit built after it, the break-it costs the phone something the HUD can show.

**Left out, on purpose.** The other twelve candidates, each with its verdict.

- **Virtual texturing** (park). Cost, and passed over before: D64 did not choose its direction, "the direction with the
  most code in script", and nothing has changed that. The skeptic found one more script cost: three's only texture
  read-back allocates on every call, against the zero-allocation budget. It is virtual geometry's nearest kin (Epic:
  "similar goals for texture data that Nanite achieves with mesh data"), so its way back is named under "For the human
  to decide".
- **Virtual shadow maps** (park). Two ideas (pages on demand, and a cache), an unbuilt prerequisite (Phase 10's
  shadow-map bias exhibit), and virtual texturing's page machine again. Epic: "designed to be used with Nanite". The
  cache alone is a counter E5.4 could show today, and needs no track.
- **Geometry streamed by cluster page** (park). Already taught: its three break-its are E3.1's, E3.5's and E3.2's. What
  is new is that the cut does the asking, which would be one counter in E2.8 ("in memory N of M") if a count in Node
  shows that a view touches a small share of the pages.
- **Occlusion for each cluster** (park). Already taught: E2.5's test at E2.7's grain, and both of its switches are
  E2.5's. A switch in E2.7 at most.
- **Rasterizing small triangles in compute** (park). Cost, and nothing to see: the picture is the same by design, the
  hardware path is already cheap on this phone, and it adds two passes the size of the screen. `full` only. Reopen if a
  phone spike shows compute faster than the hardware at E2.7's hook.
- **Clipmaps** (park). Passed over before, as half of D64's direction C; older than this generation (2004, from memory,
  unchecked); and two of its beats retell E3.5. Sound and cheap, but nothing chosen stands on it, so it would be built
  ahead of need (rule 10).
- **Many lights by reservoir (ReSTIR; Unreal's MegaLights is the shipping relative)** (park). It waits on three unbuilt
  Track R exhibits (E5.10, E5.12, E5.14) and on scattered rays, which nobody has timed on a phone. MegaLights, which
  Epic calls "a stochastic direct lighting technique" and never a reservoir method, "requires hardware ray tracing",
  which WebGPU does not have. Perhaps the second half of E5.12 Aim. Reopen when E5.10 is built and Track R's device pass
  is run.
- **Light cached on surfaces (Lumen's surface cache)** (park). Its switch cannot be seen in the world it would stand in:
  the 0.8 to 1.8 of 255 above. It needs an enclosed place where the second bounce is most of the light, and that is a
  new world.
- **Radiance cascades** (park). Research: "leading implementations of RC either run in 2D or screenspace" (the abstract
  of arXiv 2607.20384, a 2026 paper Sannikov co-wrote), and no page read here shows a game shipping it. Its own brief
  doubts the idea fits a twelve-word caption. Its working title, Near and Far, is now E2.8's.
- **Gaussian splats** (park). Refused before (D64), and two of the three reasons stand: no CC0 capture that fits the
  kit, and no world shared with the rest. The third was the sort, and three r187 now ships a splat object that sorts in
  compute (by source; never run here). Blended pixels many layers deep are what this phone pays most for. The sort is
  better taught in the parked "Transparency sorting".
- **Tile-based rendering, and the render graph** (refuse). Platform blocker: the tile order cannot be read from WebGPU,
  the proof is a time on one phone, and the engines' fix, merging passes, cannot be done where there are no sub-passes.
  Two Play controls in E5.1 at most, behind a spike.
- **Data-oriented layout** (refuse). Named before, by the research report, among its weak fits (as "ECS layout"), and
  nothing changed: its number is a time, and the count offered in its place is arithmetic on an assumed cache line. Not
  a drawing technique.

Dropped before the briefs, so that every idea the sweeps found is accounted for:

- _Built already._ World streaming with stand-ins (E3.3, E3.5, E3.6, E6.16); instances and culling on the GPU, Forward+,
  mip streaming and dynamic resolution (E2.4, E2.5, E5.2, E3.2, E5.3); meshlets (E2.7); probes that are believed only
  about what they can see (E5.4).
- _The platform has no such thing._ Mesh shaders and variable-rate shading: the W3C WebGPU draft of 16 November 2026 has
  neither term.
- _Not this gallery's kind of lesson._ Layered materials (Unreal's Substrate) and strand hair: an authoring system and a
  product feature, with nothing to switch off in a flat-shaded town.
- _Left off the eighteen for room, each better as an extension than an exhibit._ Adaptive probe volumes (E5.4), sparse
  voxel octrees (the Worlds wing), order-independent transparency (after the parked "Transparency sorting"), projected
  decals (the kit's first textures, so an art decision), fluids on a grid (older than the window; from memory,
  unchecked), local exposure, neural texture compression (a dependency), implicit tiling for 3D Tiles (a caption in
  E3.5), clouds, water, voxel cone tracing, and Nanite's assemblies (E2.1's instancing inside one mesh).
- _Folded into a candidate above._ Cached shadow maps (virtual shadow maps), temporal anti-aliasing and checkerboard
  rendering (Half a Pixel Over), hash-grid and surfel light caches (the surface cache), screen-space probes (radiance
  cascades), the visibility bitmask (What the Camera Saw), GPU particle collision (Near Miss), sky lookup tables (Light
  in the Air), voxels for aggregate geometry, as in Nanite's foliage (One Edge Fewer), software occlusion culling on the
  CPU (occlusion for each cluster), and the render graph (tile-based rendering).

**Risks.**

- **The first exhibit is `full` only and leans on a capability never run here.** If SM1 fails on the phone or in the
  capture, the track has no build-next exhibit. Compute is how this one works, not what it teaches. Two `basic` routes
  exist by source: 64 slices drawn into a `RenderTarget3D`, which the brief rejected for its draw calls, and the tiled
  one nobody has costed.
- **Every cost is reasoned from a few numbers on one fast phone.** A slower phone, an Android phone and a WebGPU that is
  not WebKit's are all unmeasured (D68). The capture runs on a software renderer and proves the picture, never the
  speed.
- **Two of the six wait on E5.10, which is not built.** If its device pass confirms the parking lot's "highest phone
  risk", Half a Pixel Over falls and What the Camera Saw is left with a still camera.
- **Shade Once may be struck by its own spike**, and then nothing here finishes E2.8's story on the shading side. The
  finding would still be worth a line in the gallery: on this phone, a hidden opaque surface is free.
- **Small signals.** What the Camera Saw has a few parts in 255 to show in the square it stands in. Near Miss's soft
  edge and Half a Pixel Over's settling edges may not read on a small screen in daylight. Only the human can say.
- **Half-float targets on a phone's WebGL 2** are still unmeasured (Track R's open risk). Half a Pixel Over and What the
  Camera Saw both add frames into them.
- **Storage buffers.** The default limit is 8 a stage, and E2.7's cull already binds five (the skeptic's count). Shade
  Once's second pass reads E2.7's tables in the fragment stage; count before building.
- **The rewrites.** Each brief was changed after its verdict. Its facts were checked afterwards; its design was not sent
  back to a skeptic.
- **What it adds to the human's side.** Six more Predictions and Explanations, new rows for the visual language that
  nobody has agreed (a lit cell of air, a distance bubble, a pixel's id), and shafts of light, which go a step past the
  art direction's "distance fog". To keep "Coming soon" cards out of the gallery, an exhibit gets its catalog entry when
  its spike passes and not before.

**For the human to decide.**

1. Accept, change or refuse. The reading the verdicts support is the smallest: Light in the Air and the five spikes,
   with the rest decided by what the spikes say.
2. Where to stop: after Light in the Air, after Near Miss, or after What the Camera Saw.
3. Whether Track R's "left out" line on ray marching a distance field is reversed for Near Miss. Track R's list gives no
   rule for coming back, so this takes a decision of its own, as the parking lot asks of its entries; SM3 can run before
   it.
4. Whether One Edge Fewer belongs. It is not of this generation. It is here because E2.6 says its chain is "baked
   offline" and nothing in the gallery says how, and because E2.8's levels are made this way. It shows the collapse
   under E2.6's bake, not that bake: D35 made each kit level from the original, as a mesh of its own, ending in a box.
   E2.8 keeps a number for a plain LOD chain of the island beside its headline and draws no such chain, so the thing
   this exhibit explains will be counted there before it is shown here.
5. What SM4 means for the parking lot's "Overdraw and draw order". The spike is that exhibit's too. If hidden opaque
   surfaces are free on the phone, its lesson is blended overdraw (E5.3's fog), and by the one-idea rule it would come
   before Shade Once.
6. Whether to run virtual texturing's read-back spike in the same sitting: a small 8-bit target read back every frame on
   the phone, for its delay in frames, its script time and its garbage. It is the one thing that can move virtual
   geometry's nearest kin from parked to later. D64's own reopen clause, "Phase 10 is done", is not met.
7. A wing. Five of the six land in "The frame", which Track R has already filled. E2.7, E2.8, One Edge Fewer and Shade
   Once could be a wing of their own, and the parking lot says a new wing "is a decision of the kind D17 records".
8. Its place beside Phase 9. If Phase 9 is accepted first, these are built to its template, with a guess before each
   break-it. "Fog samples", "steps a ray" and "frames to fill a pixel" are good numbers to guess.
9. A CC0 capture of a small scene for Gaussian splats. D64's reopen condition is one only the human can meet.

---

## Track L. Learning (proposed)

Cars seen from above that learn to drive. An experiment (D91) with its findings, the lessons in order, their cost and
what to cut in [LEARNING.md](./LEARNING.md). Merged so that the demo could be shared; whether it becomes a wing is the
first box, and the human's.

- [x] The human says yes, no or smaller: yes to the third lesson (2026-12-23). What comes after the three is open.
- [x] E8.1 Survival of the Furthest and E8.2 Do As I Do, as prototypes, with PyTorch as their referee.
- [ ] The device pass's "Drivers" line and all three exhibits' rows from a phone, into LEARNING.md and the notes.
- [x] E8.3 The Oval Champion: overfitting (D92).
- [ ] Reward sliders on E8.1's evolution (S), and from what they show, reward by trial or not (M, after a spike).

---

## Side quests

Small and independent. Good for a short session, any time after Phase 3.

- **E3.7 Second Visit.** Cache storage and a service worker; the second load is instant and works offline.

## Parking lot

Ideas deliberately not scheduled. Move one into a phase only by writing a decision. D64 moved two of them into Phase 10
(raw WebGPU, and global illumination probes); its third direction, clipmaps and virtual texturing, is still here.

- Gaussian splats.
- Virtual texturing and terrain clipmaps.
- Audio.
- Physics beyond what an exhibit needs to make its point.
- WebXR.

Candidate exhibits from the research report, each with its one idea, break-it, number and prerequisites in the report's
"Future exhibits" table. None was prototyped or checked against the installed three.

- Shadow maps: bias, then cascades. Needs D23 reopened.
- Mipmapping and aliasing, beside E3.2.
- Overdraw and draw order, after E5.3.
- Depth precision and z-fighting, after E2.2. Whether three exposes reversed depth on both backends is unchecked.
- Transparency sorting, after E5.3.
- A simulation wing: fixed timestep after E4.5, then client prediction, then lag compensation and rollback. A new wing
  is a decision of the kind D17 records.
- Hierarchical pathfinding, after E4.2 and E6.5.
- Floating origin, beside E3.6. D29 chose not to rebase E3.6 itself.
- Temporal anti-aliasing: the highest phone risk of the list, and only one phone to measure it on (D68).
- A frame scrubbed draw by draw (see D64's direction A above).
- Three that stood on this line are planned in Track W2: Poisson-disk scattering as E6.10, a save as a delta as E6.17,
  and marching cubes, done as surface nets, as E6.18. The fourth, L-systems, is in the list below.

Considered for the Worlds wing's second set and left out, each with its reason in D74.

- Hydraulic erosion by raindrops, after E6.11. The first to bring back.
- Streets grown by rule, or traced through a field.
- A shape grammar for buildings.
- Trees by L-system or space colonization, after E6.1: the kit has none (E2.1 made do with bushes).
- Ambient occlusion for blocks, beside E6.4.
- Chunks stored as a palette and runs, beside E3.6.
- Tectonic plates under E6.2's noise.

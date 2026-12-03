# Roadmap

The long-term plan, in the order things should be built. Each phase ends with something that runs in a desktop or phone
browser and can be shown to someone.

**Sizes** are rough and assume agents do most of the typing: **S** is a session or two, **M** is about a weekend, **L**
is several weekends. They are for ordering, not for promises.

**Spikes** are short experiments that answer one question before work depends on the answer. Do them first in their
phase and write the result into [DECISIONS.md](./DECISIONS.md) or the exhibit's notes.

Exhibit numbers (E02, E12, ...) refer to [EXHIBITS.md](./EXHIBITS.md).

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

| Phase | Name                 | Size | Ships                                                               |
| ----- | -------------------- | ---- | ------------------------------------------------------------------- |
| 0     | Bootstrap            | S    | A deployed page on the phone, every gate working                    |
| 1     | Shell and X-ray kit  | L    | E00 Hello, X-ray                                                    |
| 2     | Culling on the CPU   | M    | E01 The Draw Call Tax, E02 The Frozen Frustum, E03 Divide the World |
| 3     | Streaming            | L    | E10 First Frame, E12 The Conveyor, E13 Hitch Hunter                 |
| 4     | Onto the GPU         | L    | E20 Swarm, E04 The Sieve, E05 Hide and Seek                         |
| 5     | Detail               | L    | E06 Far Enough, E11 Sharpen on Approach, E14 Horizon                |
| 6     | Scale                | M–L  | E21 Flow, E22 Crowd                                                 |
| 7     | The frame            | M    | E30 Where the Milliseconds Go, E32 Fewer Pixels                     |
| 8     | Capstone             | L    | E40 The Tour                                                        |
| 9     | The visitor's loop   | M    | Proposed: a guess, an early break-it, a goal, a watched minute      |
| 10    | Light, and no engine | L    | E33 Bounce, E60 No Engine                                           |
| W     | Worlds (a track)     | L    | E50 Seed to E55 Doorways, then E15 Infinite                         |
| W2    | Worlds, second set   | L    | Planned: E70 Elbow Room to E77 Only What Changed                    |

Why this order. Culling on the CPU comes first because it needs nothing but maths and has the best first reveal.
Streaming comes second because it is the other headline goal and it forces the headless architecture to prove itself.
GPU work comes third, once CPU versions exist to compare against: the "break it" switch of every GPU exhibit is the CPU
exhibit that came before it.

---

## Phase 0. Bootstrap (S)

**Goal.** A public URL showing a lit, spinning low-poly mesh at 60 fps on the reference phone, with every quality gate
in place.

- [x] Create the repository and add the files from [TOOLING.md](./TOOLING.md). Install, run `npm run fmt` once, commit
      with the lockfile.
- [x] Create `core`, `gfx`, `shell`, `kit`, `apps/lab` and `exhibits/00-hello-xray`, each with the minimum that
      compiles.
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
- [x] Choose a licence for the code (MIT).
- [ ] **Spike S0, soak.** Leave the page running for ten minutes on the phone. Record frame time at the start and end,
      and whether the tab survives. _Automated: the device pass (`/?pass`, D41) ends with a five-minute soak of E12 and
      writes this line. `&soak=600` makes it ten._ **iPhone 18 Pro Max, 2026-12-02:** 5.0 min of E12 The Conveyor,
      playing itself; the tab survived. First 30 s: p50 17.0, p95 17.0, max 33.0 ms; 3 long of 1800. Last 30 s: p50
      17.0, p95 18.0, max 34.0 ms; 5 long of 1801. Median by minute: 17.0, 17.0, 17.0, 17.0, 17.0 ms. Pixel ratio 2.00
      to 2.00.
- [x] **Spike S1, feature check.** Open three's own WebGPU examples for compute particles and for indirect drawing on
      the phone. Record what works. This is ten minutes of effort and tells you early whether Phase 4 has a problem on
      iOS. _Automated: the device pass runs two probes of our own through three's API (compute with a buffer read back;
      a compute-written indirect draw, read back) and writes this line. Both pass on headless Chromium's software
      adapter (D41)._ **iPhone 18 Pro Max, 2026-12-02:** compute with a buffer read back, **pass** (counted 682 of 1024,
      expected 682; 0 wrong entries in the list); indirect drawing, **pass** (indirect instance count 10, expected 10;
      10 of 16 columns lit, 0 wrong).
- [ ] Replace the guessed numbers in the budgets table in [ARCHITECTURE.md](./ARCHITECTURE.md) with calibrated ones.
      _The iPhone's numbers are recorded there: every exhibit at 60 fps, the most script about 6 ms at p95 (E06). No
      second phone is coming (D68), so nothing is left to wait for: whether the budgets stay as written, with E06 over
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
- [x] **E00 Hello, X-ray**, built with everything above.
- [x] E00 in portrait: Lens labels overlap each other and one runs off the right edge. _Fixed in the shell for every
      exhibit: labels are placed first come, first served, flip to the left of their anchor at the right edge, move up
      or down a row to clear each other, and are left out when there is nowhere to go
      (`packages/shell/src/label-layout.ts`). Seen in the phone capture; not yet checked on a real phone. A moved label
      has no line back to its anchor._

**Done when.** E00 passes the exhibit checklist on the phone, and one command captures it.

---

## Phase 2. Culling on the CPU (M)

**Goal.** Three exhibits that teach why you cull, how a frustum test works, and how a hierarchy makes it cheap. The
first set worth showing people.

- [x] Pick a CC0 low-poly pack and commit the handful of models needed. _KayKit City Builder Bits, see D15._
- [x] Seeded world scatter: a function from seed to tens of thousands of placed objects.
- [x] Instance buffers in `gfx`: one draw for many objects, visibility driven by an index list. _Data textures, not
      vertex buffers; see D12._
- [x] `core`: plane extraction from a view-projection matrix, sphere and box tests, uniform grid, bounding-volume
      hierarchy. All unit-tested. _Planes and the sphere and box tests are in `core/frustum.ts`, where E55 first needed
      them, now with a three-way box test and the frustum's corners. The grid and the hierarchy are
      `core/hierarchy.ts`._
- [x] **E01 The Draw Call Tax.** _Built; the device pass and the human's Prediction and Explanation are open. A park of
      bushes, since the kit has no tree; the plot stands in the world (D34)._
- [x] **E02 The Frozen Frustum.** _Built; the device pass and the human's Prediction and Explanation are open._
- [x] **E03 Divide the World.** _Built; the device pass and the human's Prediction and Explanation are open. Half a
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
      workers have only run in headless Chromium. Since E52 the pool is general (`WorkerPool`) and decoding is one kind
      of job on it._
- [x] `tools/bake`, first version: cut a world into chunks, write payloads and a manifest. _A 32 x 32 chunk world that
      wraps (D22): 443 kB of chunk recipes and a 19 kB manifest._
- [x] **Spike S3, payload format.** A small in-house binary layout decoded in a worker, or glTF per chunk? Measure
      decode time on a phone for both. Record the choice as a decision. _Measured in Node and in a Chromium worker; the
      answer is D20. The phone column is open: open `/spike-s3.html` on the phone._
- [x] Time-sliced GPU upload in `gfx`, and pipeline warm-up before first use. _D21. Run on WebGL 2 on a software
      renderer only._
- [x] **E10 First Frame.** _Built; the device pass and the human's Prediction and Explanation are open. The load is a
      replay on the simulated network, with the real files' sizes (D31). No real first frame on a real network was
      measured._
- [x] **E12 The Conveyor.** _Built; the device pass and the human's Prediction and Explanation are open. Its third
      break-it switch does not behave as the catalogue says: D21._
- [x] **E13 Hitch Hunter.** _Built; the device pass and the human's Prediction and Explanation are open. Whether "no
      flags with everything on" holds can only be answered on a real GPU: D24._

**Done when.** You can travel across the E12 world for five minutes on a phone at simulated 4G speed with no frame over
budget, and E13 can make a hitch appear and disappear on demand. **Share point 2.**

---

## Phase 4. Onto the GPU (L)

**Goal.** Move the work off the CPU and show the counter that makes people look twice.

- [x] **Spike S4, indirect on device.** A minimal compute-writes-instance-count, indirect-draw test of our own, on the
      phone. If iOS fails, find out whether a different buffer arrangement works before designing E04 around it. _The
      test exists (`packages/gfx/src/probes.ts`) and the device pass runs it: sixteen quads, every third rejected in a
      compute pass, survivors appended through an atomic counter, the count written into indirect arguments, one
      indirect draw into an off-screen target, pixels read back. It passes on headless Chromium's software WebGPU
      adapter, compute half and draw half. `/?pass=probes` runs it alone (D41)._ **iPhone 18 Pro Max, 2026-12-02:**
      compute writes the instance count, one indirect draw, result read back: **pass** (indirect instance count 10,
      expected 10; 10 of 16 columns lit, 0 wrong). The GPU culler against the CPU's test: **pass** (GPU kept 34325 of
      200000, CPU 34325; 0 disagree).
- [x] **Capture `full` exhibits headless.** _Added at the start of the phase: `?offscreen=1` draws on WebGPU into a
      target that is never presented, and a capture's held frame is read back and painted into a 2D canvas (D52). Every
      shot up to E52 passes that way on the software adapter with the WebGL 2 counters. `npm run pass-check` measures
      the `full` exhibits the same way._
- [x] **E20 Swarm.** The gentle introduction to compute: buffers, dispatch, reading a result back into a draw. _Built;
      the device pass and the human's Prediction and Explanation are open. Half a million particles by default, a
      million on the slider; the script path's picture matches the GPU's to 44 pixels in the capture._
- [x] Compute culling and compaction in `gfx`, following the layout in ARCHITECTURE. _`GpuCuller`: the survivor's atomic
      add is on the indirect draw's own count, so one pass compacts and writes the arguments (D53). A third device-pass
      probe culls 200,000 seeded spheres and agrees with core's CPU test exactly on the software adapter._
- [x] **E04 The Sieve.** _Built; the device pass and the human's Prediction and Explanation are open. A field of a
      million crates and bushes; about 10,500 drawn on the desktop capture; the main thread's cull is about 1 ms to
      dispatch on the GPU path and 12.8 ms on the CPU path at a million, in headless Chromium. The GPU's count read back
      agrees with the CPU's in every capture._
- [x] **Spike S5, depth pyramid.** Can a compute pass read the scene's depth and build a mip chain inside three's
      pipeline? If not, do it on the raw device, or fall back to occlusion queries, and note it under D1. _Yes, on the
      software adapter: compute reads a `DepthTexture` with `textureLoad` and writes the levels into a storage buffer
      (D54). A fourth device-pass probe checks it texel by texel._ **iPhone 18 Pro Max, 2026-12-02:** compute builds a
      depth pyramid from a drawn depth texture, read back: **pass** (6 levels, 683 texels, 0 wrong; nearest corner 0.250
      (drawn at 0.25), top 1.000).
- [x] **E21's compute step** (D42's promise). _The field stays in script; the agent step is a kernel, and the slider
      goes to 200,000 on a `full` device. 0.57 ms of main thread a tick for 200,000 on the software adapter (D56)._
- [x] **E05 Hide and Seek.** _Built; the device pass and the human's Prediction and Explanation are open. A city of
      193,600 objects: 2,282 drawn of 73,840 in view on the desktop capture. Mid head-turn, one phase leaves 115 objects
      a frame late and two phases none (D55). three's occlusion queries, the catalogue's contrast, are not built._

**Done when.** E04 holds 60 fps on a phone with an instance count that E02's CPU path cannot survive, and switching
between the two paths in one exhibit shows it. **Share point 3.**

---

## Phase 5. Detail (L)

**Goal.** Spend triangles and texels only where they can be seen.

- [x] `tools/bake`, second version: LOD chains via mesh simplification. _Each kit model gets a chain made with the
      meshopt simplifier in three's addons, ending in its bounding box: 63 levels, 597 kB, each level's error in
      `kit.json` (D35). KTX2 textures are not done: see the next line but two._
- [x] Screen-space-error LOD selection with hysteresis and dithered cross-fade. _The rule and the per-object state are
      `core/lod.ts`, tested on counts; `gfx/lod.ts` draws the result through the slot list (D36)._
- [x] **E06 Far Enough.** _Built; the device pass and the human's Prediction and Explanation are open. A town of 50,000
      objects, since the kit has no statue (D36)._
- [x] KTX2 textures in the bake. _Eight 2,048-pixel CC0 photographs from Poly Haven, committed as the JPEGs Poly Haven
      publishes, each baked into a KTX2 file: twelve levels, RGBA8 in sRGB, each level compressed alone with Zstandard.
      80 MB in all (D40, accepted by the human; "As built" there)._
- [x] **Spike S6, range requests.** Does the host honour HTTP Range for one mip level of a KTX2 file? If not, bake one
      file per resolution tier. _Yes: Vercel answers 206 with the exact bytes, cold or cached, and never compresses a
      ranged answer (D46). Asked of the live site; the preview is behind a sign-in, so the `.ktx2` files themselves are
      answered by E11's first visit after the merge._
- [x] Texture streaming in `stream` and `gfx`: smallest mips first, wanted mip from screen coverage, memory budget.
      _`stream/textures.ts` reads a KTX2 file's index by Range, fetches the tail in one more, then one level at a time,
      under a byte budget with an LRU over levels; tested on counts. `gfx/texture-levels.ts` decompresses in workers and
      makes a texture of what is held (D47)._
- [x] **E11 Sharpen on Approach.** _Built; the device pass and the human's Prediction and Explanation are open. Eight
      2,048-pixel photographs; streaming holds a walk of the wall at 8 MB of a 40 MB budget in the capture's small
      window, and streaming off reaches 85 MB and the simulated out-of-memory (D47)._
- [x] Hierarchical LOD: merged, simplified proxies for distant regions, refined as you approach. _The bake writes a tile
      tree over E12's world: six levels, a stand-in per tile, 1.4 MB (D37, D38). Refinement by screen-space error is
      `core/tile-select.ts` (first written as E14's `technique.ts`); each level loads through one of E12's streamers,
      wired by `kit/horizon-world.ts`._
- [x] **E14 Horizon.** _Built; the device pass and the human's Prediction and Explanation are open. The world is flat:
      the "peak" is a height slider (D38)._
- [x] Stretch: **E07 Meshlets.** _Built; the device pass and the human's Prediction and Explanation are open. A seeded
      moon of 327,680 triangles, cut at bake time into clusters of 32, 64 or 124 with meshopt's clusterizer; one compute
      pass culls them by frustum and normal cone into three indirect draws. From outside, 2,856 of 5,120 clusters face
      away and 144,896 triangles are drawn; the GPU agrees with the CPU (D62)._

**Done when.** E14 shows the whole world to the horizon on a phone, inside the frame and memory budgets.

---

## Phase 6. Scale (M–L)

**Goal.** Very large numbers of things that move with purpose.

- [x] `sim` package: grid, flow field, agent stepping. Headless, deterministic, tested by running thousands of ticks. _A
      grid, a flood-fill solver that can be sliced over ticks, an agent step with a lean away from crowded cells, an A\*
      search for comparison, and E41's rules. Tested on counts: every reachable cell has a path, no agent is ever in a
      wall, the same seed gives the same positions to the bit._
- [x] **E21 Flow.** _Built CPU-first on the `basic` tier; the device pass and the human's Prediction and Explanation are
      open. Agents step in script: 20,000 by default, 50,000 on the slider. The compute step came in Phase 4: where the
      device has compute, "Agents stepped by GPU" steps up to 200,000 with the same field, and the script stays as the
      comparison (D56)._
- [x] Baked animation textures for instanced, individually animated characters. _The bake reads a CC0 rigged character
      (KayKit Skeleton Minion, D43), simplifies it to 416 triangles and samples twelve clips into a half-float table of
      bone matrices; `gfx` draws any number in one call (D44)._
- [x] **E22 Crowd.** _Built on the `basic` tier, which holds up: it runs on WebGL 2. The device pass and the human's
      Prediction and Explanation are open. 3,000 characters by default, 10,000 on the slider (D44)._
- [ ] Stretch: **E23 Neighbours.**
- [x] **E24 Let It Settle.** _Added at the human's request: a kinetic sand table that teaches sleeping, the active set
      physics engines keep. Built on the `basic` tier; the device pass and the human's Prediction and Explanation are
      open. Grains are counted per cell, not tracked one by one (D51)._

**Done when.** Tens of thousands of animated agents route around obstacles you place with a finger, at 60 fps. _Not yet:
E21 routes 20,000 plain agents and E22 animates 3,000 standing ones; E41 does both for about 1,400 at once. No frame
rate has been measured on a phone._

---

## Phase 7. The frame (M)

**Goal.** Turn the tools on the frame itself.

- [x] Per-pass GPU timings surfaced as data, not only as a HUD strip. _Three's own timestamp pools, read by label (D57):
      `ctx.gfx.passes` labels a stretch of drawing, `core/pass-ledger.ts` settles the answers per frame, the frame meter
      opens a breakdown on a tap (`ms=1`), the capture prints a line per shot, and the device pass reports p50 and p95
      per pass. Where the device has no timestamp queries every number is the CPU's time to submit, labelled as such.
      Headless Chromium's software adapter has timestamp queries, so the off-screen captures run the GPU path._ **iPhone
      18 Pro Max, 2026-12-02:** the device pass's Passes table filled from timestamp queries for every exhibit.
- [x] **E30 Where the Milliseconds Go.** _Built; the device pass and the human's Prediction and Explanation are open.
      Its own shadow map, scene, bloom and composite, each labelled; exploded, the layers stand as far apart as their
      GPU time (D58)._ **iPhone 18 Pro Max:** 60 fps, about 4 ms of GPU; the bloom (1.9 ms) costs three times the scene,
      which reopens D58.
- [x] **E32 Fewer Pixels**, which explains the resolution governor that has been running since Phase 1. _Built ahead of
      its phase, with Phase 5; the device pass and the human's Prediction and Explanation are open. Nothing about real
      frame times could be checked without a GPU (D39)._
- [x] Stretch: **E31 Many Lights.** _Built; explains three's own clustered lighting addon rather than replacing it, as
      its catalogue entry allows. The device pass and the human's Prediction and Explanation are open. 256 lights, 6 in
      a lit cell on average in the capture, the addon's lists read back and matched by `technique.ts` (D63)._

---

## Phase 8. Capstone (L)

**Goal.** One continuous world with everything switched on, and a guided flight through it.

- [x] A single world that streams (E12, E14), culls on the GPU (E04, E05), uses LOD (E06) and is populated (E21, E22).
      _E14's tile tree over E12's streamer (moved into `kit` and `core`), 10,000 of E22's walkers on E21's flow field
      over the city's streets, culled on the GPU against the frustum, E06's pixel rule and the city's own depth pyramid
      (D59). Every system has its own switch. What did not compose cleanly is in E40's notes, under "Composition"._
- [x] **E40 The Tour:** a director's-commentary flight; pause anywhere and pull out the Lens. _Built, and the gallery's
      hero on a `full` device; the device pass and the human's Prediction and Explanation are open. Eight chapters, each
      with a line, an instrument (Lens, observer, or E30's exploded frame) and a link to the exhibit that taught it._
      **iPhone 18 Pro Max:** 60 fps, script p95 5.0 ms (at the budget), GPU about 3.7 ms, 81 draws.
- [x] Optional: **E41 Siege**, a small playable tower-defence slice built from Flow, Crowd and the Conveyor. _Built
      ahead of its phase, with Phase 6, on the `basic` tier; the device pass and the human's Prediction and Explanation
      are open. Its rules are `packages/sim/src/siege.ts`; its lesson is that the path is the weapon (D45)._
- [x] Polish: landing page, short captured clips, one written piece per wing drawn from the `NOTES.md` files. _A clip of
      every exhibit, filmed by the capture harness at a fixed step and encoded by the browser (D60), playing on its
      card; under the hero, what Cutaway is, each wing opened by its best clip, and "how this was made" with the device
      pass's numbers; seven written pieces at `?read=<wing>` (D61, D65)._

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

- [ ] **Spike S7, does a guess change what a stranger says?** Add the guess to E01, E05 and E04 only, the three whose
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
      `next()` now does nothing. First in E03, E06, E12 and E41, whose Play has more than one interesting setting.
- [ ] **Steps that stage themselves.** Use the `enter` hook no exhibit uses, so a step sets the scene it talks about and
      a `step=N` link restores a view, not a caption over whatever the URL held. The clips' fixed-step filming (D60)
      already drives an exhibit through named states; an untouched exhibit performing its own reveal, and stopping on
      touch, reuses the same states.
- [ ] **"Builds on" and "next" in the catalogue.** Two fields on `ExhibitMeta`, one onward link in the chrome and at the
      lesson's end, and a path of five or six `basic` exhibits offered on the landing page (D61) beside the wings. The
      build-order reasoning in this file is the data; it appears nowhere in the app today.
- [ ] **A legend on the Lens.** Only the rows of the shared visual language the open exhibit uses. A caption that names
      a colour pulses the things of that colour while it is current.
- [ ] **Reduced motion in the canvas, and the Lens without a drag.** Pull request 27's clips respect
      `prefers-reduced-motion`; the hero, the autopilots and the tour's flight do not. Cut to the observer view where a
      flight is not the lesson. Tap to place the Lens (WCAG 2.2, 2.5.7). A hidden live line of text fed by the HUD on a
      change of state.
- [ ] **The capture walks a lesson.** Drive each script from its first step to its end, tapping in the canvas where a
      gate needs it, so that E21, E22, E41, E52 and E55 are exercised end to end. Render the existing shots through a
      colour-deficiency transform, to replace reasoning about which status colours collide with a picture.
- [ ] **A watched minute for every exhibit (human).** Hand someone a phone with one exhibit open, stay silent for a
      minute, ask what it showed, and write one line in the exhibit's notes. This is the measurement the phase turns on.
- [ ] **Decide: count behaviour, or keep page views (human).** D33 deferred custom events until "something is worth
      counting". The candidates are seconds before the first touch, break-it toggled, the furthest step, and onward or
      exit, per exhibit, with no identifier. Confirm first that page views arrive at all, which D33 leaves unverified.
- [ ] **Decide: four questions about the visual language (human, on a phone outdoors).** They are set out in the
      report's "Decisions for the owner" table: whether the red end of the detail ramp reads as an alarm; whether
      hatching is an ordinary channel (E07's culled clusters are hatched as of D62) or reserved for exceptions; which
      status colours survive colour deficiency; and whether the X-ray's thin bright lines survive daylight.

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
  indirect light before direct shadow. If B is chosen, open its wing with shadow-map bias, which reuses E30's shadow
  pass and E02's frustum seen from outside and runs on `basic`, then E31 (built), then E33. The device pass's finding
  that full-screen passes are the expensive GPU work argues for one cascade before four.
- **A, without the engine.** The view the report found most reused in teaching is a frame scrubbed draw by draw, with
  the image so far. Whether three can stop after N draws is unchecked; a raw command encoder can. The scrubber fits A as
  its second exhibit, and with batching off it makes E01's 20,000 calls a slider.
- **C, detail without limit.** Mip aliasing (sample a texture at the scale it appears) is the idea virtual texturing
  rests on and the cheapest exhibit the report lists; it belongs before E17. Sixteen kilometres of terrain also meets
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
- [x] **E33 Bounce:** all five beats, both failure modes with their switches, probe spacing as Play. _Built on the
      `basic` tier (D71); the device pass and the human's Prediction and Explanation are open._
- [ ] **The device pass on E33 (human).** What only the phone can say: the cost of 32 texture reads a pixel and a 2048
      shadow map; script time while the wall moves and four probes a frame are gathered; whether both whole-texture
      uploads a frame are felt.
- [ ] **Bake on the GPU.** D64's later step: every probe live. Not started; D70 says what it would need.
- [ ] **Shadow-map bias, as its own exhibit.** The research report's suggestion for opening this wing, and now the third
      shadow map written by hand (E30, E33). Not started.

### A. Without the engine

- [x] **E60 No Engine:** E02's town drawn by three and by raw WebGPU in the same frame, side by side; every pipeline,
      bind group and buffer listed by its label with its commands a frame; three's commands counted beside. _Built,
      `full` only; the raw renderer is inside the exhibit (D72). The device pass and the human's Prediction and
      Explanation are open._
- [x] **The capture reads the raw target back.** _`shotPictures` (D73). In the captures the two pictures differ on about
      400 of 518,400 pixels._
- [x] **Render bundles.** _A Play control of E60 and not a separate exhibit: the town's draws recorded once and
      replayed, with the main thread's time for a frame beside the unbundled time (D72)._
- [ ] **The device pass on E60 (human).** It has never run on a real GPU or on WebKit: whether the raw pass draws at all
      on iOS; the script time of thousands of draws with and without the bundle; what Reuse off does to the frame.
- [ ] **A pipeline cache exhibit.** D64's other follow-on: E13's compile hitch at the API's level. Not started.

**Done when.** On the phone, the red on the street reads as bounced light with the captions hidden, both of E33's
failure modes can be made and fixed with a thumb, and E60's line can be dragged across a town that does not change.

### What Phase 10 leaves for Phase 9

Phase 9 is not started. Three of its items now have two more exhibits to cover, and one is made a little harder:

- **The break-it by the third step.** Both new scripts already put the break-it at step three (E33) or last (E60, where
  the bundle is the better fourth step). E60's is one more script to reorder.
- **Steps that stage themselves.** Neither script uses the `enter` hook. E33's last two steps want a camera behind the
  wall and a wall that has moved; today the viewer has to do both.
- **The capture walks a lesson.** E33's gates are switches, which a walk can tap. E60's third gate is a choice in the
  sheet, not a primary control: the walk has to open the sheet, or the control has to move.
- **A legend on the Lens.** Harder for E60: its Lens gives every draw call its own colour, which is a meaning with no
  row in the visual language's table, and a legend built from the table's rows will have nothing to say about it. E33
  adds two rows (stale and solid probes).
- **Reduced motion.** E33's wall tours the square by itself until the slider is touched: one more autopilot to still.

---

## Track W. Worlds (L)

**Goal.** Places made from rules: a seeded island, noise terrain, a voxel world, a generated dungeon. See D17 for why
this is in scope.

This is a track, not a phase: it runs beside the numbered phases, and each step lists what it waits for. Steps are in
build order.

- [x] **E50 Seed.** Waits for nothing. Brief is in `exhibits/50-seed/NOTES.md`. _Built; the device pass and the human's
      Prediction and Explanation are open._
- [x] **E51 Octaves.** After E50. Hash and noise move to `core` here, when a second exhibit needs them. _Built; `core`
      has `hash.ts` and `noise.ts`. The device pass and the human's Prediction and Explanation are open._
- [x] **E54 Rooms.** Waits for nothing but E50's hash. _Built; the device pass and the human's Prediction and
      Explanation are open. Its reveal is the Lens, not the observer: see its notes._
- [x] **E55 Doorways.** After E54. Reuses E02's plane tests. _Built; the device pass and the human's Prediction and
      Explanation are open. The plane tests, the dungeon generator and its mesh are in `core` now._
- [ ] **Spike SW1, is a main-thread fallback ever needed?** _Reworded when E52 was built. The spike first asked how long
      one 32-cubed chunk takes to mesh on the main thread, to decide whether E52 could ship before the worker pool
      existed. The pool exists and E52 meshes in it, with no main-thread path (D27). What is left for a phone: open E52
      on the reference phone and record "last chunk, in a worker" from the HUD, how long the landscape takes to appear,
      and whether a dig lands within a frame or two. If a phone has too few cores for the pool to keep up, or workers
      fail to start, that is the case for a fallback. In a worker in headless Chromium on the agent's machine a chunk
      takes 1.8 to 5.3 ms._
- [x] **E52 Blocks.** After E51 and SW1. Better after Phase 3's worker pool. _Built on the worker pool; the device pass,
      SW1's phone numbers and the human's Prediction and Explanation are open. Digging and placing were not driven in a
      browser: the capture harness cannot tap._
- [x] **E53 Bigger Quads.** After E52. _Built; the device pass and the human's Prediction and Explanation are open. The
      chunk fill and the greedy mesher are in `core` (D28). The catalogue's "pixel-identical" does not hold: the capture
      counts 2,057 pixels of T-junction cracks, which the notes take as the lesson._
- [x] **E15 Infinite.** After E53 and all of Phase 3. _Built on `stream`'s scheduler with a generator transport (D29);
      the device pass and the human's Prediction and Explanation are open. Journey results are in its notes. "No edge"
      has a size: see "No edge" there._
- [x] Stretch: **E56 Tiles That Fit.** _Built; the device pass and the human's Prediction and Explanation are open. The
      solver is `core/wfc.ts`, tested on counts: every one of 200 towns satisfies every rule with backtracking, the same
      seed gives the same town, and towns with holes fall from 168 of 200 to none (D48)._
- [x] Stretch: **E57 Caves.** _Built; the device pass and the human's Prediction and Explanation are open. A 64 by 48 by
      64 diorama from 3D value noise (new in `core`) minus a height gradient; about 2,000 blocks over air, and 0 with
      the noise made 2D, which a test holds. Meshed on the main thread with E53's mesher (D49)._
- [x] Stretch: **E58 Biomes.** _Built; the device pass and the human's Prediction and Explanation are open. Five biomes
      mixed by weights from two slow fields; the worst seam at a border is about 1 m blended and 7 to 13 m without,
      which a test holds (D50)._

**Done when.** You can walk a voxel world with no edge on a phone, and a stranger can explain from E54 and E55 why a
dungeon is a graph.

---

## Track W2. Worlds, second set (L)

**Status.** Planned, and nothing is started. The human asked for more Worlds exhibits on 2026-12-03; which ten and in
what order is an agent's proposal (D74). Strike, reorder or replace before a brief gets its Prediction. Phase 9, also
proposed, argues that the visitor's loop should come before any new exhibit; D74 says what that means for this track.

**Goal.** What a game needs next from the places the first set makes: light in the caves, room between the trees, water
that reaches the sea, a dungeon that can be finished, things larger than a chunk, and a save.

A track like the first: each step lists what it waits for, and steps are in build order. Every exhibit is on the `basic`
tier. Sizes are S to M each, the two voxel-world ones (E76, E77) M.

- [ ] **Spike SW2, light to the pixel.** For E75. Two ways for a level per cell to reach a fragment: a 3D texture of the
      hill's 196,608 levels, read at the fragment's own cell (r187 exports `texture3D` and `texture3DLoad` from TSL and
      its WebGL 2 fallback has 3D textures; neither has been run here), or the level baked into vertex colours, with
      every chunk a change touches meshed again. Record what one changed torch costs each way in headless Chromium, and
      whether the capture's software renderer draws the first. The phone's number is the human's.
- [ ] **E75 Torchlight.** After SW2, and waits for nothing else: E57's hill and E53's mesher are built. First because
      its hook is the strongest of the ten and it stands alone. Its brief is drafted when the build starts, as every
      brief in this track is: an exhibit's folder is how the build's sitemap knows an exhibit is built, so none is made
      before then.
- [ ] **E70 Elbow Room.** Waits for nothing but E50's hash.
- [ ] **E71 Downhill.** Waits for nothing but E51's terrain.
- [ ] **E73 Keys Before Locks.** Waits for nothing but `core`'s dungeon.
- [ ] **E74 A Thousand Dungeons.** After E73, whose solver is one of its measures.
- [ ] **E76 Bigger Than a Chunk.** After E15, which is built. E15's `generateColumn` moves to `core` here, when a second
      exhibit needs it.
- [ ] **Spike SW3, one thumb walks and digs (human, on the phone).** E52 digs on a diorama that orbits; E15 is walked.
      Find out whether a tap can dig while the same thumb steers, before E77 is designed round it.
- [ ] **E77 Only What Changed.** After E76 and SW3.
- [ ] **E72 Switchbacks.** After E71, whose rivers are part of a road's price.
- [ ] Stretch: **E78 Round the Corners.** After E57. Needs a line in EXHIBITS' art direction first: the wing's second
      look is flat-shaded blocks (D17), and this is faceted rock.
- [ ] Stretch: **E79 Small Planet.** Waits for nothing but `core`'s 3D noise.

**Done when.** On a phone you can light a cave, watch an explorer finish a dungeon nobody authored, and send someone a
link to a world with no edge that has your tower in it.

---

## Side quests

Small and independent. Good for a short session, any time after Phase 3.

- **E16 Second Visit.** Cache storage and a service worker; the second load is instant and works offline.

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
- Mipmapping and aliasing, beside E11.
- Overdraw and draw order, after E32.
- Depth precision and z-fighting, after E02. Whether three exposes reversed depth on both backends is unchecked.
- Transparency sorting, after E32.
- A simulation wing: fixed timestep after E24, then client prediction, then lag compensation and rollback. A new wing is
  a decision of the kind D17 records.
- Hierarchical pathfinding, after E21 and E54.
- Floating origin, beside E15. D29 chose not to rebase E15 itself.
- Temporal anti-aliasing: the highest phone risk of the list, and only one phone to measure it on (D68).
- A frame scrubbed draw by draw (see D64's direction A above).
- Three that stood on this line are planned in Track W2: Poisson-disk scattering as E70, a save as a delta as E77, and
  marching cubes, done as surface nets, as E78. The fourth, L-systems, is in the list below.

Considered for the Worlds wing's second set and left out, each with its reason in D74.

- Hydraulic erosion by raindrops, after E71. The first to bring back.
- Streets grown by rule, or traced through a field.
- A shape grammar for buildings.
- Trees by L-system or space colonisation, after E50: the kit has none (E01 made do with bushes).
- Ambient occlusion for blocks, beside E53.
- Chunks stored as a palette and runs, beside E15.
- Tectonic plates under E51's noise.

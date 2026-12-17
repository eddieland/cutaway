# E3.1 First Frame

Teaches: startup is the first streaming problem. What has to arrive before the first pixel, and in what order? Needs:
basic

## Beats

- Hook: a small town arrives over simulated 3G, and Replay runs it again. The scene assembles in stages: an empty stage
  and its streets, gray blocks where the buildings will be, the real shapes, their color, then light.
- Reveal: Dock. The view moves to the loading dock in front of the town, a waterfall chart standing in the world. Each
  file is a crate in its own lane: a dashed line while the request waits out the latency, then a crate that grows while
  its bytes arrive, sized by the file and stamped with its arrival time when it lands. The page itself is the inset.
- Break it: Staged off. The same bytes travel as one big bundle: one crate, and a blank screen until it lands. The HUD
  keeps both first-frame times side by side, whichever is playing.
- Play: the network (4G, 3G, slow 3G) and how many requests run at once.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

`technique.ts`, headless:

1. `stagedManifest`: five files in priority order, each with its size and what it unlocks. The order is the design.
   `bundledManifest` is the same bytes as one file that unlocks everything.
2. `StagedLoad`: the loader. The page first and alone, since nothing can ask for anything until the page's code is here;
   then the rest in order, at most `parallel` at a time. It talks to a `Transport`, so it runs on the simulated network
   in tests and would run on the real one unchanged.
3. `pictureFor`: the placeholder rule. What is drawn is a function of what has arrived, never of the order it came in.
   `boxMesh` is the placeholder itself: a model's bounding box in the kit's vertex layout.

`simulate.ts` runs a whole load on `stream`'s `SimulatedTransport` and writes down when each file was asked for, began
to arrive and arrived. The exhibit plays that record back on the simulation clock.

three loads nothing here and has no part in the lesson. Its culling is off, as everywhere.

Headless tests, on counts and simulated seconds: the two manifests carry the same bytes; one request at a time, the
picture improves exactly five times, in order; first frame is under half the bundle's wait on 3G and on 4G; staging one
at a time finishes later than the bundle, and three at once buys most of that back; a palette that overtakes its models
waits for them; nothing but the page is requested until the page is here; the same seed is the same load.

## Targets

- Headline: milliseconds to first frame. Expected before building: staged, about a third of the bundle's.
- "Inside budget at 4G" needs a budget, and ARCHITECTURE has none for time to first frame. This build proposes one: half
  a second at simulated 4G. It is met with 70 ms to spare.
- Budgets at risk: script before first frame (300 kB gzip), which this exhibit measures and does not change.

## Spikes

None.

## Build notes

**The numbers.** Sizes in the manifest: page and code 246 kB, layout 21 kB, models 620 kB, palette 20 kB, lighting code
2 kB; 909 kB in all.

| Network | Staged: first frame | One bundle: first frame | Staged, one at a time: complete | Staged, three at once: complete |
| ------- | ------------------- | ----------------------- | ------------------------------- | ------------------------------- |
| 4G      | 0.43 s              | 1.02 s                  | 1.68 s                          | 1.18 s                          |
| 3G      | 1.87 s              | 5.18 s                  | 7.33 s                          | 5.68 s                          |
| slow 3G | 7.15 s              | 20.42 s                 | 28.08 s                         | 22.12 s                         |

- **Staging costs total time.** One at a time, the last file lands two seconds after the bundle would have on 3G: five
  round trips of latency in place of one. Three requests at once nearly close the gap, and change the order: the palette
  lands before the models and has to wait. That trade is the "Requests at once" slider.
- **"First frame" means the first pixels:** the stage and its streets, which code alone can draw. Gray blocks follow 0.6
  s later on 3G, when the layout lands. With a bundle the first frame is the complete picture.
- **Where the sizes come from.** Layout, models and palette are the real files' sizes, read at mount: `world.json`, four
  chunk recipes and a 24-byte box per model; `kit.bin`; `kit.png` (the bake now writes both kit sizes into `kit.json`).
  They are sizes on disk, not as a host might compress them. The two code sizes are gzip sizes measured from
  `npm run build` on 2026-11-30 and typed in as constants: `index.html`, the stylesheet, `main` and the shared script
  with three in it, 246 kB together; and the decode worker, 2.2 kB. A page cannot weigh its own script, and the dev
  server's hundreds of modules would not be the answer anyway.
- **What is simulated and what is real.** The town is real: four chunks of E3.3's world, fetched and decoded at mount,
  once as boxes and once as models with occlusion baked in the decode worker. The arrival is a replay: no file is
  fetched during it. The layout file's box table does not exist on the site; `world.json` would have to carry it.
- **"Light" is code.** The catalog's last stage is light, and nothing the site downloads is a lightmap: occlusion is
  baked by the decode worker (D23). So the fifth file is that worker's script, and "the exhibit's own code split into
  stages" is this one split: code that draws, then code that lights.
- **The replay is a recording (D31).** The loader runs to the end on the simulated network the moment a setting changes,
  and the stage plays the record back. Pause, slow motion and single step work on it, and it is the same every time for
  a seed.
- **Under the Lens** the picture goes back to gray and unlit: what the layout and models alone give.
- **Portrait** looks along the dock from further back; the dock is partly behind the HUD until Dock is tapped.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number                                     | CPU ms | GPU ms | Notes                                                                                                                                                                                                                                                                      |
| ------------------------------------ | --------------------------------------------------- | ------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent's cloud machine, Node 26       | 3G: 1,867 ms staged, 5,183 ms as one bundle         | n/a    | n/a    | Simulated network, seed 1                                                                                                                                                                                                                                                  |
| Headless Chromium, WebGL 2, software | The same two numbers; 18 draw calls, 70 k triangles | n/a    | n/a    | 33 draw calls at the dock, where the town is drawn twice                                                                                                                                                                                                                   |
| iPhone 18 Pro Max                    | 1,867 ms to first frame                             | 1.0    | 0.8    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 19.0 ms; 0 long of 601. Pixel ratio 2.00. stagedFirstMs 1,867, bundleFirstMs 5,183, stagedDoneMs 7,333, bundleDoneMs 5,183, clockMs 3,000, stage 2, arrivedKb 267, drawCalls 9, triangles 1,743 |
| iPhone                               | 1,867 ms to first frame                             | 2.0    | 0.9    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 19.0 ms; 0 long of 601. Pixel ratio 2.00. stagedFirstMs 1,867, bundleFirstMs 5,183, stagedDoneMs 7,333, bundleDoneMs 5,183, clockMs 3,000, stage 2, arrivedKb 267, drawCalls 9, triangles 1,743 |

The real first frame on a real network is not measured here at all. That is a phone, a throttled connection and a
stopwatch, or the browser's own navigation timing.

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open.

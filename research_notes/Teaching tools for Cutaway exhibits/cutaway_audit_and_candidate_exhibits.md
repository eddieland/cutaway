# Cutaway audit and candidate exhibits

Researcher notes, 2026-12-02. Part A (the first four sections) is an audit of the repository as it stands on branch
`claude/wizardly-faraday-x3eade` (head `9c440e3`), with file paths and line numbers. Part B (the last three sections) is
external research.

How to read the citations:

- Part A cites repository files as `path:line`. Nothing was built or run; everything is from reading source and docs.
- Part B: this session's network policy blocked page fetches (typeset.io, gamedeveloper.com,
  softwareengineeringdaily.com and academia.edu all failed to resolve), so external claims rest on web-search result
  summaries, not on pages read in full. A link marked **[v]** appeared in this session's search results with the stated
  content. A link marked **[m]** is a canonical URL given from memory and was not opened or confirmed this session;
  treat it as a pointer to check, not as verified evidence.

## A1. What exhibits exist, and what does each teach, break, tune, count and say?

### Takeaway

The catalogue has 34 exhibits in seven wings; 30 are live (registered and mountable) and 4 are "Coming soon" cards with
no code (E07, E16, E23, E31). Every live exhibit has exactly five captions, a headline number, at least one switch
flagged `breakIt`, and every caption script is marked as an agent's first draft awaiting the human's rewrite.

### Cited Findings

Status and structure:

- The catalogue is 34 entries in seven wings: foundations, culling, streaming, scale, frame, worlds, capstone —
  `packages/kit/src/catalogue.ts:5`, `:21-33`, `:47-357`. A test keeps it in step with `docs/EXHIBITS.md` —
  `packages/kit/src/catalogue.ts:1-4`, `packages/kit/src/catalogue.test.ts`.
- "Live" means "has a lazy import in the registry": 30 ids — `apps/lab/src/registry.ts:8-39`; the gallery sets
  `live: meta.id in REGISTRY` — `apps/lab/src/main.ts:43`. Everything else is drawn as a "Coming soon" card —
  `packages/shell/src/gallery.ts:216`.
- Not in the registry, so planned only: **E07 Meshlets** (stretch, `full`), **E16 Second Visit** (side quest), **E23
  Neighbours** (stretch, `full`), **E31 Many Lights** (stretch, `full`) — `packages/kit/src/catalogue.ts:109-118`,
  `:175-184`, `:211-219`, `:237-246`; roadmap boxes unticked at `docs/ROADMAP.md:280`, `:303`, `:331`, `:408`.
- There are no stubs: no exhibit folder exists for the four planned ones (`ls exhibits/` shows 30 folders).
- All 30 live exhibits are "built; the device pass and the human's Prediction and Explanation are open" —
  `docs/ROADMAP.md:162-166`, `:192-198`, `:222-242`, `:258-279`, `:294-306`, `:324-349`, `:365-397`.
- One phone has measured every exhibit untouched (iPhone 18 Pro Max, 2026-12-02, all at 60 fps); no device checklist has
  been worked through by hand, and the second reference phone is not chosen — `README.md:50-55`, `:82-87`;
  `docs/ARCHITECTURE.md:408-446`.
- Every `lesson.ts` carries the comment "First drafts; the human rewrites these" (or the longer form) — for example
  `exhibits/02-frozen-frustum/src/lesson.ts:11-14`, `exhibits/00-hello-xray/src/lesson.ts:8`.
- Every live exhibit gets these controls and counters from kit, in addition to its own: Lens (off / circle / wipe /
  full), Lens size 60-260 px, Simulation speed (1×, ¼×, pause), Single step, Captions on/off, Copy link to this view,
  Send perf report; counters `draw calls` and `triangles`; the frame meter — `packages/kit/src/mount.ts:302-342`,
  `:354-356`.

Per exhibit. "Break-it" lists toggles created with `breakIt: true`; "Play" lists the other sliders, choices and toggles;
captions are quoted verbatim with the gate hint in brackets where the step has a gate. Control line numbers are in each
exhibit's `src/index.ts`; caption line numbers are in its `src/lesson.ts`.

| #   | Title (wing, tier)                      | Status           | Teaches (catalogue)                                                             |
| --- | --------------------------------------- | ---------------- | ------------------------------------------------------------------------------- |
| E00 | Hello, X-ray (foundations, basic)       | live             | How to read every other exhibit: Lens, observer, HUD, break-it switch           |
| E01 | The Draw Call Tax (culling, basic)      | live             | Every draw call costs CPU time; instancing draws many copies in one call        |
| E02 | The Frozen Frustum (culling, basic)     | live, signature  | Frustum culling: six plane tests against a bounding volume                      |
| E03 | Divide the World (culling, basic)       | live             | A spatial hierarchy rejects whole regions with one test                         |
| E04 | The Sieve (culling, full)               | live             | GPU-driven rendering: compute cull, compaction, indirect draw                   |
| E05 | Hide and Seek (culling, full)           | live             | Occlusion culling against a depth pyramid; one frame out of date                |
| E06 | Far Enough (culling, basic)             | live             | LOD by error in screen pixels; hysteresis and cross-fade                        |
| E07 | Meshlets (culling, full)                | planned, stretch | Cluster a huge mesh; cull clusters by frustum and facing                        |
| E10 | First Frame (streaming, basic)          | live             | Startup as a streaming problem: what must arrive before the first pixel         |
| E11 | Sharpen on Approach (streaming, basic)  | live             | Texture streaming by mip level under a memory budget                            |
| E12 | The Conveyor (streaming, basic)         | live, signature  | World streaming: load ahead, keep, drop; scheduling rules                       |
| E13 | Hitch Hunter (streaming, basic)         | live             | Where single slow frames come from, and the budget discipline that removes them |
| E14 | Horizon (streaming, basic)              | live             | Hierarchical LOD: merged stand-ins that split as you approach                   |
| E15 | Infinite (streaming, basic)             | live             | Streaming is scheduling whatever the source: chunks generated in workers        |
| E16 | Second Visit (streaming, basic)         | planned, side    | Caching with cache storage and a service worker                                 |
| E20 | Swarm (scale, full)                     | live             | Compute shader basics: data in GPU buffers, updated in parallel                 |
| E21 | Flow (scale, basic)                     | live             | Flow-field pathfinding: solve once for the map, not once per agent              |
| E22 | Crowd (scale, basic)                    | live             | Bake skeleton poses into a texture; each instance reads its own frame           |
| E23 | Neighbours (scale, full)                | planned, stretch | A spatial hash built on the GPU so agents avoid those near them                 |
| E24 | Let It Settle (scale, basic)            | live             | Sleeping: simulate only what can still move                                     |
| E30 | Where the Milliseconds Go (frame, full) | live             | A frame is a sequence of passes, each with a cost the GPU can time              |
| E31 | Many Lights (frame, full)               | planned, stretch | Clustered lighting: lights sorted into a 3D grid                                |
| E32 | Fewer Pixels (frame, basic)             | live             | Dynamic resolution: draw fewer pixels when the frame is slow                    |
| E40 | The Tour (capstone, full)               | live             | One world with streaming, GPU culling, LOD and crowds, and a guided flight      |
| E41 | Siege (capstone, basic)                 | live, optional   | A playable tower defence: the path is the weapon                                |
| E50 | Seed (worlds, basic)                    | live             | A world as a function of seed and position; nothing stored                      |
| E51 | Octaves (worlds, basic)                 | live             | Noise is smoothed randomness; terrain is layers of it                           |
| E52 | Blocks (worlds, basic)                  | live             | A voxel world is drawn as its surface; hidden faces are never built             |
| E53 | Bigger Quads (worlds, basic)            | live             | Greedy meshing merges like faces into large rectangles                          |
| E54 | Rooms (worlds, basic)                   | live             | A level is a graph first: BSP split, rooms, connection                          |
| E55 | Doorways (worlds, basic)                | live             | Portal culling: follow the chain of doors                                       |
| E56 | Tiles That Fit (worlds, basic)          | live (stretch)   | Wave function collapse: constraints, most-constrained cell first, propagation   |
| E57 | Caves (worlds, basic)                   | live (stretch)   | 3D noise as density: overhangs and caves                                        |
| E58 | Biomes (worlds, basic)                  | live (stretch)   | Two slow fields choose a region's rules; blending borders is the hard part      |

Source for the table: `packages/kit/src/catalogue.ts:47-357`, `docs/EXHIBITS.md:99-521`,
`apps/lab/src/registry.ts:8-39`.

**E00 Hello, X-ray** — `exhibits/00-hello-xray/src/`

- Break-it: `Batching` (`index.ts:56-61`). Play: `Observer` toggle (`index.ts:50-54`). Lens opens as a circle
  (`index.ts:235`).
- Headline `draw calls`; counters `objects`, `under the Lens` (`index.ts:97-99`).
- Captions (`lesson.ts:11-21`): "Drag across the island. The Lens shows what the renderer sees." / "Every exhibit has
  one number worth watching. Here: draw calls." / "Now watch your own camera from outside." [Tap Observer] / "Every
  exhibit has a switch that breaks it. Try this one." [Tap Batching] / "One object, one draw call. The next exhibit
  shows the cost."

**E01 The Draw Call Tax** — `exhibits/01-draw-call-tax/src/`

- Break-it: `Instancing` (`index.ts:23`). Play: slider `Objects per draw call` (`index.ts:24-30`); one primary button
  (`index.ts:36-41`). The plot is drawn in the world with debug lines (`docs/DECISIONS.md:859-866`).
- Headline `draw calls`; counters `objects drawn`, `objects per draw call`, `in the renderer` (ms), `per draw call, µs`,
  `points on the plot` (`index.ts:70-75`).
- Captions (`lesson.ts:13-23`): "Twenty thousand objects. Three draw calls." / "Put fewer objects in each call. The
  picture stays the same." [Controls, then drag Objects per draw call] / "The plot above the park is a straight line." /
  "Its slope is the price of a call. Now pay it." [Tap Instancing] / "Same triangles, same pixels. The CPU is paying per
  call."

**E02 The Frozen Frustum** — `exhibits/02-frozen-frustum/src/`

- Break-it: `Culling` (`index.ts:35-40`). Play: `Freeze` toggle (`index.ts:34`), sliders `Field of view` 20-100 and
  `Far plane` 10-150 (`index.ts:43-58`), choice `Test each object as a` sphere / box (`index.ts:61-67`). Virtual stick
  (`index.ts:101`). Plays itself as the gallery hero on non-`full` devices (`apps/lab/src/registry.ts:45-51`).
- Headline `drawn`; counters `tests / frame`, `false positives`, `cull` (ms) (`index.ts:115-118`).
- Captions (`lesson.ts:17-33`): "This town has 50,000 objects. Only a few thousand are drawn." / "Step outside your own
  camera." [Tap Freeze] / "Only the wedge you were looking at is solid. Turn it." [Turn the frozen camera: stick, two
  fingers, or A and D; opens after 0.6 rad of turn] / "Six plane tests per object. Each red box failed one." / "Now
  switch culling off and watch the frame time." [Tap Culling]

**E03 Divide the World** — `exhibits/03-divide-the-world/src/`

- Break-it: `Hierarchy` (`index.ts:33`). Play: `Observer` (`index.ts:32`), choice `With a` tree of boxes / uniform grid
  (`index.ts:35-41`), sliders `Leaf size` 3-9 and `Far plane` 20-200 m (`index.ts:44-54`).
- Headline `tests this frame`; counters `objects drawn`, `of them, never tested`, `groups taken whole`,
  `groups skipped whole`, `groups looked inside`, `cull` (ms), `built in a worker, ms`, `boxes under the Lens`
  (`index.ts:112-120`).
- Captions (`lesson.ts:13-26`): "Half a million objects. A few thousand tests find what you see." / "The Lens shows the
  boxes that were tested." [Turn the Lens on] / "From above: green taken whole, red skipped whole, yellow cut open."
  [Tap Observer] / "Now test every object, one by one, as E02 did." [Tap Hierarchy] / "Same picture. The cost now
  follows what exists."

**E04 The Sieve** — `exhibits/04-the-sieve/src/`

- Break-it: `Cull on GPU` (`index.ts:45`). Play: `Freeze` (`index.ts:46`), sliders `Objects` (to a million) and
  `Far plane` 20-120 m (`index.ts:48-56`), buttons `Sweep the count on both paths` and `Clear the plot`
  (`index.ts:63-66`).
- Headline `drawn`; counters `tested / frame`, `cull, main thread` (ms), `list uploaded` (kB),
  `triangles in N indirect draws`, `points on the plot`, and with `check` on, `GPU and CPU disagree by`
  (`index.ts:133-139`).
- Captions (`lesson.ts:17-30`): "A million objects. The CPU never looks at any of them." / "The strip is the buffer: one
  pixel per object, lit if it survived." / "Freeze the camera and step back to see the wedge." [Tap Freeze] / "Now cull
  them in script, as E02 does, and read the plot." [Tap Cull on GPU] / "Drag the count: one line climbs, the other stays
  flat." [Drag Objects, or tap Sweep]

**E05 Hide and Seek** — `exhibits/05-hide-and-seek/src/`

- Break-it (two): `Occlusion`, `Two-phase` (`index.ts:28-29`). Play: sliders `Head turn` 60-900 °/s and `Far plane`
  100-900 m (`index.ts:31-32`), toggle `Depth pyramid panel` (`index.ts:34`).
- Headline `drawn, of those in view`; counters `in view`, `hidden behind something`, `drawn a frame late`,
  `drawn by the second phase`, `triangles, indirect`, `objects` (`index.ts:73-79`).
- Captions (`lesson.ts:16-29`): "Most of the city is in view. Almost none of it is visible." / "The Lens sees through
  walls: orange is hidden, and never drawn." [Turn the Lens on] / "The panel is the depth image, shrunk: one read tests
  a whole box." / "Now test against last frame, and watch it whip round." [Tap Two-phase] / "Turn occlusion off:
  everything in view is drawn again." [Tap Occlusion]
- three's occlusion queries, the catalogue's contrast case, are not built (`docs/ROADMAP.md:240-242`).

**E06 Far Enough** — `exhibits/06-far-enough/src/`

- Break-it (three): `LOD` (`index.ts:39`), `Hysteresis`, `Cross-fade` (`index.ts:68-69`). Play: sliders `Allowed error`
  and `Distance` (`index.ts:49-64`); one primary button (`index.ts:40-46`).
- Headline `triangles drawn`; counters `distance, m`, `switches a second`, `fading now`, `too small to draw`,
  `choosing levels` (ms); list `objects at each level` (`index.ts:111-118`).
- Captions (`lesson.ts:18-34`): "Fly out. Watch the triangle count, then the picture." [Fly back past 300 m: stick down,
  pinch, or wait] / "The count fell a hundredfold. Wipe the Lens across to see why." [Tap Lens until it says wipe] /
  "White is the full model. Redder is simpler, never a pixel wrong." / "Three things hide the switch. Open Controls and
  remove one." [LOD, or Controls and a Break it switch] / "Now allow more error, until you can see it." [Controls,
  Allowed error, 4 px or more]

**E10 First Frame** — `exhibits/10-first-frame/src/`

- Break-it: `Staged` (`index.ts:42`). Play: `Dock` toggle (`index.ts:41`), choice `Replay at` 4G / 3G / slow 3G
  (`index.ts:52-59`), slider `Requests at once` 1-4 (`index.ts:62`); one primary button (`index.ts:44-49`).
- Headline `ms to first frame`; counters `staged: first frame, ms`, `one bundle: first frame, ms`,
  `staged: complete, ms`, `one bundle: complete, ms`, `replay clock, ms`, `improvements on screen`, `kB arrived`; list
  `arrivals` (`index.ts:138-146`).
- Captions (`lesson.ts:12-22`): "A town arriving over 3G. Blocks, shapes, colour, then light." / "Every file is a crate.
  Go and look at the dock." [Tap Dock] / "The first crate is code. Nothing is drawn before it lands." / "Now ship the
  same bytes as one big bundle." [Tap Staged] / "One crate, one wait, and a blank screen until it lands."
- The load is a recorded replay on the simulated network, not a real first frame (`docs/ROADMAP.md:192-194`).

**E11 Sharpen on Approach** — `exhibits/11-sharpen-on-approach/src/`

- Break-it: `Streaming` (`index.ts:66`). Play: slider `Memory budget` (`index.ts:68-74`), choice `Network` instant / 4G
  / 3G (`index.ts:78-85`).
- Headline `texture memory, MB`; counters `range requests`, `downloaded, MB`, `softer than wanted`, `levels dropped`,
  `ranges ignored`, `out of memory`; list `each photograph` (`index.ts:164-171`).
- Captions (`lesson.ts:18-34`): "Every photograph starts blurry: only its smallest levels have arrived." [Walk up to a
  photograph, or wait] / "Sharper levels load only for what fills the screen. Open the Lens." [Tap Lens] / "White is
  full size, red the smallest. Hatching means wanted sharper." / "Drag the memory budget down. Far photographs soften to
  make room." [Controls, Memory budget, 16 MB or less] / "Now switch streaming off, and watch the bar." [Streaming, in
  the action bar]

**E12 The Conveyor** — `exhibits/12-the-conveyor/src/`

- Break-it (three): `Hysteresis`, `Heading priority`, `Concurrency cap` (`index.ts:110-117`). Play: `Observer`, `Fog`
  (`index.ts:48-49`); sliders `Travel speed` 0-40, `Bandwidth`, `Latency` 0-2000, `Requests that fail` 0-50,
  `Memory budget` 8-128 (`index.ts:51-106`); choice `Preset` 4G / 3G / slow 3G / custom (`index.ts:61-69`).
- Headline `chunks in memory`; counters `holes ahead`, `requests in flight`, `queued`, `reloaded (thrash)`,
  `memory, MB`, `mean wait, ms`; list `next up` (`index.ts:162-169`).
- Captions (`lesson.ts:17-30`): "Fly anywhere. The world arrives ahead of you and leaves behind you." / "Now watch it
  happen from above." [Tap Observer] / "Blue fetches, cyan decodes, yellow uploads. The inner ring must be full." / "Fog
  was hiding the edge. Switch it off." [Tap Fog] / "Each rule earns its place. Open Controls and break one." [Controls,
  then a Break it switch]
- The third break-it switch behaves as catalogued only on a bandwidth-bound link (`docs/EXHIBITS.md:247-248`).

**E13 Hitch Hunter** — `exhibits/13-hitch-hunter/src/`

- Break-it (three, all primary): `Worker decode`, `Sliced upload`, `Warm-up` (`index.ts:49-68`). Play: sliders
  `Travel speed`, `Upload budget per frame` 0.5-8, `Network latency` 0-1000 (`index.ts:71-96`); button `Clear flags`
  (`index.ts:176`). Extra instruments: a seismograph and a bar card (`index.ts:143-171`).
- Headline `hitches`; counters `worst` (ms), `allowed` (ms), `worker decode` (ms), `upload` (ms), `chunks in memory`
  (`index.ts:182-187`).
- Captions (`lesson.ts:18-34`): "The strip is frame time. The coloured part is streaming work." / "Move decoding from
  the worker onto the main thread." [Tap Worker decode] / "Every flag is a frame that went over. Open one." [Tap a flag,
  or the arrows on the card] / "Two more causes: whole-chunk uploads, and a cold pipeline." [Tap Sliced upload or
  Warm-up] / "A worker, a budget, a warm-up. Switch them back on."

**E14 Horizon** — `exhibits/14-horizon/src/`

- Break-it: `Stand-ins` (`index.ts:27`). Play: `Observer` (`index.ts:26`); sliders `View distance` 250-4000, `Height`
  3-200 m, `Travel speed` 0-60 m/s, `Allowed error`, `Latency` 0-2000 ms, `Memory budget` 32-192 (`index.ts:29-57`).
- Headline `triangles to the horizon`; counters `tiles drawn`, `worst error` (px), `waiting for children`,
  `missing from view`, `memory, MB`; list `tiles at each level` (`index.ts:91-97`).
- Captions (`lesson.ts:17-30`): "Three kilometres of city, every way you look. Count the triangles." / "Now look down on
  how it is drawn." [Tap Observer] / "Each square is one mesh. Far squares replace thousands of buildings." / "Fly.
  Squares split ahead of you and merge behind." [Fly 400 m: the stick, or W] / "Switch the stand-ins off, then try to
  see far." [Tap Stand-ins]

**E15 Infinite** — `exhibits/15-infinite/src/`

- Break-it: `Workers` (`index.ts:55-60`). Play: `Observer`, `Fog` (`index.ts:54`, `:62`); sliders `Travel speed` 0-40
  m/s, `Memory budget` 2-24 MB (`index.ts:64-66`); button `Clear flags` (`index.ts:135`); a seismograph
  (`index.ts:128-132`).
- Headline `chunks generated`; counters `bytes downloaded`, `chunks in memory`, `holes ahead`, `being generated`,
  `queued`, `memory, MB`, `metres travelled`, `last chunk took` (ms), `hitches flagged`; list `next up`
  (`index.ts:114-124`).
- Captions (`lesson.ts:15-25`): "Walk anywhere. There is no edge, and nothing is downloaded." / "Now watch from above.
  You have seen this before." [Tap Observer] / "E12’s conveyor. Where it fetched, this one generates, in workers." /
  "Take the workers away. Generate inside the frame." [Tap Workers] / "Every red flag is a frame that made a chunk."

**E20 Swarm** — `exhibits/20-swarm/src/`

- Break-it: `Update on GPU` (`index.ts:26`). Play: sliders `Particles` 50,000 to capacity, `Pull` 8-48 m/s²
  (`index.ts:28-36`).
- Headline `particles`; counters `updated on the GPU / frame`, `updated in script / frame`, `script per frame` (ms),
  `uploaded per frame` (kB) (`index.ts:131-135`).
- Captions (`lesson.ts:17-30`): "Half a million particles. The CPU moves none of them." / "Lead them with a finger or
  the mouse." [Drag across the scene] / "Colour is speed. Every particle is updated every frame." [Turn the Lens on] /
  "The corner panel is the buffer itself: one pixel per particle." / "Now step them in script, and upload the buffer
  each frame." [Tap Update on GPU]

**E21 Flow** — `exhibits/21-flow/src/`

- Break-it: `Flow field` (`index.ts:44`). Play: choice `Agents stepped by` script / GPU on a compute-capable device
  (`index.ts:48-55`); sliders `Agents`, `Agents that may search, with the field off` 50-1000, `Re-solve budget` 20-6000,
  `Wall size` 1-7 m (`index.ts:60-86`); button `Clear walls` (`index.ts:159`); tap to drop a wall.
- Headline `agents finding their way`; counters `path cells / tick`, `cells in the last re-solve`,
  `simulation, main thread` (ms), `stepped on the GPU / tick` (if capable), `walked into a wall`, `cells sealed off`,
  `wall cells` (`index.ts:196-203`).
- Captions (`lesson.ts:17-30`): "Thousands of agents, one gate. Nobody is searching for a path." / "Drop a wall in their
  way." [Tap the ground] / "One map answers for everyone: a distance and an arrow per cell." [Turn the Lens on] / "A new
  wall re-solves the map once: a ripple from the gate." / "Now make every agent search for itself." [Tap Flow field]

**E22 Crowd** — `exhibits/22-crowd/src/`

- Break-it: `Baked poses` (`index.ts:24`). Play: sliders `Characters` 250 to capacity,
  `Characters, with baked poses off` 50-1000 (`index.ts:26-40`); tap a character to pick it.
- Headline `characters animated`; counters `bone matrices uploaded / frame`, `posing in script` (ms),
  `frames in the table`, `table size, kB`, `triangles a character` (`index.ts:79-84`).
- Captions (`lesson.ts:17-30`): "Thousands of skeletons, each on its own clip and its own beat." / "Pick one out." [Tap
  a skeleton] / "Its pose is one column of that wall, which is a texture." / "Each vertex reads its own bone from the
  column." [Turn the Lens on] / "Now animate them the ordinary way: a skeleton each." [Tap Baked poses]

**E24 Let It Settle** — `exhibits/24-let-it-settle/src/`

- Break-it: `Sleeping sand` (`index.ts:24`). Play: choice `Track` (star, rose, spiral) (`index.ts:25-30`); sliders
  `Angle of repose` 15-50, `Ball speed` 3-30 cm/s (`index.ts:33-42`).
- Headline `cells checked this tick`; counters `cells sliding`, `grains pushed by the ball`, `simulation` (ms),
  `grains on the table` (`index.ts:107-111`).
- Captions (`lesson.ts:17-30`): "A steel ball ploughs the sand. Most of the table never moves." / "Green cells are
  awake: the only ones checked this tick." [Turn the Lens on] / "A cell wakes when its height, or a neighbour’s,
  changes." / "Lower the angle of repose and watch the table slump." [Drag Angle of repose left] / "Now check every
  cell, every tick. Same sand, far more work." [Tap Sleeping sand]

**E30 Where the Milliseconds Go** — `exhibits/30-where-the-milliseconds-go/src/`

- Break-it: `Per-pass timing` (`index.ts:37`). Play: toggles `Explode`, `Shadows`, `Post` (`index.ts:34-36`); choice
  `Shadow map` 512 / 1024 / 2048 / 4096 px (`index.ts:38-42`).
- Headline `GPU microseconds` (or `CPU microseconds, submit` without timestamp queries); counters `passes planned`,
  `timed apart`, `shadow`, `scene`, `bloom`, `composite` (ms each), `draws in passes` (`index.ts:74-83`).
- Captions (`lesson.ts:17-33`): "One picture, several passes. Pull the frame apart." [Tap Explode] / "Each layer is a
  pass. Its gap is its GPU time." / "Shadows off: their layer goes, and the stack gets shorter." [Tap Shadows] / "Post
  off: bloom and composite go; the scene draws straight out." [Tap Post] / "Time only the whole frame, and nothing says
  what to cut." [Per-pass timing off]
- The exhibit draws its own shadow map, bloom and tone-mapping composite because three's hide inside one render
  (`docs/DECISIONS.md:1959-1970`).

**E32 Fewer Pixels** — `exhibits/32-fewer-pixels/src/`

- Break-it: `Governor` (`index.ts:32`). Play: slider `Fog` (layers) (`index.ts:43`); choice `Lowest pixel ratio`
  (`index.ts:45-49`); one primary button (`index.ts:35-40`).
- Headline `pixels drawn`; counters `pixel ratio` (×), `layers of fog`, `resolution changes`, `frames over budget, %`
  (`index.ts:81-85`).
- Captions (`lesson.ts:16-29`): "Fog rolls in. The green staircase is the resolution, giving way." / "Fewer pixels, the
  same picture? Bring out the Lens." [Tap Lens] / "Inside the Lens is every pixel. Outside is what you were shown." /
  "Now lock it at native and thicken the fog." [Governor off, then Fog past 40] / "A warm phone runs slower. This is how
  it keeps up."

**E40 The Tour** — `exhibits/40-the-tour/src/`

- Break-it (seven, one per system): `Streaming (E12)`, `Stand-ins (E14)`, `Frustum, on the GPU (E04)`,
  `Occlusion (E05)`, `Level of detail (E06)`, `Flow field (E21)`, `Pose table (E22)` (`index.ts:50-56`). Play: toggles
  `Tour`, `Observer`, `Explode` (`index.ts:46-48`); sliders `Walkers` 1000 to capacity, `Allowed error` 1-8 px
  (`index.ts:58-66`); a chapter card with previous / next (`index.ts:131`).
- Headline `walkers drawn`; counters `outside the view`, `behind the city`, `too small to see`, `drawn as boxes`,
  `city triangles`, `chunks live`, `walkers blocked`, `draws in the frame` (`index.ts:122-130`).
- Captions (`lesson.ts:17-30`): "Every system from the gallery, running at once in one city." / "Pause anywhere. The
  flight stops; the instruments stay." [Tap Tour to pause] / "Under the Lens: hidden walkers in orange, tiles by level."
  [Tap Lens] / "Break any one system. The others carry on without it." [Switch one system off] / "Each chapter links to
  the exhibit that taught its system."
- Chapter commentary (a separate channel from the captions; `tour.ts:26-115`): Streaming "The city streams in ahead of
  you, nearest first. There is no loading screen." (E12) / The tile tree "Toward the horizon, one tile stands in for
  many, and splits as you near." (E14) / One field for everyone "Eight thousand walkers share one flow field, solved
  once and read by all." (E21) / Poses from a table "Every walker is posed from a table baked into a texture, in one
  draw." (E22) / Culled on the GPU "The GPU tests every walker against the view and draws only the survivors." (E04) /
  Hidden by the city "The city's own depth hides the walkers behind it. Orange were skipped." (E05) / Detail by distance
  "Far walkers become boxes, then nothing at all. From here, nobody can tell." (E06) / Where the milliseconds went "And
  this is where this frame's milliseconds went, pass by pass." (E30).

**E41 Siege** — `exhibits/41-siege/src/`

- Break-it: `Towers block` (`index.ts:39`). Play: toggle `Play itself` (`index.ts:41`); buttons
  `Send the next wave now`, `New game` (`index.ts:72-73`); tap to build towers.
- Headline `steps from entrance to gate`; counters `of them under fire`, `lives`, `bones to spend`, `wave, of 5`,
  `on the board`, `kills`, `towers built` (`index.ts:105-112`).
- Captions (`lesson.ts:16-29`): "They walk straight for the gate. Twenty-three steps." / "A tower is also a wall. Build
  some in their way." [Tap the ground; opens at three towers] / "The path bent. A longer walk is longer under fire." /
  "See the path they will take." [Turn the Lens on] / "Now let them walk through your towers." [Tap Towers block]

**E50 Seed** — `exhibits/50-seed/src/`

- Break-it: `Position hash` (`index.ts:35-40`). Play: sliders `Seed` 0-99, `Density` 0.05-1 (`index.ts:43-44`).
- Headline `objects`; counters `bytes stored`, `cells live`, `cells made again`, `match first visit` (%)
  (`index.ts:93-97`).
- Captions (`lesson.ts:12-25`): "Thousands of objects, and none of them is stored anywhere." / "Each cell is one number,
  computed from its position." [Turn the Lens on and zoom in] / "Move the seed by one. Every number changes." [Open
  Controls and drag Seed] / "Now take the numbers from one shared stream instead." [Tap Position hash] / "Leave and come
  back. Red crosses mark cells that changed."

**E51 Octaves** — `exhibits/51-octaves/src/`

- Break-it (two): `Layering` (`index.ts:16-21`), `Smoothing` (`index.ts:28`). Play: toggle `Explode` (`index.ts:15`);
  sliders `Seed`, `Octaves`, `Roughness` 0.3-0.7, `Sea level` -8 to 8 m (`index.ts:24-27`).
- Headline `noise samples`; counters `octaves summed`, `mean slope` (%), `above the sea` (%), `town pieces placed`
  (`index.ts:59-63`).
- Captions (`lesson.ts:12-25`): "Hills, a coast and a town, all from one seed." / "The ground is a stack of layers. Lift
  them apart." [Tap Explode] / "Each layer is half as wide and half as strong." / "Keep only the first layer: smooth,
  and lifeless." [Tap Layering] / "Now skip the smoothing. Noise without it is static." [Open Controls and tap
  Smoothing]

**E52 Blocks** — `exhibits/52-blocks/src/`

- Break-it: `Hidden faces` (`index.ts:41`). Play: choice `Tap to` dig / place (`index.ts:42-49`).
- Headline `faces drawn`; counters `solid blocks`, `chunks meshed`, `last chunk, in a worker` (ms),
  `faces in the edited chunk`, `blocks dug or placed` (`index.ts:150-155`).
- Captions (`lesson.ts:12-25`): "Two million blocks. Only their outer skin is drawn." / "Cut it open: inside, there is
  nothing to draw." [Turn the Lens on] / "Blue boxes are blocks that exist and have no face." / "Dig a block. Only its
  own chunk is rebuilt." [Tap the ground] / "Now build every face of every block in the middle." [Tap Hidden faces]
- Digging and placing were not driven in a browser by the capture harness, which cannot tap (`docs/ROADMAP.md:380-382`).

**E53 Bigger Quads** — `exhibits/53-bigger-quads/src/`

- Break-it: `Greedy meshing` (`index.ts:39`). Play: toggle `Merge across colours` (`index.ts:40`); slider
  `Terrain roughness` 0.3-0.75 (`index.ts:41-47`).
- Headline `triangles`; counters `vertices`, `vertices, one quad per face`, `quads`, `faces they cover`, `T-junctions`,
  `chunks meshed`, `last chunk, in a worker` (ms) (`index.ts:141-148`).
- Captions (`lesson.ts:12-25`): "The same hills as E52, in a third of the triangles." / "Every outline under the Lens is
  one quad." [Turn the Lens on] / "Flat ground merges into big rectangles. Slopes cannot." / "Now one quad per face
  again. Watch the picture, then the counters." [Tap Greedy meshing] / "Merge across colours: fewer quads, and the wrong
  picture." [Controls, then Merge across colours]

**E54 Rooms** — `exhibits/54-rooms/src/`

- Break-it: `Connect` (`index.ts:23`). Play: sliders `Seed`, `Split depth` 1-5, `Room size` 0-1, `Loop chance` 0-1
  (`index.ts:25-35`); one primary button (`index.ts:26-31`).
- Headline `rooms reachable`; counters `corridors`, `of them loops`, `dead ends` (`index.ts:62-65`).
- Captions (`lesson.ts:12-25`): "Cut the floor in two, again and again. Each piece: a room." / "Under the walls is a
  graph: rooms joined by corridors." [Turn the Lens on] / "Every cut joins its two halves once. Nothing is left out." /
  "Skip that step and rooms are sealed off for good." [Tap Connect] / "Dashed lines are loops. More loops, fewer dead
  ends." [Open Controls and raise Loop chance; opens at 0.6]

**E55 Doorways** — `exhibits/55-doorways/src/`

- Break-it: `Portals` (`index.ts:42`). Play: `Freeze` (`index.ts:41`); tap a doorway to close it; virtual stick
  (`index.ts:98`).
- Headline `rooms drawn`; counters `rooms in the frustum`, `doorways tested`, `longest chain of doors`, `doors closed`,
  `dungeon triangles` (`index.ts:147-152`).
- Captions (`lesson.ts:12-25`): "Sixty rooms. Only the few you can see into are drawn." / "Step outside and look at what
  your camera sees." [Tap Freeze] / "Each doorway narrows the view. Follow the shrinking pyramids." / "Close a door and
  the chain stops there." [Tap a doorway] / "Without doors to follow, rooms are drawn through solid walls." [Tap
  Portals]

**E56 Tiles That Fit** — `exhibits/56-tiles-that-fit/src/`

- Break-it: `Backtracking` (`index.ts:22`). Play: choice `Next cell` fewest options / at random (`index.ts:33-39`);
  slider `Decisions a second` (`index.ts:42-48`); one primary button (`index.ts:24-30`).
- Headline `cells decided`; counters `contradictions met`, `decisions undone`, `holes left`, `fresh starts`,
  `decisions`, `options left, all cells`, `kit pieces` (`index.ts:129-136`).
- Captions (`lesson.ts:18-34`): "Each tile must fit its neighbours. Open the Lens to see options." [Tap Lens] / "Red
  cells could be anything; blue are nearly decided. Fewest goes first." / "Sometimes a cell runs out of options. Watch
  for a red cross." [Wait, or tap New town] / "The solver undid its last choices. Switch backtracking off."
  [Backtracking, in the action bar] / "Now holes stay. Try choosing cells at random instead." [Controls, Next cell, at
  random]

**E57 Caves** — `exhibits/57-caves/src/`

- Break-it: `3D noise` (`index.ts:27`). Play: sliders `Threshold`, `Noise scale`, `Lens cuts at` (`index.ts:29-47`);
  button `New hill` (`index.ts:48`).
- Headline `blocks over air`; counters `sealed cave air, blocks`, `solid blocks`, `quads`, `last rebuild` (ms)
  (`index.ts:121-125`).
- Captions (`lesson.ts:16-29`): "Ledges, arches, caves: rock with air beneath it. Count them above." / "Open the Lens to
  cut the hill open at the slice." [Tap Lens] / "Every point has a density. The yellow line is the threshold." / "Move
  the threshold: the line moves, and the rock follows it." [Controls, Threshold] / "Switch 3D noise off. One height per
  column: no overhangs." [3D noise, in the action bar]

**E58 Biomes** — `exhibits/58-biomes/src/`

- Break-it: `Blending` (`index.ts:13`). Play: slider `Blend width` (`index.ts:16-22`); button `New land`
  (`index.ts:14`).
- Headline `worst seam at a border, m`; counters `border crossings`, `biomes here`, `bushes`, `last rebuild` (ms)
  (`index.ts:79-83`).
- Captions (`lesson.ts:16-29`): "Desert, grass, forest, swamp, snow: each its own recipe for ground." / "Open the Lens:
  two slow fields, warmth and wetness, choose which." [Tap Lens] / "Hatched bands are borders, where two recipes are
  mixed." / "Switch blending off. Borders become cliffs nobody asked for." [Blending, in the action bar] / "Now widen
  the blend, and watch the worst seam fall." [Controls, Blend width]

Planned exhibits as the catalogue describes them (no code):

- **E07 Meshlets**: hook is one enormous model with every cluster a different colour; clusters made at bake time with
  the meshopt clusterizer in three's addons; no break-it or play is written in the brief — `docs/EXHIBITS.md:194-200`.
- **E16 Second Visit**: cache hits "arrive as a green flash"; one sentence only — `docs/EXHIBITS.md:288-291`.
- **E23 Neighbours**: one sentence only — `docs/EXHIBITS.md:329-331`.
- **E31 Many Lights**: the Lens shows the grid as a heat map of lights per cell; the one exhibit where instrumenting
  three's own implementation is declared acceptable — `docs/EXHIBITS.md:364-369`.

### Inferences

- Counting gates in the 30 scripts: 150 captions, of which roughly 95 carry a gate (every script has between two and
  five gated steps). The last step of 19 scripts is gated on switching the break-it off, so the break-it is usually the
  finale of the lesson rather than an early beat.
- The gate conditions are all "a control is in state X" or "a counter passed a threshold" (for example
  `probe.turnedRad() > 0.6`, `probe.towers() >= 3`, `probe.allowedPx() >= 4`). None tests an outcome the learner had to
  reason their way to.

### Gaps

- Capture ranges per shot (`tools/capture/src/shots.ts`) were not transcribed; they would give the numeric range each
  headline is expected to take.
- `xray.ts` files were not read exhibit by exhibit, so the per-exhibit Lens and observer drawings are described here
  only as the catalogue and briefs describe them, not as coded.

## A2. How does the teaching machinery work today?

### Takeaway

The teaching layer is a five-beat template (hook, reveal, break it, play, explain) served by shared tools: a linear
caption engine with optional "do this to continue" gates, a Lens, a freeze-and-observe camera split, a HUD with one
headline number, URL-serialized state, and a self-running device pass. A step can show a caption, wait for a state
predicate, and run an `enter` callback; it cannot ask a question, branch, record an answer or remember anything between
visits.

### Cited Findings

The five beats and the rules:

- An exhibit is Hook (ten seconds, no text), Reveal, Break it, Play (one or two sliders), Explain (at most five captions
  of twelve words or fewer) — `docs/EXHIBITS.md:10-18`. One idea per exhibit; show failure modes; an absurd number
  always on screen; phones first-class; same world, new lens — `docs/EXHIBITS.md:22-31`.
- "The lesson is in the world... Text beside the canvas is not the lesson" — `AGENTS.md` hard rule 11. D34 applied it to
  reject a plot widget in the shell in favour of a plot drawn in the scene — `docs/DECISIONS.md:859-879`.

Lesson engine:

- A `LessonStep` has `caption`, an optional `gate: { hint, done() }`, and an optional `enter()` described as "Camera cue
  or state change, run each time the step becomes current" — `packages/core/src/lesson.ts:4-14`.
- Limits are constants checked by `lessonProblems`: 5 captions, 12 words — `packages/core/src/lesson.ts:16-32`; each
  exhibit's `lesson.test.ts` asserts them, for example `exhibits/02-frozen-frustum/src/lesson.test.ts:8-11`.
- The engine is an index into a flat array: `next()` is refused while the current gate is closed, `prev()` always works,
  `goTo(index)` does not check gates — `packages/core/src/lesson.ts:57-84`.
- A gated step advances by itself the moment `done()` turns true; `update()` is called once per fixed simulation step —
  `packages/core/src/lesson.ts:86-92`, `packages/kit/src/mount.ts:466-470`. A paused clock returns zero steps unless a
  single step was requested — `packages/core/src/clock.ts:24-30`.
- The caption bar is one line of text (`aria-live="polite"`), a hint line shown only while the gate is locked, a "n /
  total" count, and previous / next buttons; next is disabled while gated — `packages/shell/src/captions.ts:13-51`.
- The step index is a URL parameter (`step`, 0-9) and is restored with `goTo`, which bypasses gates —
  `packages/kit/src/mount.ts:142`, `:349-352`.
- Captions can be hidden with a `Captions` toggle that every exhibit gets — `packages/kit/src/mount.ts:339`, `:346-348`.
- No exhibit sets `enter`: a search for `enter:` under `exhibits/*/src` matches nothing, and the only use is in
  `packages/core/src/lesson.test.ts:28`. Camera moves in exhibits come from their own code (autopilots, the tour), not
  from lesson steps.
- Gates read exhibit state through a small `LessonProbe` interface of functions — for example
  `exhibits/06-far-enough/src/lesson.ts:4-10`.

The Lens:

- A region of the screen where materials show diagnostic output: circle under the finger, a wipe line, or full screen;
  one shared uniform and a `mix` at the end of each material, no second render — `docs/ARCHITECTURE.md:189`.
- Modes off / circle / wipe / full and a size of 60-260 px are kit controls; the Lens follows the pointer and rests at a
  URL-held position (`lx`, `ly`) — `packages/kit/src/mount.ts:143-145`, `:302-323`, `:443-459`.
- An exhibit can choose the opening mode with `lensDefault` — `packages/kit/src/types.ts:39-40`.
- Lens-only debug lines and labels are clipped to the Lens region — `packages/kit/src/mount.ts:541-557`.
- E32 repurposes the Lens to compare resolutions, at the cost of a second render — `packages/kit/src/types.ts:82-87`.

Observer view and freeze:

- Two cameras are first-class: the culling camera decides what is submitted; the view camera decides where you look
  from. Freeze detaches them — `docs/ARCHITECTURE.md:104-107`.
- While frozen the observer is the main view and the culling camera's own view is an inset (about 36% on a phone, up to
  40% of width on a wide screen), captioned "culling camera" — `packages/kit/src/mount.ts:178-185`, `:408-421`,
  `:513-530`.
- Three debug-draw batches: seen everywhere, only inside the Lens, only by the observer; labels are DOM elements placed
  by the shell — `packages/kit/src/types.ts:111-116`, `docs/DECISIONS.md:265-281`.

HUD:

- One headline ("The number that would be absurd without the technique. One per exhibit."), named counters, an optional
  short list, and the frame meter — `packages/shell/src/hud.ts:23-42`.
- The frame-time strip shows the last 120 frames; full height is two budgets (33.3 ms) with a dashed line at 16.7 ms;
  bars over 1.2× budget are red; CPU time is overlaid in blue — `packages/shell/src/hud.ts:44-49`, `:159-184`.
- Text updates at 6 Hz — `packages/shell/src/hud.ts:277-279`.
- Tapping the meter opens a per-pass breakdown (up to 12 rows), from GPU timestamp queries where available and CPU
  submit time otherwise, labelled as such; the open state is in the URL (`ms`) — `packages/shell/src/hud.ts:104-143`,
  `:251-265`; `packages/kit/src/mount.ts:146-147`, `:354`; `docs/DECISIONS.md:1905`.
- Extra instruments an exhibit may add above the captions: seismograph, bar card, chapter card —
  `packages/kit/src/types.ts:172-177`.

Control panel:

- Sliders, toggles, choices, buttons, section headings; `primary` puts a control in the always-visible action bar; the
  rest live in a bottom sheet (a side card on wide screens) opened by a `Controls` pill —
  `packages/shell/src/panel.ts:12-15`, `:47-85`.
- `breakIt: true` marks a toggle whose off state is drawn as a warning — `packages/shell/src/panel.ts:29-38`.
- Time controls for every exhibit: 1×, ¼×, pause, single step — `packages/kit/src/mount.ts:324-338`.

Gallery:

- Page order: hero, a four-item colour legend ("One visual language, in every exhibit"), search, wings, footer —
  `packages/shell/src/gallery.ts:51-56`, `:181-182`, `:336`.
- Wings appear in the fixed order of `WINGS` (Foundations, Culling, Streaming, Scale, The frame, Worlds, Capstone), each
  with a one-line blurb; cards within a wing are in catalogue order — `packages/kit/src/catalogue.ts:21-33`,
  `apps/lab/src/main.ts:52-56`.
- A card shows a thumbnail, number, "Live" or "Coming soon", title, an optional note ("signature exhibit", "stretch"),
  the Teaches line, and a tier badge ("Needs WebGPU compute" / "Runs almost anywhere") —
  `packages/shell/src/gallery.ts:194-231`. On a device that cannot run it the card is marked blocked and the badge says
  why — `packages/shell/src/gallery.ts:341-355`.
- Thumbnails are committed JPEGs written by `npm run capture -- --thumbs` from the shot flagged `thumb: true` —
  `apps/lab/src/main.ts:44`, `tools/capture/src/capture.ts:262-272`, `docs/TOOLING.md:527`.
- Search: every query word must appear in the card's number, title, wing, note or Teaches line; a word of three or more
  letters also matches initials ("LOD"); a "Live only" switch; `/` focuses the box; Enter blurs it; Escape clears; an
  empty state with a "Show every exhibit" button — `packages/shell/src/search.ts:1-53`,
  `packages/shell/src/gallery.ts:243-273`, `:318-334`, `:393-458`.
- The hero is a live exhibit mounted without chrome in `hero` mode: E40 on a `full` device, E02 playing its own reveal
  otherwise, with a live sentence built from the hero's headline counters and an "Open ..." call to action —
  `apps/lab/src/registry.ts:41-56`, `apps/lab/src/main.ts:246-250`, `:275-285`; `docs/DECISIONS.md:2013-2014`. It pauses
  when scrolled out of view — `apps/lab/src/main.ts:268-274`.
- The footer links to the source, roadmap, briefs, architecture, decisions, tooling, agent instructions, three.js, the
  art kit, the licence and WebGPU Fundamentals, and states "N of M exhibits live" —
  `packages/shell/src/gallery.ts:60-131`, `:302-316`.
- Inside an exhibit the chrome is a back button, the number and title, and a "Source" link pointed at that exhibit's
  folder on GitHub — `packages/shell/src/chrome.ts:13-29`, `:46-65`; `apps/lab/src/main.ts:141-146`.

The Tour (E40):

- Eight chapters, 98 seconds in all, each with a title, one line of commentary, a duration, an instrument (none, Lens
  circle / wipe / full, observer, exploded frame), camera start and end poses, and the id of the exhibit that taught the
  system — `exhibits/40-the-tour/src/tour.ts:8-23`, `:26-117`. The flight loops — `tour.ts:131-143`.
- On each chapter change the chapter card shows "n of 8", the line, and a link "Open E12 The Conveyor" to
  `?x=<exhibit>`; the chapter's instrument is switched on automatically while playing —
  `exhibits/40-the-tour/src/index.ts:235-249`, `packages/shell/src/widgets.ts:180-234`.
- Pausing hands the camera to an orbit round the point the tour was looking at — `index.ts:253-262`.
- Seven switches, one per composed system, each removing only its own system — `index.ts:50-56`,
  `docs/DECISIONS.md:2009-2012`.
- The tour's chapter text is not subject to the twelve-word caption test (it is not a `LessonStep`); the exhibit also
  has a normal five-caption lesson — `exhibits/40-the-tour/src/lesson.ts:15-31`.

Device pass:

- `/?pass` measures a device with one tap: facts, four GPU probes, every exhibit in its first capture shot's state (3 s
  warm-up, 10 s measured, every pass timed), a GPU state for E21, a five-minute soak of E12, then a summary with a "Copy
  as Markdown" button laid out by destination (README device table, roadmap spike lines, each exhibit's Measurements
  row, passes, budgets). About thirteen minutes — `docs/TOOLING.md:550-579`, `docs/DECISIONS.md:1241-1262`.
- An interrupted run is kept in `localStorage` and offered on the next visit — `apps/lab/src/pass.ts:138-148`,
  `docs/TOOLING.md:586-587`. This is the only use of browser storage in the codebase.
- "Send perf report" on every exhibit posts a snapshot to the dev server's `.lab/device.ndjson`, or copies JSON to the
  clipboard in production — `apps/lab/src/main.ts:90-96`, `packages/kit/src/mount.ts:358-372`.

Capture tooling:

- `?shot=<name>` puts an exhibit in a named, reproducible state on a perfect clock; the harness waits for
  `window.cutawayProbe.ready`, saves a screenshot and counters, checks each counter against a range, fails on a blank
  canvas or any console warning, and runs the leak check — `docs/TOOLING.md:495-513`,
  `packages/kit/src/mount.ts:116-124`, `:616-636`.
- Each exhibit's first shot also runs at 390×844 portrait with touch — `docs/TOOLING.md:506-508`.
- `samePixelsAs` compares two shots pixel by pixel; E53 and E01 use it to show a technique changed counters and not the
  picture — `docs/TOOLING.md:509-512`.
- The run also drives the gallery search at both viewports — `docs/TOOLING.md:502-505`.
- The harness cannot tap inside the canvas, so tap interactions (E52's dig) are not exercised —
  `docs/ROADMAP.md:380-382`.
- Assertions are on counts, never milliseconds — `docs/TOOLING.md:497-498`, `AGENTS.md` (Performance rules).

Analytics:

- Vercel Web Analytics via one deferred script tag, added only on Vercel builds; it reports page views, with the `?x=`
  of an exhibit as part of the page. Custom events are not set up. "Not verified. That page views arrive." —
  `docs/DECISIONS.md:832-857`.

Deep links and URL state:

- Every panel control, the seed, the lesson step and camera poses serialize into the URL; the link reproduces the state
  — `docs/ARCHITECTURE.md:201-208`, `docs/DECISIONS.md:166-173`.
- Mechanics: `ParamStore` parameters registered by id; poses via `bindPose`, polled twice a second; the address bar is
  updated with `replaceState` — `packages/kit/src/mount.ts:140-147`, `:266-274`, `:600-614`;
  `packages/shell/src/chrome.ts:98-102`.
- Opening an exhibit from the gallery pushes history and drops any exhibit parameters, keeping only `gl`, `tier`,
  `offscreen` — `apps/lab/src/main.ts:72-88`.
- A "Copy link to this view" button is in every panel — `packages/kit/src/mount.ts:340-341`.
- App-level switches: `?gl=1`, `?tier=basic|none`, `?offscreen=1`, `?hero=<id>`, `?pass` — `apps/lab/src/main.ts:22`,
  `:209-236`; `docs/TOOLING.md:543-546`.

Accessibility provisions found:

- Colour is never to be the only signal; each palette swatch carries a line style (solid, wire, hatched) —
  `docs/EXHIBITS.md:62-63`, `packages/shell/src/gallery.ts:172-180`.
- A global `:focus-visible` outline — `packages/shell/src/style.css:65-68`.
- `prefers-reduced-motion: reduce` removes CSS animations and transitions — `packages/shell/src/style.css:1732-1737`.
  There is no `matchMedia` call anywhere in `packages`, `apps` or `exhibits`, so the canvas (autopilots, the hero, the
  tour's flight) does not respond to the setting.
- ARIA: the caption text is a polite live region and its buttons are labelled (`packages/shell/src/captions.ts:16`,
  `:21`, `:25`); the Controls pill and the frame meter carry `aria-expanded` (`packages/shell/src/panel.ts:75`,
  `packages/shell/src/hud.ts:71`); search has `role="search"`, a label and a live count
  (`packages/shell/src/gallery.ts:395`, `:402`, `:414`); the back button and chapter buttons are labelled
  (`packages/shell/src/chrome.ts:18`, `packages/shell/src/widgets.ts:202-203`).
- Keyboard: WASD and arrow keys share the virtual stick's axes; mouse drag and wheel map to the same intents as touch;
  `/` focuses the gallery search — `packages/shell/src/input.ts:181-197`, `docs/ROADMAP.md:120-122`,
  `packages/shell/src/gallery.ts:318-334`. Controls are native buttons and inputs.
- Touch targets of at least 44 CSS pixels, one thumb, nothing that needs hover, readable in daylight are stated
  requirements for exhibits — `.claude/skills/cutaway-exhibit/SKILL.md:133-134`, `docs/EXHIBITS.md:27-29`.
- A device that cannot run an exhibit gets an explanation card, never a blank canvas —
  `packages/shell/src/chrome.ts:78-96`, `apps/lab/src/main.ts:100-116`.

NOTES.md, Prediction and Explanation:

- The learning loop is for the project's own human: Predict (three sentences before any code), Build (the agent),
  Measure (on the phones), Explain (read `technique.ts`, then write or rewrite the in-world captions) —
  `docs/ROADMAP.md:14-27`.
- Agents must not write or edit the Prediction or Explanation sections — `AGENTS.md` hard rule 8.
- The template has Prediction, Measurements, What surprised me, Explanation in my own words, Device quirks found —
  `docs/EXHIBITS.md:557-576`. The checklist requires a prediction written before the build and an explanation in the
  human's words — `docs/EXHIBITS.md:80`, `:91`.
- In all 30 exhibits both sections are empty or hold only "_For the human._"; three say the prediction was not written
  before the build — `exhibits/02-frozen-frustum/NOTES.md:38-40`, `exhibits/12-the-conveyor/NOTES.md:47-49`,
  `exhibits/13-hitch-hunter/NOTES.md:45-47` (checked by grep across every `NOTES.md`).
- NOTES.md is a repository file. It is reachable from the site only through the "Source" link to the exhibit's folder on
  GitHub — `apps/lab/src/main.ts:141-146`.
- `technique.ts` is "the page you would print", about 300 lines, written for a learner — `docs/ARCHITECTURE.md:177-178`,
  `docs/EXHIBITS.md:81`.

### Inferences

- Predict-measure-explain exists as a discipline for the author, in a markdown file; the visitor-facing lesson has no
  predict step. The visitor's sequence is watch, do the named thing, read the next caption.
- The lesson engine's `enter` hook and the URL `step` parameter together would allow a link to open an exhibit at a
  given step in a given camera state, but since no step sets `enter`, a deep link to `step=3` restores the caption and
  whatever control state is in the URL, not a staged scene.
- Because gates auto-advance inside the fixed-step loop, a learner who pauses the simulation and then satisfies a gate
  sees the Next button enable (the caption bar polls `gateOpen` a few times a second, `mount.ts:586-587`) but the step
  does not advance by itself until time runs again.

### Gaps

- Whether the analytics script is enabled in the Vercel dashboard, and what it has recorded, cannot be told from the
  repository (D33 says it is unverified).
- Screen-reader behaviour of the canvas itself (whether it has a text alternative) was not checked in
  `apps/lab/index.html` or the canvas element's attributes.
- Input feel on a real touchscreen is unconfirmed by the project's own account — `docs/ROADMAP.md:120-122`.

## A3. What is already planned next, and what has been deferred or rejected?

### Takeaway

What remains on the roadmap is four unbuilt exhibits (E07, E16, E23, E31), a "Polish" line (landing page, captured
clips, one written piece per wing), and human work (second phone, device checklists, predictions and explanations). A
parking lot already names several candidate topics, and a handful of decisions constrain presentation ideas: no UI or
widget library, the lesson must be in the world, captions are capped, analytics has no custom events, and a new
dependency needs a decision.

### Cited Findings

Planned:

- Unticked exhibits: E07 Meshlets (`docs/ROADMAP.md:280`), E23 Neighbours (`:303`), E31 Many Lights (`:331`), E16 Second
  Visit as a side quest (`:404-408`).
- "Polish: landing page, short captured clips, one written piece per wing drawn from the `NOTES.md` files" is unticked —
  `docs/ROADMAP.md:350`.
- The capstone's done-when: "A stranger can open one link on a phone or a laptop, be impressed in ten seconds, and
  understand something after two minutes" — `docs/ROADMAP.md:352-353`.
- Human-side items open: the phone loop through a tunnel, the second reference phone and desktop browser, calibrated
  budgets, spike SW1's phone numbers — `docs/ROADMAP.md:66-72`, `:87-89`, `:373-379`.
- Scale's done-when is recorded as not yet met (tens of thousands of animated agents routing round obstacles) —
  `docs/ROADMAP.md:308-310`.

Parking lot ("Ideas deliberately not scheduled. Move one into a phase only by writing a decision") —
`docs/ROADMAP.md:410-420`:

- A "no engine" exhibit drawn with raw WebGPU.
- Gaussian splats.
- Virtual texturing and terrain clipmaps.
- Global illumination probes.
- Audio.
- Physics beyond what an exhibit needs to make its point.
- WebXR.

Decisions that bear on teaching and presentation:

- **D1**: three is the canvas, not the lesson; three's Inspector addon "is not the teaching HUD". Reopen when two or
  more exhibits fight the renderer — `docs/DECISIONS.md:11-40`.
- **D6**: no UI framework and no widget libraries (lil-gui and stats.js are named as desktop-mouse tools). Reopen "when
  the gallery grows into something with real navigation and state" — `docs/DECISIONS.md:120-129`.
- **D9**: deterministic and URL-addressable; no hidden state — `docs/DECISIONS.md:166-173`.
- **D10**: two capability tiers; reopen when a third class of device shows up — `docs/DECISIONS.md:177-186`.
- **D14**: world labels are DOM elements; fine for tens, wrong for thousands; not occluded by geometry —
  `docs/DECISIONS.md:265-281`.
- **D17**: scope widened on 2026-11-30 to "real-time graphics and game techniques, not only rendering"; drifting toward
  game design is the stated intent; exhibits may teach a content or design technique if they keep the five beats.
  Rejected: a separate project for generation — `docs/DECISIONS.md:312-336`.
- **D19**: a scene-inspection MCP server was weighed and rejected in favour of the capture harness —
  `docs/DECISIONS.md:372-404`.
- **D23**: the stage has no shadow maps; ambient occlusion is baked per vertex in the decode worker. Reopen when "a real
  shadow technique arrives" — `docs/DECISIONS.md:523-545`.
- **D29**: `renderer.highPrecision` and rebasing the origin while travelling were both rejected for E15; a capture 300
  km from the origin tore because three r187 multiplies view and model matrices on the GPU in 32-bit floats; about 50 km
  of travel in one sitting is where shimmer would begin — `docs/DECISIONS.md:701-733`.
- **D33**: analytics is page views only; the `@vercel/analytics` package was rejected as a dependency; custom events are
  deferred until "something is worth counting" — `docs/DECISIONS.md:832-857`.
- **D34**: a plot widget in the shell was rejected for E01 because it would be "text beside the canvas"; reopen if the
  chart cannot be read in portrait — `docs/DECISIONS.md:859-885`.
- **D35**: a rendered impostor (camera-facing quad with a picture of the model), E06's stretch goal as written, was
  rejected because it needs a renderer at bake time and the bake runs in Node — `docs/DECISIONS.md:939-940`.
- **D40**: E11's textures are RGBA8 with Zstandard because three ships only the Basis transcoder, not an encoder, and
  the Khronos `ktx` tool may not be installed without asking — `docs/DECISIONS.md:1168-1185`,
  `docs/EXHIBITS.md:229-231`.
- **D41**: the device pass measures each exhibit in its capture state; mounting each "as a visitor finds it" was
  rejected as unrepeatable — `docs/DECISIONS.md:1241-1300`.
- **D58**: on the phone E30's bloom costs three times its scene, which meets the decision's own reopen condition ("would
  make the bloom a lesson of its own"); left for the human's call — `docs/DECISIONS.md:1983-1991`.
- **D59**: the tour is the gallery hero on `full` devices. Costs recorded: E06's hysteresis and cross-fade do not
  survive in the capstone, and walkers can flicker between skeleton and box. Rejected: importing exhibits from E40;
  culling the city's objects on the GPU ("the next step if the capstone needs more to cull") —
  `docs/DECISIONS.md:1994-2044`.
- E31's note: "three ships a clustered-lighting addon. This is the one exhibit where studying and instrumenting the
  existing implementation is acceptable" — `docs/EXHIBITS.md:368-369`.
- Dependency policy: "Explicitly not needed: a UI framework, a GUI-panel library, a stats widget, a tweening library, a
  physics engine, a state manager..." — `docs/TOOLING.md:706-721`.
- Stop-and-ask conditions include "three cannot do what the exhibit needs without reaching for the raw device" —
  `AGENTS.md` (Stop and ask when).

### Inferences

- Among the candidate topics in Part B, these are already in the catalogue and so are not new: meshlets and cluster
  culling (E07), GPU spatial hash for neighbours (E23), clustered lighting with a light-count heat map (E31), baked
  vertex-animation textures (E22), GPU particles (E20), flow fields (E21), wave function collapse (E56), and caching
  (E16).
- These are in the parking lot and would need a decision to schedule: terrain clipmaps, virtual texturing, audio,
  physics beyond need, GI probes.
- A shadow-mapping exhibit is anticipated by two decisions (D23's reopen condition and E30's hand-written shadow pass),
  and a bloom or post-processing-cost exhibit by D58's reopen.
- A floating-origin exhibit would show a failure the project has already hit and documented (D29), using the origin
  frame E15 already has.
- A texture-compression exhibit runs straight into D40: there is no encoder in the allowed toolchain, so block formats
  would have to be encoded by hand-written code in the bake, or a dependency approved.

### Gaps

- DECISIONS.md is 2,044 lines; decisions D2-D5, D7-D8, D11-D13, D15-D16, D18, D20-D22, D24-D28, D30-D32, D36-D39,
  D42-D57 were read by title only (D36, D40, D57 in part). A rejected alternative relevant to presentation could be in
  one of those.

## A4. What gaps as a teaching tool can be verified in code or docs?

### Takeaway

Stated as facts only: the lesson is linear and stateless, the gallery has no ordering beyond wings and no links between
exhibits other than the tour's, nothing about a visitor persists, and every caption and every author-side prediction and
explanation is still a first draft or empty.

### Cited Findings

Lesson engine:

- A step cannot ask a question or accept an answer: `LessonStep` has only `caption`, `gate` and `enter` —
  `packages/core/src/lesson.ts:4-14`.
- A step can wait for the learner to act (a gate), but only on a boolean predicate over exhibit state; there is no
  concept of a goal with a measured result, a target value to beat, or a comparison with an optimum —
  `packages/core/src/lesson.ts:8-11`; all 30 probes are booleans or simple thresholds (A1).
- The lesson is strictly linear: an index, `next`, `prev`, `goTo`; no branching and no alternative paths —
  `packages/core/src/lesson.ts:35-93`.
- A lesson holds at most five steps of at most twelve words; the URL parameter caps the index at 9 —
  `packages/core/src/lesson.ts:16-17`, `packages/kit/src/mount.ts:142`.
- No lesson step drives the camera or the scene: the `enter` hook exists but no exhibit uses it (A2).
- Nothing happens at the last step: `next()` returns false and the caption stays; there is no completion state, summary
  or onward link — `packages/core/src/lesson.ts:57-67`; the caption bar has only text, hint, count and two buttons —
  `packages/shell/src/captions.ts:13-30`.
- Gates can be skipped by editing or sharing a URL with a later `step`, since `goTo` does not check them —
  `packages/core/src/lesson.ts:77-84`, `packages/kit/src/mount.ts:349-351`.
- All caption scripts are agent first drafts awaiting the human's rewrite — the comment in every `lesson.ts` (A1).

Between exhibits:

- No prerequisite or "next exhibit" data exists: `ExhibitMeta` has id, number, title, wing, needs, teaches, note —
  `packages/kit/src/catalogue.ts:7-19`.
- The only in-app links from one exhibit to another are the tour's chapter-card links; a search for `?x=` finds only the
  gallery cards, the hero call to action and `exhibits/40-the-tour/src/index.ts:242`.
- Captions refer to other exhibits in words only ("as E02 did", "The next exhibit shows the cost", "E12’s conveyor"),
  with no link — `exhibits/03-divide-the-world/src/lesson.ts:23`, `exhibits/00-hello-xray/src/lesson.ts:21`,
  `exhibits/15-infinite/src/lesson.ts:20`.
- The exhibit chrome has a back button to the gallery and a Source link, and nothing that leads to another exhibit —
  `packages/shell/src/chrome.ts:13-29`, `:46-65`.
- The roadmap states a build-order rationale ("the 'break it' switch of every GPU exhibit is the CPU exhibit that came
  before it") that is not expressed anywhere in the gallery — `docs/ROADMAP.md:44-47`.
- The gallery has no suggested path, difficulty level or estimated time; ordering is wing order then catalogue order —
  `packages/shell/src/gallery.ts:187-241`. E15 is filed under Streaming in the catalogue but described as the "finale of
  the Worlds wing" — `packages/kit/src/catalogue.ts:165-174`.

Persistence and feedback:

- Nothing about a visitor is stored: the only `localStorage` use is the device pass's interrupted run —
  `apps/lab/src/pass.ts:138-148`. There is no record of exhibits opened, steps reached or switches flipped.
- Analytics records page views only; no event says whether anyone advanced a caption, flipped a break-it or finished a
  lesson — `docs/DECISIONS.md:849-850`.
- No search hit in `packages`, `apps`, `exhibits` or `docs` for quiz, prerequisite, achievement, leaderboard, histogram
  (as a feature) or challenge.

Content the visitor cannot reach in the app:

- `technique.ts` ("the page you would print"), the brief, the measurements and the device quirks are in the repository;
  the app's only route to them is the Source link to GitHub — `apps/lab/src/main.ts:141-146`.
- The shared colour language has 21 rows in the docs; the gallery's legend shows four of them, and there is no legend
  inside an exhibit — `docs/EXHIBITS.md:37-60`, `packages/shell/src/gallery.ts:51-56`.
- The per-exhibit predictions and explanations that the learning loop calls "where the learning is" are empty in all 30
  exhibits — A2; `docs/ROADMAP.md:24-25`.

Verification limits that bear on teaching quality:

- "The hook lands in ten seconds with no text" and "the reveal makes sense with captions hidden" are checklist items no
  tool checks — `docs/EXHIBITS.md:82`, `:134-135`.
- No device checklist has been worked through by hand on a phone; touch feel is unconfirmed — `README.md:82-85`,
  `docs/ROADMAP.md:120-122`.
- The capture harness cannot tap in the canvas, so lessons whose gates need a tap in the world (E21, E22, E41, E52, E55)
  are not exercised end to end in a browser — `docs/ROADMAP.md:380-382`.
- Reduced-motion preference does not reach the canvas (A2).
- Seven exhibits need the `full` tier (E04, E05, E07, E20, E23, E30, E31, E40 are catalogued `full`; six of them are
  live); on a `basic` device these show a capability card and the gallery hero falls back to E02 —
  `packages/kit/src/catalogue.ts:83-118`, `:186-193`, `:230-246`, `:339-346`; `apps/lab/src/registry.ts:45-51`.

### Inferences

- The roadmap's own test of success ("a stranger... understand something after two minutes") has no instrument: there is
  no measure in the app or the analytics of what a stranger understood or how far they got.
- The gap between "the number that would be absurd without the technique" and a learner knowing why it is absurd is left
  to twelve-word captions; the HUD shows the number but nothing in the engine asks the learner to commit to an
  expectation before the break-it is flipped.

### Gaps

- Whether real visitors complete lessons, on which devices, and where they stop is unknown: no data exists to read.
- Whether the hook and reveal of each exhibit work without captions is a human judgement the repository does not record.

## B1. What mechanics do games and tools that teach systems through play, breaking and tuning use, and what is the evidence that they teach?

### Takeaway

The recurring mechanics are a concrete goal state to match, open-ended solutions scored on two or three competing
metrics, feedback that compares you with a distribution of other players or with a known optimum rather than a rank, a
visible bottleneck, and a sandbox after the guided part. The research consensus this session could confirm is that what
the learner does with a visualization matters more than what it shows, and that attempting a problem before being told
the answer helps conceptual understanding; direct designer testimony for the Zachtronics histogram could not be read.

### Cited Findings

Research on visualization and engagement:

- Hundhausen, Douglas and Stasko (2002) is a meta-study of 24 experimental studies of algorithm visualization (AV) in
  computer science education; its abstract concludes that how students use AV technology has a greater impact on
  effectiveness than what AV technology shows them. Secondary sources add that more than 40% of the 24 studies found no
  significant result, and that AV works best when it actively engages students — **[v]**
  [doi:10.1006/JVLC.2002.0237](https://doi.org/10.1006/JVLC.2002.0237);
  [Saarland lecture slides](https://www.rw.cdl.uni-saarland.de/people/diehl/private/SoftVisVorles/slides/07_SV_EducationEvaluation.pdf);
  [SciTePress 2009 paper](https://www.scitepress.org/Papers/2009/18251/pdf/index.html).
- The same meta-study reports that studies grounded in cognitive constructivism (learners doing something with the
  visualization) had the highest rate of finding an effect — **[v]**
  [summary record](https://www.bohrium.com/paper-details/a-meta-study-of-algorithm-visualization-effectiveness/812454576836837378-12577).
- Naps et al. (ITiCSE 2002 working group, reprinted in SIGCSE Bulletin 2003) proposed a taxonomy of learner engagement
  with visualization grounded in Bloom's taxonomy; activities it names as having engaged learners successfully include
  building their own input data, predicting future visualization states, and constructing their own visualizations —
  **[v]** [Duke scholars record](https://scholars.duke.edu/publication/796177);
  [crossref record](https://api.crossref.org/works/10.1145%2F1513593.1513600).
- Sorva, Karavirta and Malmi (ACM TOCE 13(4), 2013) reviewed generic program visualization systems: evaluation results
  largely support their use in introductory programming, but research "is insufficient for drawing more nuanced
  conclusions with respect to learner engagement"; most tools were short-lived prototypes supporting user-controlled
  viewing, with a trend towards more engaging interaction. The paper criticises the earlier engagement taxonomies and
  proposes a two-dimensional one (2DET) — **[v]** [doi:10.1145/2490822](https://www.doi.org/10.1145/2490822).
- Sinha and Kapur's 2021 meta-analysis in Review of Educational Research ("When Problem Solving Followed by Instruction
  Works: Evidence for Productive Failure") covered 53 studies with 166 comparisons of problem-solving-first against
  instruction-first designs; the benefit is for conceptual knowledge, with procedural knowledge about equal, and a
  companion paper ("When Productive Failure Fails") sets out when the effect does not hold — **[v]**
  [World Economic Forum summary by Kapur](https://www.weforum.org/stories/2021/09/students-who-productively-fail-learn-more/);
  [ETH research collection](https://www.research-collection.ethz.ch/entities/publication/087241d3-ca0e-469e-a7f3-df9c122e2585).
- PhET's "implicit scaffolding" framework: guidance is built into the design of the simulation itself, "neither written
  nor verbal"; each simulation is tested with four to six think-aloud interviews to see whether the design cues
  productive exploration — **[v]** [Podolefsky, Moore, Perkins, arXiv:1306.6544](https://arxiv.org/pdf/1306.6544);
  [PhET research page](https://phet.colorado.edu/en/research).
- Chamberlain et al. (2014) found the level of written guidance given with a PhET simulation strongly changed how
  students explored it; the study measured exploration, not learning — **[v]**
  [paper](https://su.se/polopoly_fs/1.700288.1702905999!/menu/standard/file/Chamberlain%20et%20al%202014.pdf).
- Python Tutor (step-through visualization of program state): over ten million users in 180 countries by its UIST 2021
  Best Paper, which sets out ten design guidelines; UC San Diego reported 25 million and more in March 2026 — **[v]**
  [UIST summary](https://medium.com/acm-uist/ten-million-users-and-ten-years-later-python-tutors-design-guidelines-for-building-scalable-and-a1d7a5b6a37f);
  [UC San Diego Today](https://today.ucsd.edu/story/a-uc-san-diego-tool-teaching-code-to-25-million-is-even-more-critical-in-age-of-ai).

Zachtronics (SpaceChem, TIS-100, Shenzhen I/O, Opus Magnum, Exapunks):

- Zach Barth ties the introduction of solution histograms to SpaceChem, the studio's first commercial game — **[v]**
  [The Amp Hour #332](https://theamphour.com/332-an-interview-with-zach-barth-of-zachtronics/).
- Exapunks compares a player's solution with other players' results as histograms to encourage optimization — **[v]**
  [Wikipedia: Exapunks](https://en.wikipedia.org/wiki/Exapunks).
- Barth's GDC 2013 talk "Ahead of the Curve: The SpaceChem Postmortem" covers how SpaceChem differs from other puzzle
  games and its community features — **[v]** [GDC Vault](https://gdcvault.com/play/1018235/Ahead-of-the-Curve-The).
- Opus Magnum's in-game leaderboards covered only some levels and ranked one way; a fan project rebuilt per-puzzle
  histograms from Steam data — **[v]** [biggieblog](https://biggieblog.com/tracking-the-global-opus-magnum-records/).
- From memory, not confirmed this session: TIS-100 and Shenzhen I/O ship a printable manual instead of a tutorial, pose
  each puzzle as a specification with test inputs and expected outputs, accept any working solution, and then show three
  histograms (for TIS-100: cycles, nodes, instructions; for Shenzhen I/O: cost, power, lines of code) — **[m]**
  [zachtronics.com/tis-100](https://www.zachtronics.com/tis-100/),
  [zachtronics.com/shenzhen-io](https://www.zachtronics.com/shenzhen-io/).

Turing Complete, NandGame, Nand2Tetris:

- Turing Complete's store page claims that completing it gives "a deep understanding of how assembly, CPU instruction
  sets and basic components are related", starting from NAND gates — **[v]**
  [Steam store](https://store.steampowered.com/app/1444480/).
- Players report the score is gates + delay + ticks combined, which favours low gate counts over speed, and ask for
  separate boards per metric; one suspects unverified leaderboard entries. Some achievements are gate-count limits on a
  level — **[v]** [Steam discussion](https://steamcommunity.com/app/1444480/discussions/0/4038104984934591499);
  [StrategyWiki achievements](https://strategywiki.org/wiki/Turing_Complete/Achievements).
- From memory: NandGame is a browser sequence of levels building a computer from NAND gates, each level a specification
  checked against a truth table, with a note of the fewest components known; Nand2Tetris is the course it follows —
  **[m]** [nandgame.com](https://nandgame.com/), [nand2tetris.org](https://www.nand2tetris.org/).

Human Resource Machine:

- A programming game in which several levels carry optional optimisation challenges for size and for speed — **[v]**
  [Wikipedia](https://en.wikipedia.org/wiki/Human_Resource_Machine);
  [Pocket Gamer walkthrough](https://www.pocketgamer.com/human-resource-machine/human-resource-machine-walkthrough-code-solutions-for-year-1-to-year-6).

Factorio:

- Friday Facts #241 (May 2018) set out a redesign of the new-player experience with the demo as both tutorial and
  teaser; #261 states the aim of never using message dialogs so the player learns more fluently; #342 explains the
  introduction exists because many players stop "before getting it", and returns to an older tutorial — **[v]**
  [FFF-241](https://factorio.com/blog/post/fff-241), [FFF-261](https://factorio.com/blog/post/fff-261),
  [FFF-342](https://cf-www.factorio.com/blog/post/fff-342).

Web learning games:

- Learn Git Branching: each level sets a goal shown as a target commit tree beside the live tree, which updates as
  commands are typed; `show goal` and `show solution` are available; levels are sequenced but can be skipped; a sandbox
  mode exists — **[v]** [levels documentation](https://learngitbranching.js.org/generatedDocs/levels.html);
  [repository](https://github.com/pcottle/learnGitBranching).
- Flexbox Froggy: 24 levels, each completed by writing CSS that moves frogs onto lily pads; CSS Diner: 32 levels, each
  completed by typing a selector that selects the highlighted items — **[v]**
  [DEV walkthrough](https://dev.to/dasaradhanimmala/lets-play-flexbox-froggy-game-best-way-to-learn-flex-css-complete-all-24-levels-solved--i70);
  [itnext round-up](https://itnext.io/train-your-css-skills-with-online-games-11067129338a).

Shader learning:

- Shader Academy is a free "LeetCode-style" site of interactive shader exercises; an update added WebGPU compute
  challenges (six with 30,000 particles, two with mesh manipulation), 15 more WebGL challenges and hints; Hackaday noted
  in August 2025 that it presupposed WebGPU in the browser — **[v]**
  [DEV post](https://dev.to/martini002/level-up-your-shaders-shader-academy-adds-webgpu-compute-challenges-raymarching-more-100-l66);
  [Hackaday](https://hackaday.com/2025/08/25/the-shady-school).
- Shader Learning is a separate platform advertising over 250 GLSL and HLSL challenges and user-created challenges —
  **[v]** [Product Hunt](https://www.producthunt.com/products/shader-learning);
  [DEV post](https://dev.to/alckevich/create-your-own-shader-challenges-on-shader-learning-1pmk).

Explorable explanations (covered in depth by another researcher's notes in this folder; only the mechanics here):

- Bret Victor's 2011 "Explorable Explanations" distinguishes an explorable from a plain widget by its deliberately
  guiding attention to particular phenomena in the simulation — **[v]**
  [worrydream.com](https://worrydream.com/ExplorableExplanations/).
- Nicky Case's design-pattern posts include "Sandbox Mode" as a pattern suited to understanding simulations; community
  notes on Case's work list "end with a sandbox" and "go too far, fail, take a step back" — **[v]**
  [4 more design patterns](https://blog.ncase.me/explorable-explanations-4-more-design-patterns/);
  [community notes gist](https://gist.github.com/electronicwhisper/d86bc7fdd75eae7eba6c).

### Inferences

Mechanics, by what they would add to a Cutaway exhibit (which today offers viewing, changing a parameter, and gated "do
this" steps — A2, A4):

| Mechanic                                   | Seen in                                                   | What it does for learning                                                        |
| ------------------------------------------ | --------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Goal state shown beside live state         | Learn Git Branching, Flexbox Froggy, CSS Diner, NandGame  | The learner knows when they are done without a quiz; the world is the answer key |
| Open solution, scored on competing metrics | Zachtronics, Turing Complete, Human Resource Machine      | Forces a trade-off, which is where the engineering understanding is              |
| Distribution, not rank                     | Zachtronics histograms                                    | Shows "better is possible" without a leaderboard to cheat or be crushed by       |
| Known optimum or par                       | Human Resource Machine, NandGame, Turing Complete         | A budget to beat needs no server and no other players                            |
| Visible bottleneck                         | Factorio (backed-up belts), Cutaway's own frame strip     | The system points at its own problem                                             |
| Predict before reveal                      | Naps taxonomy ("responding"), productive-failure research | Commits the learner to an expectation; the surprise is the lesson                |
| Scaffolding built into the object          | PhET                                                      | Guidance without text beside the canvas                                          |
| Sandbox after the guided part              | Nicky Case, Learn Git Branching, Shadertoy                | Transfer and play                                                                |

- On the Naps taxonomy (level names from memory: no viewing, viewing, responding, changing, constructing, presenting),
  Cutaway's exhibits sit at "viewing" plus "changing"; gates add a constrained form of action. Nothing reaches
  "responding" (answering a question about what will happen) or "constructing". The Hundhausen conclusion says the
  missing levels are where measured learning gains concentrate.
- The project's own author-side loop (predict, build, measure, explain; `docs/ROADMAP.md:14-27`) is the same
  predict-then-observe structure the research supports. It is applied to the human author and not to the visitor.
- A budget-style goal fits Cutaway's existing numbers without new machinery of kind: the HUD already has a headline, the
  frame strip already has a budget line, and capture tests already express expected ranges per counter. "Get the town
  under 150 draw calls" or "hold 60 fps with the governor off" are goals whose check is a counter range, which is how
  gates and capture checks already work.
- A histogram of other players needs a server and stored solutions; Cutaway is a static site with page-view analytics
  only (D33) and a no-hidden-state rule (D9). A fixed par or an authored distribution fits the constraints; a live one
  does not without a decision.
- Turing Complete's forum complaints suggest a caution: collapsing several metrics into one score hides the trade-off
  the game is trying to teach.
- Factorio's FFF posts are designer testimony for teaching through the task rather than through dialogs, and for the
  cost of over-building a tutorial (they reverted).

### Gaps

- Zach Barth's own reasoning for histograms (the commonly repeated account is that they let players see how they compare
  without being told the best possible solution) could not be confirmed: the GDC talk, the Game Developer interviews and
  the Software Engineering Daily transcript were found but could not be opened under this session's network policy. One
  search summary also said the studio "later moved away from" histograms; this conflicts with Exapunks (2018) using them
  and is unverified.
- The six level names of the Naps engagement taxonomy are given from memory; the search confirmed the paper and its
  examples but not the labels.
- No source was found this session for Kerbal Space Program as "learn by failure", for Factorio's production-statistics
  and bottleneck displays as a teaching device, for Nicky Case's LOOPY, or for while True: learn(), CodinGame, VisuAlgo,
  Algorithm Visualizer, Compiler Explorer or Shadertoy. From memory only: VisuAlgo pairs each animation with an
  e-Lecture mode and an online quiz ([visualgo.net](https://visualgo.net/en) **[m]**); Compiler Explorer shows source
  and generated assembly side by side with colour-matched lines, live as you type ([godbolt.org](https://godbolt.org/)
  **[m]**); Shadertoy is a pure sandbox with public source for every shader ([shadertoy.com](https://www.shadertoy.com/)
  **[m]**); LOOPY lets the reader draw and run a causal-loop diagram ([ncase.me/loopy](https://ncase.me/loopy/)
  **[m]**).
- No controlled study was found that measures learning from any of the commercial games listed. The evidence for them is
  designer testimony and player reports.
- "GPU puzzle sites" beyond Shader Academy and Shader Learning: none found.

## B2. Which techniques not already in the catalogue fit "visible in the scene, a switch that breaks it, a number that moves"?

### Takeaway

About twenty of the techniques considered are new to the catalogue; the strongest fits are those whose failure is
visible as a picture and countable (shadows, depth precision, overdraw, mip aliasing, transparency order, temporal
accumulation) or whose logic is headless and deterministic (fixed timestep, netcode, hierarchical pathfinding, floating
origin, surface extraction, save-as-delta). Nine of the topics asked about are already in the catalogue or the parking
lot.

### Cited Findings

Project constraints used to judge feasibility:

- `basic` tier means WebGPU compatibility mode or three's WebGL 2 fallback: everything CPU-driven, no compute, no
  storage buffers, no indirect draws — `docs/ARCHITECTURE.md:289-298`.
- Budgets: 16.7 ms frame, 5 ms main-thread script, 150 draw calls, pixel ratio capped at 2, 128 MB GPU memory on `basic`
  — `docs/ARCHITECTURE.md:392-406`.
- The reference iPhone holds 60 fps in all 30 exhibits; the heaviest single passes measured are E32's fog scene (6.4 ms)
  and E20/E21 scenes (about 5.4 ms); E30's half-resolution bloom is 1.9 ms — `docs/ARCHITECTURE.md:448-461`.
- The reference iPhone reports `texture-compression-astc`, `-etc2` and `-bc`, `float32-filterable`, `timestamp-query`
  and `clip-distances` — `README.md:98`.
- Render-to-texture, depth textures read with `textureLoad`, half-float targets and multi-pass frames are already in use
  (E30's shadow map, bloom and composite; E05's depth pyramid; E32's scaled frame) — `docs/DECISIONS.md:1963-1967`,
  `docs/ROADMAP.md:232-237`, `packages/kit/src/mount.ts:492-507`. E22 reads a float texture with `textureLoad` on WebGL
  2 — `docs/EXHIBITS.md:325-327`.
- three's own version of the taught technique must be off, and a new dependency needs a decision — `AGENTS.md` hard
  rules 1 and 4.
- The fixed-step clock with pause, quarter speed and single step, the seeded generator, and a simulated network with
  seeded latency, bandwidth and failure already exist — `packages/core/src/clock.ts`, `docs/ARCHITECTURE.md:109-111`,
  `:339-342`.
- An A\* search exists in `sim` as E21's comparison — `packages/sim/src/path-search.ts`, `docs/ROADMAP.md:290-293`.
- The capture harness can count pixels that differ between two shots — `docs/TOOLING.md:509-512`.
- The art kit has no tree and no statue; generated geometry is coloured from the kit's palette —
  `docs/ROADMAP.md:162-163`, `docs/EXHIBITS.md:190`, `docs/DECISIONS.md:588`.

Reference explanations confirmed to exist this session:

- Gabriel Gambetta's "Fast-Paced Multiplayer" series: Part I client-server architecture, Part II client-side prediction
  and server reconciliation ("the client can calculate the 'present' state... based on the last authoritative state sent
  by the server, plus the inputs the server hasn't processed yet"), Part III entity interpolation, and a live demo with
  per-player toggles for prediction and reconciliation and lag settings — **[v]**
  [Part I](https://www.gabrielgambetta.com/client-server-game-architecture.html),
  [Part II](https://gabrielgambetta.com/client-side-prediction-server-reconciliation.html),
  [Part III](https://gabrielgambetta.com/entity-interpolation.html),
  [live demo](https://www.gabrielgambetta.com/client-side-prediction-live-demo.html).
- "Depth Precision Visualized" (NVIDIA developer site): standard 1/z depth concentrates precision at the near plane;
  reversing the range with a floating-point buffer spreads it nearly evenly; the trick dates at least to SIGGRAPH '99 —
  **[v]** [developer.nvidia.com](https://developer.nvidia.com/content/depth-precision-visualized).
- Microsoft's "Common Techniques to Improve Shadow Depth Maps": shadow acne comes from depth quantization across a
  texel; Peter Panning results when the depth offset is too large; tight near and far planes reduce both. Its companion
  "Cascaded Shadow Maps" presents cascades as the main fix for perspective aliasing — **[v]**
  [Common techniques](https://learn.microsoft.com/en-us/windows/win32/dxtecharts/common-techniques-to-improve-shadow-depth-maps),
  [NVIDIA CSM whitepaper](https://developer.download.nvidia.com/SDK/10/opengl/src/cascaded_shadow_maps/doc/cascaded_shadow_maps.pdf).
- Temporal anti-aliasing: Yang, Liu and Salvi's "A Survey of Temporal Antialiasing Techniques" (2020); neighbourhood
  clipping (Malan 2012, Karis 2014) is "the main ingredient behind the success" of temporal supersampling; without it
  the artefacts are blur and ghosting — **[v]**
  [survey](https://research.nvidia.com/labs/rtr/publication/yang2020survey),
  [Salvi GDC 2016 slides](https://developer.download.nvidia.com/gameworks/events/GDC2016/msalvi_temporal_supersampling.pdf).
- CDLOD (Strugar, 2010): a quadtree of regular grids whose vertices morph continuously between levels by precise 3D
  distance from the observer — **[v]** [open implementation](https://github.com/tschie/terrain-cdlod).

### Inferences

Topics asked about that are **already covered or reserved** (so not new):

| Topic                                              | Where it already is                                                                  |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Vertex cache, meshlets, cluster culling            | E07 Meshlets, planned (`docs/EXHIBITS.md:194-200`)                                   |
| Forward vs clustered lighting, light-count heatmap | E31 Many Lights, planned (`docs/EXHIBITS.md:364-369`)                                |
| Skinned animation, vertex-animation textures       | E22 Crowd, live                                                                      |
| GPU particles                                      | E20 Swarm, live                                                                      |
| Flow fields                                        | E21 Flow, live; A\* is its break-it                                                  |
| GPU spatial hash                                   | E23 Neighbours, planned                                                              |
| Impostors / billboards                             | E06's stretch goal; the baked form was rejected in D35 (`docs/DECISIONS.md:939-940`) |
| Terrain clipmaps, virtual texturing                | Parking lot (`docs/ROADMAP.md:416`)                                                  |
| Audio                                              | Parking lot (`docs/ROADMAP.md:418`)                                                  |
| Object sleeping in simulation                      | E24 Let It Settle, live                                                              |

New candidates. "Tier" is the capability tier the idea could run on under the project's rules; "phone" is a judgement
against the budgets above. Every row is a proposal inferred from the constraints, not a tested design.

| Candidate                                   | The one idea                                                                  | Reveal / X-ray                                                                              | Break it                                                              | Absurd number                                       | Tier, phone                                                                                   | Best explanation                                                                                                                                                                                                                                    |
| ------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shadow maps: bias                           | A shadow is a depth test against a picture taken from the light               | Observer sees the light's frustum and its depth image on a wall; Lens tints texel footprint | Bias to 0: acne. Bias high: shadows detach (peter-panning)            | "1 shadow texel covers 38 screen pixels"            | basic (E30 already draws one). Phone: fine at 1024-2048                                       | [Microsoft, common techniques](https://learn.microsoft.com/en-us/windows/win32/dxtecharts/common-techniques-to-improve-shadow-depth-maps) [v]; [LearnOpenGL](https://learnopengl.com/Advanced-Lighting/Shadows/Shadow-Mapping) [m]                  |
| Shadow cascades                             | Spend shadow texels where the camera is, in slices                            | Freeze: nested frustum slices, each with its own light box, coloured per cascade            | One cascade: blocky near shadows, or no far shadows                   | "texels per metre: 400 near, 6 far"                 | basic. 3-4 extra depth passes; watch the 150 draws                                            | [NVIDIA CSM](https://developer.download.nvidia.com/SDK/10/opengl/src/cascaded_shadow_maps/doc/cascaded_shadow_maps.pdf) [v]; [LearnOpenGL CSM](https://learnopengl.com/Guest-Articles/2021/CSM) [m]                                                 |
| Depth precision, z-fighting, reversed-Z     | The depth buffer's steps are tiny near you and huge far away                  | Lens tints by depth step size; a ruler of representable depths beside the frustum           | Near plane to 1 cm: far walls flicker                                 | "depth step at 1 km: 14 m"                          | basic for the failure; reversed-Z needs checking in three r187 on both backends               | [Depth Precision Visualized](https://developer.nvidia.com/content/depth-precision-visualized) [v]                                                                                                                                                   |
| Overdraw, draw order, early-Z               | A pixel shaded and then covered was paid for twice                            | Lens as a heat map of how many times each pixel was shaded                                  | Draw back-to-front: the heat map goes white                           | "pixels shaded: 4.2 screens"                        | basic. The count pass is additive blending; cheap                                             | [Giesen, graphics pipeline pt 7](https://fgiesen.wordpress.com/2011/07/08/a-trip-through-the-graphics-pipeline-2011-part-7/) [m]                                                                                                                    |
| Mipmapping, aliasing, moire, anisotropy     | Sample a texture at the scale it appears on screen                            | Lens tints by chosen mip (E11's ramp); a checkerboard road to the horizon                   | Mips off: the road shimmers and crawls                                | "texels under one pixel: 256"                       | basic. Trivial cost                                                                           | [WebGPU Fundamentals, textures](https://webgpufundamentals.org/webgpu/lessons/webgpu-textures.html) [m]                                                                                                                                             |
| Transparency sorting                        | Blending depends on order; depth testing does not save you                    | Exploded stack of panes with their draw order numbered                                      | Sort off: wrong colours where panes overlap                           | "pixels wrong: 31,000" (the harness can count them) | basic. Sorting by hand each frame; small N                                                    | [LearnOpenGL, Blending](https://learnopengl.com/Advanced-OpenGL/Blending) [m]; [McGuire & Bavoil WBOIT](https://jcgt.org/published/0002/02/09/) [m]                                                                                                 |
| Temporal AA and temporal upscaling          | Jitter the camera and add up frames: many samples per pixel for one           | Lens shows one raw jittered frame; a panel shows the sub-pixel jitter pattern               | History clamp off: ghost trails. Jitter off: jaggies                  | "samples per pixel: 8, drawn: 1"                    | basic in principle (history target + velocity); phone cost of two full-screen passes to check | [Yang et al. survey](https://research.nvidia.com/labs/rtr/publication/yang2020survey) [v]                                                                                                                                                           |
| SSAO                                        | Darken creases by asking the depth buffer what is nearby                      | Lens shows the AO buffer alone; sample kernel drawn at the pointer                          | Blur off: noise. Radius huge: halos                                   | "depth reads per pixel: 16"                         | basic possible; full-screen cost on a phone is the risk (compare E30's bloom at 1.9 ms)       | [LearnOpenGL, SSAO](https://learnopengl.com/Advanced-Lighting/SSAO) [m]                                                                                                                                                                             |
| Tone mapping and exposure                   | The scene's light range is far wider than the screen's                        | A live luminance histogram standing in the world with the screen's range marked             | Clamp instead of tone map: sky and lamps burn out                     | "scene range 20,000:1 into 255 steps"               | basic if half-float targets are available on the fallback (E30 uses one, and is `full`)       | [Hable, filmic operators](http://filmicworlds.com/blog/filmic-tonemapping-operators/) [m]                                                                                                                                                           |
| PBR BRDF lobes                              | A surface scatters light in a shape; roughness widens it                      | A 3D lobe drawn at the tapped point, moving with light and view                             | Drop energy conservation: rough surfaces glow                         | Weak: "energy out / in: 1.4"                        | basic. Cheap, but the low-poly palette kit has no materials to show it on                     | [LearnOpenGL, PBR theory](https://learnopengl.com/PBR/Theory) [m]; [Filament](https://google.github.io/filament/Filament.html) [m]                                                                                                                  |
| Texture compression blocks                  | The GPU stores 4×4 blocks as two colours and a few bits per texel             | Lens magnifies to the block grid and shows each block's endpoints                           | Compress a gradient or text: banding and block edges                  | "96 MB as RGBA8, 12 MB as blocks"                   | Format support varies by device; needs a hand-written encoder in the bake (D40) or a decision | [Reed, Understanding BCn](https://www.reedbeta.com/blog/understanding-bcn-texture-compression-formats/) [m]                                                                                                                                         |
| Runtime impostors                           | Far away, a picture of the object is the object                               | Observer sees cards turning to face the camera; atlas shown on a wall (as E22's)            | Impostors off: triangle count returns                                 | "triangles per tree: 2 of 1,300"                    | basic. Atlas rendered at load, which sidesteps D35's bake objection                           | [Brucks, octahedral impostors](https://shaderbits.com/blog/octahedral-impostors) [m]                                                                                                                                                                |
| Fixed timestep and interpolation            | Simulate in fixed ticks; draw in between                                      | Ghosts at the last two ticks with the drawn pose between them; tick marks on the strip      | Step by frame time: a stack of boxes explodes, replays diverge        | "matches replay: 100%" falling, as in E50           | basic. Headless logic; the clock already exists                                               | [Fiedler, Fix Your Timestep](https://gafferongames.com/post/fix_your_timestep/) [m]                                                                                                                                                                 |
| Physics broadphase                          | Most pairs of objects are nowhere near each other                             | Lens draws only the candidate pairs as lines; sweep axis or hash cells in the observer      | Test every pair: N² on the counter                                    | "pairs tested: 3,100 of 12,497,500"                 | basic. Adjacent to E03 (grid, BVH) and planned E23; parking lot limits physics scope          | [Rada, sweep and prune](https://leanrada.com/notes/sweep-and-prune/) [m]                                                                                                                                                                            |
| Netcode: prediction and reconciliation      | Act now, let the server correct you later                                     | Three ghosts of one character: server truth, what the client predicted, what is drawn       | Prediction off: input lags by the ping. Reconcile off: rubber-banding | "felt delay: 0 ms at 200 ms ping"                   | basic. Entirely simulated in-page on the fixed clock with a seeded link                       | [Gambetta, Part II and live demo](https://gabrielgambetta.com/client-side-prediction-server-reconciliation.html) [v]                                                                                                                                |
| Netcode: interpolation and lag compensation | You see others in the past; the server rewinds to check your shot             | Observer shows each player's "now" as offset timelines; hitboxes at rewound positions       | Lag compensation off: shots that looked right miss                    | "others are drawn 100 ms in the past"               | basic                                                                                         | [Gambetta, Part III](https://gabrielgambetta.com/entity-interpolation.html) [v]; [Valve, latency compensation](https://developer.valvesoftware.com/wiki/Latency_Compensating_Methods_in_Client/Server_In-game_Protocol_Design_and_Optimization) [m] |
| Rollback                                    | Guess the other player's input, and re-simulate when you were wrong           | A timeline of frames; mispredicted frames flash and are replayed                            | Rollback off (delay-based): input lag equals ping                     | "frames re-simulated this second: 14"               | basic. Needs a deterministic sim, which D9 already requires                                   | [Fiedler, deterministic lockstep](https://gafferongames.com/post/deterministic_lockstep/) [m]                                                                                                                                                       |
| A\* and hierarchical pathfinding            | Search a small graph of regions first, then only inside the regions you cross | Lens tints every node A\* opened; the room graph (E54) drawn above the grid                 | Flat A\* across the whole map: the tint floods                        | "nodes opened: 140 of 90,000"                       | basic. `sim` already has A\*; E54 already has a room graph                                    | [Red Blob Games, A\*](https://www.redblobgames.com/pathfinding/a-star/introduction.html) [m]                                                                                                                                                        |
| Navmesh vs grid                             | Walkable space as a few polygons instead of many cells                        | Polygons outlined under the Lens; the funnel (string-pulling) drawn along a path            | Grid path: staircase routes and many more nodes                       | "nodes: 40 polygons for 90,000 cells"               | basic. Generating a navmesh by hand is the hard part                                          | [Amit Patel, map representations](http://theory.stanford.edu/~amitp/GameProgramming/MapRepresentations.html) [m]                                                                                                                                    |
| Behaviour trees, utility AI                 | A character's choice is a tree walked every tick                              | Tap a character: its tree floats above it, the live branch lit                              | Remove priorities or cooldowns: characters dither between tasks       | Weak: "decisions changed per second"                | basic. DOM labels are for tens, not thousands (D14)                                           | [Simpson, behavior trees](https://www.gamedeveloper.com/programming/behavior-trees-for-ai-how-they-work) [m]                                                                                                                                        |
| Object pooling, GC hitches                  | Garbage made every frame is paid for in one long frame later                  | E13's flags and seismograph; a counter of objects created per frame                         | Allocate per frame: flags return                                      | "allocated per frame: 0 bytes" vs megabytes         | basic. GC timing is not deterministic, so captures can assert counts only                     | [Nystrom, Object Pool](https://gameprogrammingpatterns.com/object-pool.html) [m]                                                                                                                                                                    |
| Frame pacing, input latency                 | Even frame times matter more than the average                                 | A scrolling object with a ruler; the strip shows the same average with uneven frames        | Jitter the pacing: visible judder at "60 fps"                         | "average 16.7 ms; worst gap 33 ms"                  | basic. True touch-to-photon latency cannot be measured in a browser; it can be simulated      | [Ladavac, The Elusive Frame Timing](https://medium.com/@alen.ladavac/the-elusive-frame-timing-168f899aec92) [m]                                                                                                                                     |
| Floating origin                             | 32-bit floats run out of precision far from zero, so move zero                | Lens shows the float grid: the spacing of representable positions around you                | Origin fixed at 0: at 300 km the town shakes apart                    | "smallest step here: 3 cm"                          | basic. The project already hit this (D29) and has an origin frame                             | [Forsyth, A matter of precision](https://tomforsyth1000.github.io/blog.wiki.html) [m]                                                                                                                                                               |
| Terrain CDLOD and geomorphing               | Morph vertices between detail levels so the terrain never pops                | Wireframe Lens: grid rings by level, morph zones hatched                                    | Morph off: pops and cracks at ring edges                              | "triangles: 40,000 for 64 km²"                      | basic (vertex shader). Parking-lot topic: needs a decision                                    | [CDLOD implementation](https://github.com/tschie/terrain-cdlod) [v]; [Hoppe, clipmaps, GPU Gems 2](https://developer.nvidia.com/gpugems/gpugems2/part-i-geometric-complexity/chapter-2-terrain-rendering-using-gpu-based-geometry) [m]              |
| Hydraulic erosion                           | Rain carries soil downhill; run it a million times                            | Droplet paths drawn as lines; a sediment map under the Lens                                 | Erosion off: E51's raw noise hills                                    | "droplets: 400,000"                                 | basic if run in workers and sliced; compute on `full`                                         | [Beyer thesis](https://www.firespark.de/resources/downloads/implementation%20of%20a%20methode%20for%20hydraulic%20erosion.pdf) [m]                                                                                                                  |
| Marching cubes, dual contouring             | Turn a density field into a smooth surface, cell by cell                      | Lens cuts the hill (as E57) and shows each cell's corner signs and its case                 | Vertex interpolation off: faceted terraces; or back to blocks         | "cases used: 61 of 256"                             | basic. Meshing in workers as E52 does                                                         | [Bourke, Polygonising a scalar field](https://paulbourke.net/geometry/polygonise/) [m]; [Boris the Brave, dual contouring](https://www.boristhebrave.com/2018/04/15/dual-contouring-tutorial/) [m]                                                  |
| Poisson-disk scattering                     | Random, but never too close                                                   | Lens draws each object's exclusion disc and the background grid                             | Plain random: clumps and overlaps                                     | "overlapping pairs: 0 of 20,000"                    | basic. Cheap, headless, tested on counts                                                      | [Bridson 2007](https://www.cs.ubc.ca/~rbridson/docs/bridson-siggraph07-poissondisk.pdf) [m]                                                                                                                                                         |
| L-systems                                   | A plant is a short string rewritten a few times                               | The string scrolls on a wall; the segment being drawn is lit                                | One fewer iteration: a twig. No randomness: identical trees           | "segments: 80,000 from 40 characters"               | basic. Would give the kit the tree it lacks                                                   | [The Algorithmic Beauty of Plants](http://algorithmicbotany.org/papers/#abop) [m]                                                                                                                                                                   |
| SDF raymarching                             | Step along the ray by the distance to the nearest surface                     | Lens as a heat map of steps per pixel; one ray's circles drawn in the world                 | Fixed small steps: step count explodes, or thin objects vanish        | "steps per pixel: 14"                               | basic. Full-screen fragment cost; the governor would act                                      | [Quilez, raymarching distance fields](https://iquilezles.org/articles/raymarchingdf/) [m]                                                                                                                                                           |
| Audio voices and virtualization             | Only the loudest few sounds are really played                                 | Every emitter a ring, solid if playing, wire if virtual; a mixer strip                      | No voice limit: hundreds of sources, crackle and CPU                  | "voices playing: 16 of 400"                         | Web Audio is a browser API, no dependency; needs a user gesture; parking-lot topic            | [MDN PannerNode](https://developer.mozilla.org/en-US/docs/Web/API/PannerNode) [m]                                                                                                                                                                   |
| Save as delta                               | Save what the player changed, not the world                                   | Dig in E52, then see the save file as a strip of bytes; changed blocks highlighted          | Save the whole world: megabytes                                       | "save: 312 bytes for 2,000,000 blocks"              | basic. Builds on E50 (world from a seed) and E52 (edits)                                      | [Fiedler, snapshot compression](https://gafferongames.com/post/snapshot_compression/) [m] (network deltas; no canonical piece on world saves was found)                                                                                             |
| ECS and data-oriented layout                | Keep the data the loop touches packed together                                | A memory strip showing which bytes one update touches                                       | Array of objects: the strip is scattered                              | Milliseconds only                                   | basic. The number is a time, which tests may not assert; weak "in the scene"                  | [Nystrom, Data Locality](https://gameprogrammingpatterns.com/data-locality.html) [m]                                                                                                                                                                |

Notes on the table:

- Shadows are the best-prepared: E30 already has a hand-written depth pass from the sun read with four `textureLoad`
  comparisons, and D23 names "a real shadow technique" as its reopen condition.
- For depth precision, the lesson's failure (z-fighting with a tiny near plane) is renderer-independent, but the fix
  (reversed-Z with a float depth buffer) is a renderer configuration. Whether three r187 exposes it on both backends
  must be checked in `node_modules/three` (hard rule 3); WebGL 2 needs a clip-control extension for the full benefit.
  This may be a "stop and ask" case.
- Netcode, fixed timestep, pathfinding, Poisson disks, save-as-delta and L-systems are all headless-first, which is the
  project's cheapest and best-tested ring (`docs/TOOLING.md:489-493`).
- Weak fits by the project's own test (a number that is a count, not a time, and a lesson that is in the world): PBR
  lobes, ECS layout, behaviour trees, frame pacing, GC hitches.

### Gaps

- Most reference URLs in the table are marked [m]: they are the canonical explanations as remembered, not opened this
  session. Each should be opened before it is cited in a brief.
- No three r187 API was checked for any candidate (reversed depth, MRT for velocity buffers, half-float render targets
  on the WebGL 2 backend, compressed-texture upload). The project's rule 3 requires that check in `node_modules/three`
  before design.
- Phone cost of the full-screen candidates (TAA, SSAO, tone mapping, SDF) is extrapolated from one data point, E30's
  bloom at 1.9 ms on one high-end iPhone; the second, slower reference phone does not exist yet.
- No canonical explanation was found for save files as deltas over a seeded world, for audio voice virtualization, or
  for frame-pacing lessons aimed at the web.

## B3. For the twelve strongest candidates, what do they build on and where do they belong?

### Takeaway

Eight of the twelve extend an existing wing by reusing an instrument that is already built (the freeze-and-observe
frustum, E30's passes, E11's mip ramp, E57's cut, E54's graph); the other four (fixed timestep, two netcode exhibits and
rollback folded into them) imply a new wing about simulation and multiplayer, which D17's widened scope allows.

### Cited Findings

- Existing wings and their blurbs: Foundations, Culling, Streaming, Scale ("Very large numbers of things, moving with
  purpose"), The frame ("Turn the tools on the frame itself"), Worlds ("Places made from rules instead of files"),
  Capstone — `packages/kit/src/catalogue.ts:21-33`.
- The frame wing has two live exhibits (E30, E32) and one planned (E31) — `packages/kit/src/catalogue.ts:229-256`.
- D17 allows exhibits on game techniques and design, provided they keep the five beats, a break-it switch, a number on
  screen, determinism and headless tests — `docs/DECISIONS.md:312-326`.
- Reusable instruments already in packages: plane tests and frustum corners (`core/frustum.ts`), the freeze and observer
  cameras, pass labels and the exploded frame (`core/frame-stack.ts`), the scaled-frame comparison in the Lens
  (`gfx/scaled-frame.ts`), the depth pyramid (`gfx/depth-pyramid.tsl.ts`), the flow field and A\* (`sim`), the dungeon
  graph (`core/dungeon.ts`), the voxel world and mesher (`core/voxel.ts`, `core/greedy.ts`), noise in 2D and 3D
  (`core/noise.ts`), the worker pool, the simulated transport, the hitch log and seismograph —
  `docs/ARCHITECTURE.md:64-71`, file listing of `packages/*/src`.

### Inferences

Ranking is by fit to the five beats, phone feasibility on the `basic` tier, and how much existing machinery is reused.

| #   | Candidate                                    | Builds on (prerequisite)                                                               | Wing                                             | Why it ranks                                                                                        |
| --- | -------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| 1   | Shadow maps: bias, acne, peter-panning       | E30 (its shadow pass), E02 (frustum seen from outside)                                 | The frame, or a new "Light" wing with #2 and E31 | Failure is a picture; the light's view is a ready-made observer; D23 anticipates it                 |
| 2   | Shadow cascades                              | #1, E02 (freeze shows the slices), E06 (spend detail where it shows)                   | Same as #1                                       | The cascade split is the frozen-frustum reveal again, sliced                                        |
| 3   | Depth precision and z-fighting               | E02 (near and far sliders already exist), E05 (depth as data)                          | Foundations or The frame                         | One slider breaks it; the number is startling; three API check needed for the fix                   |
| 4   | Overdraw and draw order                      | E32 (cost is pixels), E30 (per-pass time), E01 (cost per call)                         | The frame                                        | Heat-map Lens; count is pixels shaded; pairs with E32's fill-rate lesson                            |
| 5   | Mipmapping and aliasing                      | E11 (mip tint ramp, the wall of photographs)                                           | The frame (or Streaming, beside E11)             | Cheapest to build; shimmer is unmistakable on a phone                                               |
| 6   | Transparency sorting                         | E32 (blended sheets), E53 (same-pixels comparison in captures)                         | The frame                                        | "Pixels wrong" is countable by the existing harness                                                 |
| 7   | Temporal AA and upscaling                    | E32 (scaled frame, governor), E30 (passes), E05 (last frame's data has consequences)   | The frame                                        | Ghosting mirrors E05's "one frame out of date" lesson; highest phone risk of the twelve             |
| 8   | Fixed timestep and interpolation             | E24 (a tested simulation), the kit's time controls (pause, ¼×, single step)            | New wing: Simulation / Play                      | The clock exists; "matches replay %" reuses E50's device; teaches the rule the project itself obeys |
| 9   | Netcode: prediction and reconciliation       | #8, E12 (simulated latency sliders), E41 (a playable slice)                            | New wing: Simulation / Play                      | Three-ghost reveal; fully headless and seeded; best external reference of any candidate             |
| 10  | Netcode: interpolation, lag comp, rollback   | #9, D9's determinism                                                                   | New wing: Simulation / Play                      | Natural second exhibit; rollback needs exactly the determinism the project enforces                 |
| 11  | Hierarchical pathfinding (A\* to room graph) | E21 (A\* as the slow path), E54 (rooms are a graph), E03 (hierarchy beats brute force) | Scale, or Worlds beside E54/E55                  | Same shape as E03's lesson; both halves already exist in `sim` and `core`                           |
| 12  | Floating origin                              | E15 (origin frame, the 300 km tear in D29), E50                                        | Worlds / Streaming, beside E15                   | The project already has the bug on record; one slider (distance from origin) breaks it              |

Runners-up, each cheap and headless: marching cubes after E57 (Worlds); save-as-delta after E50 and E52 (Worlds);
Poisson-disk scattering after E50 (Worlds); L-systems, which would also give the kit its missing tree (Worlds).

On wings:

- Candidates 1-7 would take The frame from three exhibits to ten. A split into "The frame" (cost: E30, E32, overdraw,
  TAA) and a new "Light and pixels" wing (shadows, cascades, depth, mips, transparency, E31) keeps each wing near the
  size of Culling (eight).
- Candidates 8-10 do not fit any existing blurb. They need a new wing; the catalogue's `Wing` type and `WINGS` list are
  the only places a wing is defined (`packages/kit/src/catalogue.ts:5`, `:21-33`), and exhibit numbers 60-69 and 70-79
  are unused.
- Prerequisite chains among the twelve: #1 → #2; #8 → #9 → #10; E32 → #4, #6, #7. The catalogue has no field to express
  these today (A4).

### Gaps

- Rankings are judgement, not measurement: no candidate was prototyped, and none was checked against three r187.
- Whether the human wants a multiplayer or simulation wing is a scope decision of the kind D17 records; nothing in the
  repository states a view.
- The order assumes the `basic` tier is the target for new exhibits; if a candidate turns out to need compute or the raw
  device, AGENTS.md's stop-and-ask rules apply.

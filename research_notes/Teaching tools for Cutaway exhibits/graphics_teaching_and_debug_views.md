# How real-time graphics and engine techniques are taught and visualized (survey for Cutaway)

Researched 2 December 2026. Read this first, because it changes how much weight each line can bear:

- The session's network allowed web search and `github.com` only. Direct fetches of `dev.epicgames.com`,
  `docs.unity3d.com`, `docs.godotengine.org`, `cesium.com`, `caniuse.com` and `www.redblobgames.com` all failed (host
  not allowed). Those sources were reached only through search-result summaries.
- Every finding carries a tag. **[V]** = seen this session (a fetched page, or a search summary quoting the page).
  **[R]** = recalled from the researcher's own knowledge (cutoff mid-2026); the URL is where the claim lives but it was
  not opened this session, so treat names, colours and version numbers as "check before relying on it".
- No finding is invented. Where a colour legend or number could not be confirmed it is in Gaps, not in Findings.

## 1. Which interactive or visual resources teach graphics and engine techniques well, and how?

### Takeaway

The strongest resources share three moves: the diagram is the live algorithm (not a picture of it), the learner changes
one parameter and watches one thing respond, and the failure is shown before the fix. Almost all of them teach _shading,
math or 2D algorithms_; almost none teach _engine-scale_ techniques (culling, streaming, LOD, GPU-driven rendering)
interactively, and the ones that do are frame breakdowns of shipped games, which are static.

### Cited Findings

#### Interactive articles (the learner manipulates the algorithm)

- **Red Blob Games (Amit Patel).** [V] The site describes itself as "interactive visual explanations of math and
  algorithms, using motivating examples from computer games". [V] Patel experimented with interactive diagrams from the
  early 2000s, settled on his current style around 2007, and started the site in late 2011 to explore what Bret Victor
  called "explorable explanations". — [Red Blob Games](https://www.redblobgames.com);
  [Ten years of Red Blob Games](https://simblob.blogspot.com/2022/03/ten-years-of-red-blob-games.html)
- [V] A search summary attributes to Patel the position that "the explorable is not the explanation": a sandbox alone
  does not teach without guidance; and his A\* introduction is cited by Nicky Case as the example of synchronising text
  with the diagram (hover a word, the diagram highlights). The exact page for the first quote was not opened. —
  [Nicky Case, Explorable Explanations: 4 more design patterns](https://blog.ncase.me/explorable-explanations-4-more-design-patterns/);
  [Patel, notes for an education class](https://redblobgames.com/x/2306-educ432)
- [R] Format details: each page is prose interleaved with small 2D SVG/canvas diagrams; the same diagram recurs with one
  more layer each time (grid, then frontier, then came-from arrows, then cost numbers); the learner drags the
  start/goal, paints walls, scrubs a step slider. Coverage: hex grids, A\*/Dijkstra/BFS, flow-field ("Dijkstra map")
  pathfinding for tower defence, noise and terrain from noise (octave sliders, elevation/moisture biome table), polygon
  map generation, mapgen4, 2D visibility, line drawing. Everything is top-down 2D; nothing addresses cost, frame time,
  or 3D. — [A\* introduction](https://www.redblobgames.com/pathfinding/a-star/introduction.html);
  [Flow field pathfinding for tower defense](https://www.redblobgames.com/pathfinding/tower-defense/);
  [Making maps with noise](https://www.redblobgames.com/maps/terrain-from-noise/);
  [Hexagonal grids](https://www.redblobgames.com/grids/hexagons/)
- **Bartosz Ciechanowski** (not in the brief's list, but the reference point for 3D explainers). [R] Long single-page
  essays where nearly every paragraph has a draggable 3D WebGL figure with one slider; "Lights and Shadows", "Cameras
  and Lenses", "Color Spaces", "Curves and Surfaces". Physics and optics rather than engine techniques; no code. —
  [ciechanow.ski archives](https://ciechanow.ski/archives/)
- **Nicky Case's explorable-explanation design patterns.** [V] Posts listing patterns for explorables ("How I make an
  explorable explanation", "I do and I understand", "4 more design patterns") exist and cite Patel. —
  [How I make an explorable explanation](https://blog.ncase.me/how-i-make-an-explorable-explanation/)
- **The Book of Shaders (Patricio Gonzalez Vivo, Jen Lowe).** [R] Free web book on fragment shaders: every listing is a
  live editable GLSL editor with the canvas beside it; chapters go shaping functions, colour, shapes, matrices,
  patterns, random, noise, cellular noise, fBm; later chapters are unwritten stubs. The learner edits a number in the
  code and the image changes. Strong for noise/octaves (maps to E51); 2D only; says nothing about performance. —
  [The Book of Shaders](https://thebookofshaders.com/)
- **Inigo Quilez's articles and Shadertoy.** [R] ~150 short articles (SDF primitives, smooth minimum, fBm, domain
  warping, soft shadows from distance fields) with static figures and formulae, each paired with a live Shadertoy whose
  source is editable in the browser. Expert-density: the derivation is given, the pedagogy is left to the reader.
  Shadertoy itself is the largest corpus of runnable shader examples but is a gallery, not a lesson. —
  [iquilezles.org articles](https://iquilezles.org/articles/); [Shadertoy](https://www.shadertoy.com/)
- **WebGPU Fundamentals / WebGL Fundamentals (Gregg Tavares).** [R] Text tutorials "from basic principles" with every
  example runnable inline and editable in a pop-out editor, plus bespoke interactive diagrams (how the vertex and
  fragment stages connect, mip level selection, matrix stack). WebGPU Fundamentals has a chapter on timing with
  `timestamp-query`, and one on compute shaders. It teaches the API, not engine techniques: no culling, LOD or streaming
  chapters. — [WebGPU Fundamentals](https://webgpufundamentals.org/);
  [WebGPU timing performance](https://webgpufundamentals.org/webgpu/lessons/webgpu-timing.html);
  [WebGL Fundamentals](https://webglfundamentals.org/)
- **WebGPU Samples (W3C GPU for the Web CG).** [V] The repo's `sample/` directory has 52 samples, including
  `bundleCulling`, `clusteredShading`, `computeBoids`, `deferredRendering`, `marchingCubes`, `occlusionQuery`,
  `reversedZ`, `samplerParameters`, `shadowMapping`, `skinnedMesh`, `timestampQuery`, `bitonicSort`, `a-buffer`,
  `particles`, `wireframe`, `workloadSimulator`, `generateMipmap`. —
  [webgpu-samples/sample](https://github.com/webgpu/webgpu-samples/tree/main/sample)
- [R] Each sample is a canvas, a small lil-gui panel and the full source in tabs. `samplerParameters` (drag filter/LOD
  clamp settings and watch a mip-coloured plane), `reversedZ` (side-by-side z-fighting) and `bitonicSort` (the buffer
  drawn as an image, step by step) are the ones closest to teaching devices; the rest are API demonstrations with no
  explanation, no break-it switch and no counters. — [WebGPU Samples site](https://webgpu.github.io/webgpu-samples/)
- **Maxime Heckel.** [R] Long-form blog posts on shaders, raymarching, caustics, post-processing and (2025) WebGPU/TSL
  in React Three Fiber; each concept has an embedded live code sandbox whose output re-renders as the reader edits.
  Aimed at web developers; visual polish is itself part of the pitch. —
  [blog.maximeheckel.com](https://blog.maximeheckel.com/)
- **Shader Park.** [R] A JavaScript library and community gallery that compiles a small imperative DSL into raymarched
  SDF shaders; live editor, immediate result. It lowers the entry cost of SDFs but hides the raymarcher, so it teaches
  modelling rather than the technique. — [shaderpark.com](https://shaderpark.com/)
- **Matt DesLauriers.** [R] Creative-coding workshops (Frontend Masters "Creative Coding with Canvas & WebGL"), the
  `canvas-sketch` tool, and open workshop repositories; generative art and shader basics, exercise-driven. —
  [mattdesl.com](https://www.mattdesl.com/); [canvas-sketch](https://github.com/mattdesl/canvas-sketch)
- **The Nature of Code (Daniel Shiffman).** [R] Web book with editable p5.js sketches; the autonomous-agents chapter
  covers steering, flow fields and flocking after Craig Reynolds. 2D, small agent counts. —
  [natureofcode.com](https://natureofcode.com/); [Reynolds, Steering Behaviors](https://www.red3d.com/cwr/steer/)
- **0 FPS, "Meshing in a Minecraft Game" (Mikola Lysenko, 2012).** [R] The standard reference for culled versus greedy
  voxel meshing, with an embedded WebGL demo that switches mesher and shows the quad count and wireframe. The closest
  existing thing to E52/E53. — [0fps.net](https://0fps.net/2012/06/30/meshing-in-a-minecraft-game/)
- **Gabriel Gambetta, "Fast-Paced Multiplayer".** [R] Four articles ending in a live demo: two client views and the
  server view side by side, with sliders for lag and update rate and checkboxes for prediction, reconciliation and
  interpolation. The checkboxes are break-it switches. —
  [Live demo](https://www.gabrielgambetta.com/client-side-prediction-live-demo.html)
- **Jasper St. Pierre, "Deconstructing the water effect in Super Mario Sunshine" and noclip.website.** [R] The blog post
  rebuilds the effect in embedded WebGL canvases, one stage per figure, so each paragraph has the running intermediate
  result. noclip.website loads whole levels from dozens of games in the browser as a free-fly museum; it shows content,
  not technique (no debug views aimed at learners). —
  [Blog post, 2018](https://blog.mecheye.net/2018/03/deconstructing-the-water-effect-in-super-mario-sunshine/);
  [noclip.website](https://noclip.website/)

#### Text tutorials with static figures

- **Learn OpenGL (Joey de Vries).** [R] The default first course: prose, diagrams, complete C++ listings. Its shadow
  chapter names and pictures the failure modes (shadow acne, peter-panning, over-sampling) before each fix; it has guest
  articles on cascaded shadow maps and frustum culling. No interactivity. —
  [Shadow mapping](https://learnopengl.com/Advanced-Lighting/Shadows/Shadow-Mapping);
  [Frustum culling guest article](https://learnopengl.com/Guest-Articles/2021/Scene/Frustum-Culling);
  [CSM guest article](https://learnopengl.com/Guest-Articles/2021/CSM)
- [V] Community roadmaps describe Learn OpenGL as engineering-focused and point to other texts for topics it does not
  cover. —
  [r/GraphicsProgramming wiki mirror, start here](https://cody-duncan.github.io/r-graphicsprogramming-wiki/start_here.html);
  [j-2k/GraphicsProgrammingRoadmap](https://www.github.com/j-2k/GraphicsProgrammingRoadmap)
- **Scratchapixel.** [R] First-principles lessons (rasterisation, ray tracing, shading mathematics) with derivations and
  C++; static figures; strongest on "why the maths is this", weakest on real-time practice. —
  [scratchapixel.com](https://www.scratchapixel.com/)
- **Catlike Coding (Jasper Flick).** [R] Unity tutorials in long illustrated pages with short looping clips; the Custom
  SRP series walks through draw calls, SRP batching, GPU instancing, LOD groups with cross-fade, and shows the Unity
  Frame Debugger as the evidence at each step. Unity-bound, but the best prose treatment of the E01/E06 topics. —
  [Custom SRP: Draw Calls](https://catlikecoding.com/unity/tutorials/custom-srp/draw-calls/)
- **Fabian Giesen, "A Trip Through the Graphics Pipeline 2011".** [R] Thirteen text-only posts from the API call down to
  the hardware. No figures at all; widely recommended as the "what really happens" text. —
  [Index](https://fgiesen.wordpress.com/2011/07/09/a-trip-through-the-graphics-pipeline-2011-index/)
- **Google Filament documentation (Romain Guy, Mathias Agopian).** [R] "Physically Based Rendering in Filament" derives
  the material model with plotted BRDF terms; the Materials Guide teaches each parameter with a rendered row of spheres
  sweeping it 0 to 1. The parameter-sweep strip is the idea to borrow. —
  [Filament PBR](https://google.github.io/filament/Filament.html);
  [Materials guide](https://google.github.io/filament/Materials.html)
- **Alan Zucconi; Ronja's tutorials.** [R] Illustrated Unity shader and maths tutorials (Zucconi: inverse kinematics,
  volumetric rendering, the maths of game dev; Ronja: a stepwise shader curriculum from unlit to SDFs to post effects).
  Animated GIFs, not interactive. — [alanzucconi.com/tutorials](https://www.alanzucconi.com/tutorials/);
  [ronja-tutorials.com](https://www.ronja-tutorials.com/)
- **Jacco Bikker, "How to build a BVH".** [R] Nine-part text series building a BVH from scratch with timings quoted at
  each step (before/after numbers are the narrative). —
  [Part 1](https://jacco.ompf2.com/2022/04/13/how-to-build-a-bvh-part-1-basics/)
- **Glenn Fiedler, "Fix Your Timestep!".** [R] Canonical fixed-timestep text; code only, no demo. —
  [gafferongames.com](https://gafferongames.com/post/fix_your_timestep/)

#### Frame breakdowns of shipped games

- **Adrian Courrèges' graphics studies.** [V] The GTA V study (2 November 2015) is in three parts: Dissecting a Frame,
  LOD and Reflections, Post-Effects. It follows one frame (Michael beside his car, Los Santos behind), notes the
  deferred pipeline with HDR targets and that each draw writes to 5 render targets at once. —
  [GTA V Graphics Study](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study/);
  [Part 2](https://adriancourreges.com/blog/2015/11/02/gta-v-graphics-study-part-2)
- [R] Presentation devices in those posts: each pass shown as an image, hover or slider to compare before/after, and
  animated GIFs of the buffer filling draw by draw; captured with RenderDoc. Also Deus Ex: Human Revolution (2015) and
  DOOM 2016. —
  [Deus Ex: HR study](https://www.adriancourreges.com/blog/2015/03/10/deus-ex-human-revolution-graphics-study/);
  [DOOM 2016 study](https://www.adriancourreges.com/blog/2016/09/09/doom-2016-graphics-study/)
- **Kostas Anagnostou, "How Unreal Renders a Frame" (2017).** [R] The same form applied to an engine: a RenderDoc
  capture walked pass by pass (particle simulation, Z-prepass, occlusion queries, Hi-Z, shadow maps, light grid, base
  pass, and so on). Static screenshots. —
  [interplayoflight.wordpress.com](https://interplayoflight.wordpress.com/2017/10/25/how-unreal-renders-a-frame/)
- **Nanite and Lumen at SIGGRAPH.** [R] Brian Karis, "Nanite: A Deep Dive" (Advances in Real-Time Rendering 2021) and
  Daniel Wright, "Lumen" (2022). The slides lean on the engine's own visualisations: clusters in random colours, the
  cluster-group DAG, and the triangle view. These images are how most people learned what a meshlet hierarchy is. —
  [Advances 2021](https://advances.realtimerendering.com/s2021/index.html);
  [Advances 2022](https://advances.realtimerendering.com/s2022/index.html)

#### Video

- **Sebastian Lague, Coding Adventures.** [R] 20 to 50 minute videos that narrate building one thing (marching cubes,
  hydraulic erosion, boids, fluid simulation, ray tracing, planets) including the wrong turns; each bug is shown on
  screen as the picture it produced. Custom in-engine visualisations, source released. The viewer watches; nothing to
  touch. — [YouTube channel](https://www.youtube.com/@SebastianLague)
- **Acerola.** [R] Fast, comedic video essays on rendering techniques and post-processing with on-screen split
  comparisons and frequent "here is how a real game did it" analyses. —
  [YouTube channel](https://www.youtube.com/@Acerola_t)
- **SimonDev.** [R] Short explainers by an ex-AAA graphics programmer about engine-scale topics (culling history,
  clouds, LOD, spatial partitioning), with small three.js scenes built for the video. The nearest video equivalent to
  Cutaway's subject list. — [YouTube channel](https://www.youtube.com/@simondev758)
- **Freya Holmér.** [R] Animated maths videos ("The Beauty of Bézier Curves", "The Continuity of Splines"), a long
  "Shaders for Game Devs" stream series, and Shapes, a Unity vector-drawing library made so that debug and explanatory
  drawing looks good. Her animations are made in the engine with that library. —
  [YouTube channel](https://www.youtube.com/@Acegikmo); [Shapes](https://acegikmo.com/shapes/)
- **Ben Cloward.** [R] Hundreds of short shader-graph tutorials, each built twice, in Unreal's material editor and
  Unity's Shader Graph, so the concept is separated from the tool. —
  [YouTube channel](https://www.youtube.com/@BenCloward)
- **three.js Journey (Bruno Simon).** [R] Paid video course (three.js, shaders, React Three Fiber, later TSL/WebGPU
  material) taught by building; each lesson ends with a finished scene and a lil-gui panel for tweaking. Project-led,
  art-first; engine internals and performance are a small part. — [threejs-journey.com](https://threejs-journey.com/)
- **Cem Yuksel's University of Utah lectures.** [R] Full recorded courses (Interactive Computer Graphics; Introduction
  to Computer Graphics) on YouTube with unusually polished animated slides. —
  [Course page](https://graphics.cs.utah.edu/courses/cs6610/spring2021/)

### Inferences

- The effective devices, across all of the above, reduce to a short list: (1) the same picture gaining one layer at a
  time (Patel); (2) one control per figure (Ciechanowski, Filament's sphere strips); (3) the wrong result on screen
  before the fix (Learn OpenGL's acne, Lague's bugs, Gambetta's checkboxes); (4) a second viewpoint on the same data
  (Gambetta's client/server panes, Courrèges' buffers); (5) a number beside the picture (0 FPS's quad count, Bikker's
  timings).
- Weaknesses recur too: video cannot be touched; shader resources stop at the pixel and never reach the frame, the CPU
  or memory; frame breakdowns are frozen and belong to one game; API tutorials teach calls, not why an engine is shaped
  the way it is; and nearly everything interactive is 2D and desktop-first (hover, drag with a mouse, code editors).
- No listed resource combines a live 3D scene, a cost counter and an off switch for an engine-scale technique. The
  nearest neighbours are single pages: 0 FPS's mesher demo, Gambetta's netcode demo, `webgpu-samples` `reversedZ` and
  `samplerParameters`.

#### Implications for Cutaway

- The five-beat structure already matches what works; the beat with the least precedent, and therefore the most
  distinctive, is Break it with a live cost number. Keep it non-negotiable.
- Borrow Patel's layering inside the lesson engine: each caption step should add one overlay to the same view rather
  than swap views.
- Borrow Filament's parameter strip for Play: where a slider is hard to read on a phone, show three or five frozen
  copies of the scene at fixed values.
- Borrow Gambetta's layout for any exhibit with two truths (observer and player, CPU path and GPU path): two panes on
  desktop, picture-in-picture on phones, which EXHIBITS.md already specifies.
- Avoid code editors as the interaction; every strong code-editor resource is desktop-bound. Cutaway's "one thumb" rule
  is a real differentiator, not a constraint to apologise for.
- Link out rather than re-explain: each exhibit's notes can name the best prose source (for example Learn OpenGL for
  frustum culling, 0 FPS for greedy meshing, Red Blob for flow fields), since Cutaway caps itself at five captions.

### Gaps

- No author statement of teaching philosophy was retrieved for Lague, Acerola, SimonDev, Holmér, Cloward, Simon, Heckel,
  Zucconi, Ronja, Tavares or de Vries; the characterisations above are the researcher's reading of the work.
- `www.redblobgames.com` could not be fetched, so Patel's own "how I make these" pages were not read; the quote "the
  explorable is not the explanation" needs its source page confirmed.
- Audience sizes (subscribers, traffic) were not collected, so "strongest" here means most cited in roadmaps and by
  practitioners, not most viewed.

## 2. What debug view modes do engines offer, and what colour conventions do they use?

### Takeaway

Engines converge on a small vocabulary: a green-to-red(-to-white) cost ramp, additive brightness for overdraw, a random
colour per partition (cluster, tile, instance), red-green-blue-yellow for ordered slices, and freeze-then-fly-out for
visibility. There is no cross-engine standard for LOD or mip colours, and one Unreal convention (green box = occluded)
is the opposite of Cutaway's.

### Cited Findings

#### Unreal Engine

- [V] Shader Complexity shows the cost of the shaders computed per pixel, "green being the lowest, and red and white
  being the highest (most expensive)" (Intel's guide for 4.19); Epic's UE3-era page gives the same scale (red very
  expensive, green very cheap) and says the colours can be changed in `BaseEngine.ini`. —
  [Intel, UE4 Optimization Tutorial part 4](https://www.intel.com/content/www/us/en/develop/articles/unreal-engine-4-optimization-tutorial-part-4.html);
  [UDK View Modes](https://docs.unrealengine.com/udk/Three/ViewModes.html)
- [V] A forum reply (anecdotal) notes that Shader Complexity colours the pixel shader's static instruction count, not
  measured time, and on translucent pixels shows accumulated layers. —
  [Unreal forum thread](https://forums.unrealengine.com/t/issue-with-foliage-shader-complexity/456129)
- [R] The on-screen legend is a horizontal bar labelled from "Good" through "Bad" to "Extremely bad": green, then red,
  then pink, then white; the same mode has a "Shader Complexity & Quads" and a "Quad Overdraw" variant that count how
  many times each 2x2 pixel quad is shaded, which exposes thin and tiny triangles. —
  [Viewport modes in Unreal Engine](https://dev.epicgames.com/documentation/en-us/unreal-engine/viewport-modes-in-unreal-engine)
- [V] LOD Coloration "displays the current LOD index of a primitive"; colours come from `LODColorationColors`, whose
  documented entries begin white, red, then a purple (R 0.5, B 0.5). An Epic bug report (UE-40196) says the comments
  describing those colours in `BaseEngine.ini` are wrong, so the legend is not reliable across versions. —
  [Viewport modes](https://dev.epicgames.com/documentation/unreal-engine/viewport-modes-in-unreal-engine);
  [UE-40196](https://issues.unrealengine.com/issue/UE-40196);
  [LODColorationColors cvar wiki](https://indxzero.github.io/ue544cvarwiki/articles/lodcolorationcolors)
- [R] Lightmap Density: a texel grid drawn on every surface, blue where density is below ideal, green at ideal, red
  above. Stationary Light Overlap: green to red as overlapping stationary lights approach the limit of four. —
  [Viewport modes](https://dev.epicgames.com/documentation/en-us/unreal-engine/viewport-modes-in-unreal-engine)
- [V] Texture-streaming view modes exist ("Required Texture Resolution" shows the relation between the streamed and the
  required resolution; "Material Texture Scale Accuracy"); a black-and-white checkerboard marks surfaces where the build
  could not generate the debug shader. —
  [Building texture streaming data](https://dev.epicgames.com/documentation/en-us/unreal-engine/building-texture-streaming-data-in-unreal-engine)
- [V] Nanite: Epic's docs say "you can use various Nanite visualization modes to inspect the Nanite pipeline"; Overdraw
  is "the most effective way to find issues of overdraw" and "brighter areas indicate more overdraw"; the Triangles and
  Clusters views are used in the docs to compare meshes. A third-party article gives Mask as green = Nanite, red =
  non-Nanite, and the menu path View Modes > Nanite Visualization. —
  [Working with Nanite-enabled content](https://dev.epicgames.com/documentation/en-us/unreal-engine/working-with-naniteenabled-content);
  [Nanite virtualized geometry](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-virtualized-geometry-in-unreal-engine);
  [third-party article](https://medium.com/@sarah.hyperdense/understanding-nanite-when-to-use-it-and-when-to-skip-it-b7fcfadc3058)
- [R] The Nanite menu also offers Overview (a tiled contact sheet of several modes at once), Primitives, Instances,
  Material ID and others; Triangles, Clusters, Primitives and Instances all use the same device, a hashed pseudo-random
  flat colour per element, so the clusters visibly re-tile as the camera moves. Virtual Shadow Maps have a similar
  submenu (cached pages and others). —
  [Nanite virtualized geometry](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-virtualized-geometry-in-unreal-engine)
- [V] `FreezeRendering` freezes the visibility state so that you can "freely move around within the Level viewport and
  inspect occlusion results". `r.VisualizeOccludedPrimitives 1` draws "a green bounding box around the actors that are
  occluded", and community sources say it works only in the editor viewport, not in Play-in-Editor or standalone. —
  [Visibility and occlusion culling](https://dev.epicgames.com/documentation/en-us/unreal-engine/visibility-and-occlusion-culling-in-unreal-engine);
  [forum thread](https://forums.unrealengine.com/t/occlusion-culling-doesnt-work/365087);
  [console command notes](https://polysphere-studio.gitbook.io/master-console-commands/occlusion-culling)
- [V] Forum users discuss occlusion culling's one-frame lag as a recurring confusion. —
  [Occlusion culling one frame lag](https://forums.unrealengine.com/t/occlusion-culling-one-frame-lag/324652)

#### Unity

- [V] Frame Debugger (Window > Analysis > Frame Debugger) lists the frame's draw events for stepping, shows each batch
  with its shader, textures and settings, and since Unity 5.6 states why a new batch was started (for example "Objects
  have different MaterialPropertyBlock set", different reflection probes, different forward lights). With the SRP
  Batcher it gives the reason a draw was not batched with the previous one. —
  [Unity blog, 5.6](https://blog.unity.com/en/technology/how-to-see-why-your-draw-calls-are-not-batched-in-5-6);
  [Troubleshoot the SRP Batcher](https://docs.unity3d.com/Manual/SRPBatcher-Profile.html)
- [V] A forum user notes the Frame Debugger groups events, so one listed batch can be hundreds of real draw calls in an
  external capture. —
  [Unity Discussions](https://discussions.unity.com/t/srp-batching-not-occuring-on-ios-metal-frame-capture/924610)
- [V] Rendering Debugger (URP/HDRP) mipmap-streaming overlays: Performance, Status, Activity, Priority, Mip Count, Mip
  Ratio. Status uses diagonal stripes where a `requestedMipmapLevel` overrides streaming; yellow marks a texture that
  cannot stream or belongs to terrain. There is a debug-opacity setting. In Unity 6 the Scene view also has a Texture
  Streaming draw mode. —
  [URP Rendering Debugger reference](https://docs.unity3d.com/Manual/urp/features/rendering-debugger-reference.html);
  [Analyze mipmap streaming](https://docs.unity3d.com/Manual/TextureStreaming-analyze.html)
- [R] The older built-in "Mipmaps" Scene view tints by texel-to-pixel ratio: original colour = ideal, red = the texture
  is larger than needed at this distance, blue = it could be larger. The Scene view "Overdraw" mode draws everything as
  translucent additive silhouettes so stacked surfaces brighten. —
  [Scene view draw modes](https://docs.unity3d.com/Manual/ViewModes.html)

#### Godot 4

- [V] `Viewport.DebugDraw` has 29 values (0 to 28) on the master branch: Disabled, Unshaded, Lighting, Overdraw,
  Wireframe, Normal Buffer, VoxelGI Albedo/Lighting/Emission, Shadow Atlas, Directional Shadow Atlas, Scene Luminance,
  SSAO, SSIL, PSSM Splits, Decal Atlas, SDFGI, SDFGI Probes, GI Buffer, Disable LOD, Cluster Omni Lights, Cluster Spot
  Lights, Cluster Decals, Cluster Reflection Probes, Occluders, Motion Vectors, Internal Buffer, Cluster Area Lights,
  Area Light Atlas. — [Viewport.xml](https://github.com/godotengine/godot/blob/master/doc/classes/Viewport.xml)
- [V] Overdraw: "Objects are displayed semi-transparent with additive blending"; brighter means more overdraw. PSSM
  Splits: each directional shadow split gets a colour, "red, green, blue, and yellow", nearest to farthest. Occluders
  "Draws the buffer used for occlusion culling" (a low-resolution depth buffer rasterised on the CPU). Motion Vectors
  draws "vector lines over the viewport". Atlases are drawn in the viewport's upper-left quadrant. SDFGI Probes: click a
  probe for occlusion dots, white unoccluded, red fully occluded. —
  [Viewport.xml](https://github.com/godotengine/godot/blob/master/doc/classes/Viewport.xml);
  [Godot occlusion culling](https://docs.godotengine.org/en/4.5/tutorials/3d/occlusion_culling.html)
- [V] Notably "Disable LOD" is a debug mode that is a break-it switch: it "draws all objects at their highest
  polycount". Godot has no LOD-level coloration mode in this list. —
  [Viewport.xml](https://github.com/godotengine/godot/blob/master/doc/classes/Viewport.xml)

#### Cesium (3D Tiles)

- [V] The 3D Tiles Inspector has checkboxes for Freeze Frame, Bounding Volumes, Content Volumes, Request Volumes,
  Colorize, and a Geometric Error Scale slider (default 1.0). `debugFreezeFrame` limits rendering to the previous
  frame's tiles so you can "zoom out and see what was rendered". The tile bounding volume is white if the tile has a
  content bounding volume or is empty, red otherwise; content volumes are blue. `debugColorizeTiles` assigns a random
  colour per tile. `debugShowGeometricError` draws a label with each tile's geometric error; `debugShowMemoryUsage`
  labels memory per tile. —
  [Cesium3DTilesInspectorViewModel](https://cesium.com/learn/cesiumjs/ref-doc/Cesium3DTilesInspectorViewModel.html);
  [Cesium3DTileset](https://cesium.com/docs/cesiumjs-ref-doc/Cesium3DTileset.html)
- [V] The 3D Tiles specification defines geometric error as the driver of refinement: higher error means a tile is
  refined sooner. — [3D Tiles specification](https://github.com/CesiumGS/3d-tiles/blob/main/specification/README.adoc)

#### Frostbite, Decima and other studio talks

- [R] Public talks show internal views rather than document them: Ubisoft's "GPU-Driven Rendering Pipelines" (Haar and
  Aaltonen, SIGGRAPH 2015) shows cluster colouring and occlusion depth pyramids; Frostbite's "Optimizing the Graphics
  Pipeline with Compute" (Wihlidal, GDC 2016) shows per-cluster culling results; Guerrilla's "GPU-Based Procedural
  Placement in Horizon Zero Dawn" (van Muijden, GDC 2017) shows density maps as overlays. —
  [Advances 2015](https://advances.realtimerendering.com/s2015/index.html); [GDC Vault](https://www.gdcvault.com/)

### Inferences

- Conventions that are genuinely shared across engines and tools:
    - Cost heat ramp runs green (cheap) to red (expensive), with white or pink beyond red for "off the scale" (Unreal).
    - Overdraw is additive brightness (Godot, Unity, Nanite) or a heat map (RenderDoc).
    - Partition identity is a random flat colour per element (Nanite clusters/triangles/instances, Cesium Colorize).
    - Ordered slices use red, green, blue, yellow from near to far (Godot PSSM splits).
    - Mismatch views use blue = too little, red = too much, neutral or green = right (Unreal lightmap density, Unity
      Mipmaps view).
    - Visibility is taught by freezing and leaving: Unreal `FreezeRendering`, Cesium `debugFreezeFrame`.
    - Buffers are shown as picture-in-picture in a screen corner (Godot's upper-left quadrant atlases).
- Conflicts with Cutaway's shared visual language (docs/EXHIBITS.md):
    - Cutaway's LOD/mip ramp is white (finest) to deep red (coarsest). The white end agrees with Unreal (LOD 0 is
      white). The red end means "cheapest" in Cutaway but "expensive" in every cost ramp above. A viewer arriving from
      Unreal may read red LODs as a problem.
    - Unreal draws a green box around occluded objects; Cutaway uses green for drawn/accepted and orange ghosts for
      occluded. Cutaway's polarity is the more consistent one (green = kept everywhere); Unreal's is a known oddity.
    - Cutaway's hierarchy colours (green accepted, red rejected, yellow split) have no engine counterpart to clash with,
      and match traffic-light intuition.
    - Cutaway's chunk lifecycle palette is its own; no engine convention was found for streaming states beyond Unity's
      stripes-for-override and yellow-for-cannot-stream.
- Engines rarely pair colour with pattern. Unity's diagonal stripes and Unreal's checkerboard are the only patterned
  signals found, both meaning "exception: the normal legend does not apply". Cutaway's rule that colour is never the
  only signal goes beyond current practice.
- An on-canvas legend is standard in Unreal (the bar under Shader Complexity) and absent elsewhere; without it users ask
  forums what the colours mean (the UE-40196 confusion is evidence).

#### Implications for Cutaway

- Keep white = finest for LOD and mip; consider ending the ramp in a cool or dark colour rather than deep red, or label
  the ramp ends "fine" and "coarse" on the Lens, so it is not read as a cost alarm.
- Keep green = drawn. Do not copy Unreal's green-box-for-occluded.
- Use random-hash flat colours for any "these are the pieces" view (E07 meshlets, E53 quads, E04 instance buffer),
  because that is what Nanite and Cesium taught people to expect.
- Use additive brightness for any overdraw view (E32's fog load is an overdraw lesson in disguise).
- Add a "wanted versus loaded" mismatch Lens to E11 using the blue/neutral/red convention; it is the one mip view both
  Unity and Unreal ship.
- Draw a small legend bar on the Lens itself, as Unreal does; it costs little and removes the main documented source of
  confusion.
- E02's freeze-and-fly-out and E14's error labels have direct professional precedents (Unreal `FreezeRendering`, Cesium
  Freeze Frame and geometric-error labels). Say so in the lesson's last caption: "engines ship this view".
- Reserve stripes or checkerboard for "exception" states, matching Unity and Unreal, rather than for ordinary states.

### Gaps

- Engine doc hosts were unreachable, so the exact current legends were not read for: Unreal Quad Overdraw and the
  texture-streaming accuracy modes; the full UE 5.x Nanite, Lumen and Virtual Shadow Map visualisation lists; the
  colours of Unity's six mip-streaming overlays; whether Unity 6 still has the legacy Mipmaps and Overdraw draw modes.
- Unreal's LOD colours beyond the first three entries, and whether they are stable between 5.x versions, were not
  confirmed (and Epic's own bug report says the comments are unreliable).
- No public documentation of Frostbite's or Decima's debug view catalogues was found; only talk slides.
- Unreal virtual-texture visualisation modes were not researched to a citable level.

## 3. What do capture and inspection tools show, and which views teach best?

### Takeaway

Capture tools all present a frame as an ordered list of events with the render target as it stood after each one;
scrubbing that list is the single most instructive view in the field, and it is what every frame-breakdown article is
built from. Timelines teach cost; overlays (overdraw, depth pass/fail) teach waste. None of these tools runs on a phone
browser, and none explains what it shows.

### Cited Findings

- **RenderDoc.** [V] Texture-viewer overlays listed in its features page: "Wireframe, Depth pass/fail, Stencil
  pass/fail, Clipping (below black/above white points), NaN/-ve/INF highlight, quad overdraw, triangle size". Its tips
  page describes solid-colour or wireframe highlighting of the current draw and "quad overdraw as a heatmap". Selecting
  an event in the Event Browser moves the whole UI (targets, pipeline state, mesh) to that point in the frame. —
  [RenderDoc features](https://renderdoc.org/docs/getting_started/features.html);
  [Tip 21, texture debugging overlays](https://renderdoc.org/tips/21);
  [Texture Viewer](https://renderdoc.org/docs/window/texture_viewer.html)
- [V] A third-party guide describes Highlight Drawcall as showing the selected draw's extent and Quad Overdraw (Pass) as
  accumulated overdraw up to the selected draw. — [Kodi wiki](https://kodi.wiki/view/Debugging_via_Renderdoc)
- [R] RenderDoc also has a Mesh Viewer (the draw's vertices before and after the vertex shader, with the camera frustum
  drawn as a wire box, which is an observer view of one draw), Pixel History (every draw that touched a pixel and
  whether each passed depth) and a timeline bar of the frame. — [RenderDoc docs](https://renderdoc.org/docs/index.html)
- **WebGPU Inspector (Brendan Duncan).** [V] A browser devtools extension that "intercepts all WebGPU objects and
  commands"; it captures frames "including all commands, buffers, textures, and render pass results", displays textures
  at any mip level, records frames to a standalone HTML replay, allows live shader editing, and plots frame time and GPU
  object counts. Shader debugging is experimental and compute-only. Store listings disagree on the version (1.5.0 on
  Firefox Add-ons, 1.0.1 on the Chrome Web Store). — [GitHub](https://www.github.com/brendan-duncan/webgpu_inspector);
  [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/webgpu-inspector/)
- **three.js Inspector.** [V] The installed three r187 (`node_modules/three/examples/jsm/inspector`) ships an Inspector
  addon with tabs named Console, Memory, Parameters, Performance, Settings, Timeline and Viewer, plus a
  `RendererInspector` base. —
  [three.js repository, examples/jsm/inspector](https://github.com/mrdoob/three.js/tree/dev/examples/jsm/inspector)
- **Spector.js (Babylon.js team).** [R] WebGL capture: a command list for one frame with a thumbnail of the framebuffer
  after each draw, and full state per command. The thumbnail strip is the browser's nearest equivalent to RenderDoc's
  event scrubbing. WebGL only. — [spector.babylonjs.com](https://spector.babylonjs.com/)
- **Xcode Metal debugger.** [R] GPU frame capture with a draw-call navigator, attachment thumbnails per draw, a
  dependency graph of passes and resources, per-shader timing and a memory viewer; it is also the way to capture a
  WebGPU page in Safari on a tethered iPhone. —
  [Metal debugger](https://developer.apple.com/documentation/xcode/metal-debugger)
- **PIX on Windows.** [R] GPU captures (event list, pipeline state, pixel history) and timing captures (CPU and GPU
  timeline). — [PIX](https://devblogs.microsoft.com/pix/)
- **Tracy; Perfetto; Chrome DevTools Performance panel.** [R] Timeline profilers: nested zones per thread as a flame
  chart along time, a frame-time bar strip across the top where a slow frame is a tall bar you click to zoom into. Tracy
  adds GPU zones; Perfetto is what Chrome and Android tracing use. — [Tracy](https://github.com/wolfpld/tracy);
  [Perfetto](https://perfetto.dev/)
- [V] Unity's Frame Debugger (section 2) belongs in this family and adds the one thing the others lack: a sentence
  saying why a batch was broken. —
  [Unity blog](https://blog.unity.com/en/technology/how-to-see-why-your-draw-calls-are-not-batched-in-5-6)
- [V] Chrome quantises WebGPU timestamp-query results to 100 microseconds unless the "WebGPU Developer Features" flag is
  on. — [New in WebGPU 121](https://developer.chrome.com/blog/new-in-webgpu-121)

### Inferences

- Ranking by teaching power, from the evidence that authors reuse them when explaining:
    1. Draw-by-draw scrubbing with the target shown at each step (RenderDoc, Spector.js, Unity Frame Debugger). Every
       frame-breakdown article in section 1 is a narrated scrub.
    2. The frame-time strip with a clickable slow frame (Tracy and the like). It turns "hitch" into an object.
    3. Overdraw and depth pass/fail overlays. They show work that produced nothing.
    4. The mesh viewer's frustum box and pixel history. Powerful but need prior knowledge.
    5. Raw state inspectors. Reference, not teaching.
- The tools' shared weakness is that they are silent. Unity's "why this batch broke" line is the exception and is
  repeatedly cited in forum answers, which suggests that a reason attached to an event is what learners lack.
- Cutaway's E30 (explode the frame into layers with milliseconds) is a spatial version of view 1 plus view 2, and E13
  (tap a flag, replay the frame as a stacked bar) is view 2. Neither has a draw-by-draw scrub.

#### Implications for Cutaway

- Consider one exhibit, or a shared kit tool, that scrubs a frame draw by draw: a slider from 0 to N draws with the
  canvas showing the image so far. It is the most proven teaching view in the field and is absent from the catalogue. It
  also makes E01 (draw calls) concrete: with batching off the slider is 20,000 steps long.
- Give counters reasons where possible, as Unity does: not only "draw calls 3" but "3: trunks, leaves, ground".
- E13's frame strip should behave like Tracy's: the slow frame is a tall bar that can be tapped. It already does; keep
  the colour of the bar's segments identical to E30's layer colours so the two exhibits read as one instrument.
- Do not depend on browser extensions for the lesson. They are desktop-only; anything a learner must see has to be drawn
  by the exhibit.
- For the human's device passes, the practical capture routes are Xcode's Metal debugger for iPhone Safari and Chrome
  remote debugging for Android; note the 100 microsecond quantisation when reading per-pass GPU times in E30.

### Gaps

- RenderDoc's "triangle size" overlay legend was not retrieved.
- The three.js Inspector's tab contents were confirmed only by file name in r187, not by reading what each shows.
- Whether Safari's Web Inspector has any WebGPU-specific capture view in Safari 26 was not established.
- PIX and Xcode details are recalled, not verified this session.

## 4. Which techniques already have well-known interactive web explanations, and which do not?

### Takeaway

Interactive coverage is dense for 2D algorithms and per-pixel shading, thin for anything involving a camera, a budget or
time. Culling, LOD, streaming, virtual texturing, GPU-driven rendering, clustered lighting, temporal techniques and
frame pacing have talks and static articles but no widely known explorable; Cutaway's catalogue sits almost entirely in
that empty region.

### Cited Findings

Well served (a known interactive page exists):

- Pathfinding, grids, flow fields, noise, terrain and biomes from noise: Red Blob Games (2D). [R] —
  [Red Blob Games](https://www.redblobgames.com)
- Voxel culled and greedy meshing: 0 FPS's embedded demo. [R] —
  [0fps.net](https://0fps.net/2012/06/30/meshing-in-a-minecraft-game/)
- Netcode (prediction, reconciliation, interpolation): Gambetta's live demo. [R] —
  [Live demo](https://www.gabrielgambetta.com/client-side-prediction-live-demo.html)
- SDFs and raymarching: Shadertoy, iquilezles.org, Shader Park, Heckel's raymarching post. [R] —
  [iq, distance functions](https://iquilezles.org/articles/distfunctions/)
- Noise and fBm in shaders: The Book of Shaders. [R] — [thebookofshaders.com](https://thebookofshaders.com/)
- Steering and flocking: The Nature of Code; Reynolds' original pages. [R] —
  [natureofcode.com](https://natureofcode.com/)
- Wave function collapse: Oskar Stålberg's browser demo (click a cell, watch possibilities collapse) and Boris the
  Brave's explainer; the original repository's animated GIFs. [R] —
  [Stålberg's demo](https://oskarstalberg.com/game/wave/wave.html);
  [Boris the Brave, WFC explained](https://www.boristhebrave.com/2020/04/13/wave-function-collapse-explained/);
  [mxgmn/WaveFunctionCollapse](https://github.com/mxgmn/WaveFunctionCollapse)
- Mipmapping and sampler behaviour; depth precision with reversed Z; shadow mapping; deferred rendering; clustered
  shading; marching cubes; skinning; boids on compute: runnable `webgpu-samples` exist for each. [V] —
  [webgpu-samples/sample](https://github.com/webgpu/webgpu-samples/tree/main/sample)
- BVH: three-mesh-bvh's examples draw the hierarchy to a chosen depth over a live mesh. [R] —
  [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh)
- Camera frustum seen from outside: three.js's camera example renders the same scene from a second camera with a
  `CameraHelper` wire frustum. A view, not a culling lesson. [R] —
  [three.js examples, webgl_camera](https://threejs.org/examples/#webgl_camera)

Partly served (a demo exists but it is not a lesson: no failure mode, no cost, no guidance):

- Shadow mapping. [V] A search for an explorable on shadow mapping, TAA or mipmapping returned papers, course notes and
  one bare WebGL shadow demo with toggles; nothing with sliders and explanation. —
  [aw32/shadows3d](https://github.com/aw32/shadows3d)
- Shadow acne and peter-panning are explained with static images in Learn OpenGL; cascades in its guest article. [R] —
  [Learn OpenGL, shadow mapping](https://learnopengl.com/Advanced-Lighting/Shadows/Shadow-Mapping)
- Depth precision: the standard explanation is static plots. [R] —
  [Nathan Reed, Depth Precision Visualized](https://developer.nvidia.com/content/depth-precision-visualized)
- PBR/BRDF: Filament's sphere strips and many material viewers let you turn roughness and metalness; few show the BRDF
  terms separately. [R] — [Filament materials guide](https://google.github.io/filament/Materials.html)
- Marching cubes: Paul Bourke's page and Lague's video are the references; `webgpu-samples` has a running one. [R] —
  [Paul Bourke, Polygonising a scalar field](https://paulbourke.net/geometry/polygonise/)
- Erosion: Lague's video; a few browser simulations without explanation. [R] —
  [Sebastian Lague](https://www.youtube.com/@SebastianLague)
- Fixed timestep: text only. [R] — [Fix Your Timestep!](https://gafferongames.com/post/fix_your_timestep/)
- Rollback netcode: Infil's article uses embedded animated diagrams, not a live simulation. [R] —
  [Infil, netcode](https://words.infil.net/w02-netcode.html)
- TAA: [V] a TU Wien student report describes an implementation with adjustable jitter pattern and sequence length,
  delivered as a PDF. [R] The standard prose reference is static. —
  [TU Wien report](https://www.cg.tuwien.ac.at/research/publications/2023/cech-2023-taa/cech-2023-taa-Report.pdf);
  [Temporal AA and the quest for the Holy Trail](https://www.elopezr.com/temporal-aa-and-the-quest-for-the-holy-trail/)
- Clustered lighting: a sample and static primers. [R] —
  [Ángel Ortiz, A Primer on Efficient Rendering Algorithms and Clustered Shading](https://www.aortiz.me/2018/12/21/CG.html)

### Inferences

Poorly served (the researcher knows of no widely cited interactive web explanation, and the searches run this session
found none; this is absence of evidence from a limited search, not proof):

- Frustum culling as a cost lesson (counts, conservative tests), occlusion culling with a depth pyramid and its
  one-frame latency, portal culling.
- GPU-driven rendering: compute culling, compaction, indirect draws.
- LOD selection by screen-space error, hysteresis, cross-fade; hierarchical LOD; meshlets and cluster hierarchies (known
  from Nanite's slides, not from anything you can touch).
- Texture streaming and virtual texturing (feedback buffer, page table, physical cache).
- World and asset streaming, load prioritisation, memory budgets, eviction.
- Hitches: shader and pipeline compilation stalls, upload slicing, main-thread decode.
- Draw-call cost and batching (taught through Unity's Frame Debugger screenshots only).
- Dynamic resolution and temporal upscaling; TAA ghosting, jitter and history rejection.
- Deferred versus forward as a cost trade (light count, overdraw, bandwidth) rather than as a G-buffer gallery.
- Clustered lighting as a lesson (lights per cell heat map with a cost counter).
- SSAO sample kernels and blur; tone-mapping curves applied to a live HDR scene; cascaded shadow map split placement and
  texel snapping (shimmering).
- Skinned animation at scale (animation textures), IK solvers in 3D.
- Physics broadphase (sweep and prune, dynamic AABB tree), sleeping and islands.
- Navmesh generation (voxelise, regions, contours, polygons): Recast's stages are visualised only in its desktop demo.
- Fixed timestep with interpolation and the spiral of death, as something you can break.
- Frame anatomy: a live, scrubbable frame (section 3).

Other inferences:

- The split is explained by cost: a 2D algorithm fits in a diagram, while the poorly served topics need a large world, a
  camera, a clock and a counter before the technique has anything to do. That scaffolding is exactly what Cutaway's kit
  provides, which is why its catalogue lands in the gap.
- Of Cutaway's existing exhibits, those with real prior art to match are E21 (Red Blob's flow fields), E51 and E58 (Red
  Blob noise and biomes, The Book of Shaders), E52 and E53 (0 FPS), E56 (Stålberg), E20 (`computeBoids`). The rest have
  no interactive competitor known to the researcher.

#### Implications for Cutaway

- Where prior art exists, the exhibit must add what the prior art lacks: 3D, scale, a cost number and a break-it switch.
  E21 beside Red Blob is the test case: same idea, but 50,000 agents and a per-agent-search switch.
- Candidate new exhibits in neighbouring gaps, each with an obvious break-it switch and a visible failure mode, all
  feasible on the `basic` tier:
    - Shadow maps: acne, peter-panning, cascade splits coloured red/green/blue/yellow (Godot's convention), texel
      snapping on and off.
    - Depth precision: z-fighting with a far-plane slider and a reversed-Z switch (prior art: `reversedZ` sample).
    - Fixed timestep: variable versus fixed versus fixed-with-interpolation, with an induced hitch.
    - Temporal anti-aliasing: jitter, history, ghosting when rejection is off.
    - Physics broadphase: pair-test counter, brute force versus sweep-and-prune versus grid (pairs with E03 and E24).
    - Netcode on one device: Gambetta's three panes in 3D with a simulated link (the `stream` transport already
      simulates latency).
    - Virtual texturing: the feedback buffer and page table as wall panels, extending E11.
    - Deferred versus forward with a light-count slider, leading into E31.
    - A scrubbable frame (section 3).
- Shading-only topics (SDFs, raymarching, noise art, PBR parameter play) are saturated; Cutaway adds little there.

### Gaps

- The "poorly served" list is a negative finding from about two dozen searches and the researcher's knowledge; a
  targeted search per technique (and of Shadertoy, Observable and CodePen) could surface individual demos.
- Several "well served" URLs were not opened this session (all marked [R]); link rot is possible, especially for
  Stålberg's demo and older blog posts.
- No interactive web explanation of navmesh generation, virtual texturing or occlusion culling was found, but none was
  specifically searched for by name either.

## 5. What do learners most often ask for or struggle with?

### Takeaway

The standard curricula and reference books all contain the engine-scale topics (acceleration algorithms, pipeline
optimisation, resource streaming, the game loop, debugging tools), but beginner roadmaps stop at "lit, shadowed,
animated scene with post-processing" and then tell the learner to carry on alone. No survey data on learner difficulties
was found; the evidence is syllabi and roadmaps.

### Cited Findings

- [V] The r/GraphicsProgramming wiki's start page (via a mirror) sets the beginner goal as "an animated character in a
  scene with lighting, shadows, particles and basic full-screen post processing", after which "you'll know how to
  proceed forward on your own". —
  [Wiki mirror, start here](https://cody-duncan.github.io/r-graphicsprogramming-wiki/start_here.html)
- [V] Roadmaps agree on linear algebra as the first barrier ("without basic linear algebra ... you cannot even read
  rendering code") and on OpenGL-then-Vulkan/DX12 ordering; AMD's guide calls OpenGL, DirectX 11 and WebGL legacy APIs.
  — [braindetox roadmap, 2026](https://braindetox.kr/en/posts/graphics_programmer_learning_2026.html);
  [AMD GPUOpen, How do I become a graphics programmer?](https://gpuopen.com/learn/how_do_you_become_a_graphics_programmer/);
  [Huntlier/graphics-developer-roadmap](https://github.com/Huntlier/graphics-developer-roadmap)
- [V] A community roadmap lists, after Learn OpenGL, Freya Holmér's maths series, Inigo Quilez's articles, and technique
  articles on SSAO and order-independent transparency. —
  [j-2k/GraphicsProgrammingRoadmap](https://www.github.com/j-2k/GraphicsProgrammingRoadmap)
- [R] _Real-Time Rendering_, 4th edition (2018) chapters: 1 Introduction; 2 The Graphics Rendering Pipeline; 3 The
  Graphics Processing Unit; 4 Transforms; 5 Shading Basics; 6 Texturing; 7 Shadows; 8 Light and Color; 9 Physically
  Based Shading; 10 Local Illumination; 11 Global Illumination; 12 Image-Space Effects; 13 Beyond Polygons; 14
  Volumetric and Translucency Rendering; 15 Non-Photorealistic Rendering; 16 Polygonal Techniques; 17 Curves and Curved
  Surfaces; 18 Pipeline Optimization; 19 Acceleration Algorithms; 20 Efficient Shading; 21 Virtual and Augmented
  Reality; 22 Intersection Test Methods; 23 Graphics Hardware; 24 The Future; online: 25 Collision Detection, 26
  Real-Time Ray Tracing. Chapter 19 covers spatial data structures, culling (backface, frustum, portal, occlusion), LOD,
  terrain and large scenes; chapter 18 covers finding the bottleneck; chapter 20 covers deferred, tiled and clustered
  shading. — [realtimerendering.com](https://www.realtimerendering.com/)
- [R] _Game Engine Architecture_, 3rd edition (Jason Gregory, 2018) parts: Foundations (tools, software engineering,
  parallelism and concurrency, 3D maths); Low-Level Engine Systems (engine support, resources and file system, the game
  loop and real-time simulation, human interface devices, tools for debugging and development); Graphics, Motion and
  Sound (the rendering engine, animation systems, collision and rigid-body dynamics, audio); Gameplay. The debugging
  chapter covers debug drawing, in-game menus and console, debug cameras and pausing the game, in-game profiling and
  memory statistics. — [gameenginebook.com](https://www.gameenginebook.com/)
- [R] University courses: CMU 15-466 Computer Game Programming is project-based game building; CMU 15-462 and Stanford
  CS248 are broad graphics introductions (rasterisation, geometry, rendering, animation) with a real-time component;
  Utah's CS 6610 Interactive Computer Graphics covers the GPU pipeline, shading, textures, shadow mapping and related
  real-time methods and is public on YouTube. — [CMU 15-466](http://graphics.cs.cmu.edu/courses/15-466-f24/);
  [CMU 15-462](http://15462.courses.cs.cmu.edu/);
  [Utah CS 6610](https://graphics.cs.utah.edu/courses/cs6610/spring2021/)
- [V] Lingqi Yan's GAMES202 (real-time high-quality rendering) exists as public lecture slides and frames TAA as reusing
  samples across frames. —
  [GAMES202 lecture 14](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf)
- [R] SIGGRAPH's "Advances in Real-Time Rendering in Games" course has run yearly since 2006 with public slides; the
  talks that became common knowledge are the systems ones (GPU-driven pipelines 2015, Nanite 2021, Lumen 2022). —
  [advances.realtimerendering.com](https://advances.realtimerendering.com/)
- [V] Forum threads show recurring confusion at exactly the points Cutaway's views address: what Unreal's shader
  complexity colours mean, why occlusion culling "doesn't work" (and how to see it), and occlusion's one-frame lag. —
  [Shader complexity thread](https://forums.unrealengine.com/t/issue-with-foliage-shader-complexity/456129);
  [Occlusion culling doesn't work](https://forums.unrealengine.com/t/occlusion-culling-doesnt-work/365087);
  [One frame lag](https://forums.unrealengine.com/t/occlusion-culling-one-frame-lag/324652)
- [V] Unity felt it necessary to add, and blog about, a "why was this not batched" explanation, and batching failures
  remain a steady source of forum and issue-tracker threads. —
  [Unity blog](https://blog.unity.com/en/technology/how-to-see-why-your-draw-calls-are-not-batched-in-5-6);
  [Unity support, static batching](https://support.unity.com/hc/en-us/articles/213143506-Why-is-my-static-batching-breaking-or-not-working-as-expected)

### Inferences

- There is a visible cliff in the learning path: beginner material ends at a single lit scene, and the next rung is
  conference talks aimed at professionals. The topics on the far side of the cliff are RTR4 chapters 18 to 20 and
  Gregory's low-level systems part, which is Cutaway's catalogue.
- Gregory's book treats debug drawing, debug cameras and pausing as core engine systems. Cutaway's kit (Lens, observer,
  freeze, HUD) is therefore not only a teaching aid but a demonstration of that chapter; E00 could say so.
- Topics that the references treat as core and that Cutaway does not yet touch: shadows (RTR4 ch. 7), the game loop and
  fixed timestep (Gregory), animation systems beyond instanced playback, collision broadphase (RTR4 ch. 25, Gregory),
  image-space effects and temporal methods (RTR4 ch. 12), deferred shading (RTR4 ch. 20), networking (absent from both
  books, heavily asked about in game-dev communities per the researcher's experience).
- Forum evidence suggests learners struggle less with the idea of a technique than with seeing whether it is working
  ("occlusion culling doesn't work", "why isn't this batched"). A visible verdict per object answers that directly.

#### Implications for Cutaway

- Position the gallery as "what comes after Learn OpenGL": the rung between the first lit scene and the SIGGRAPH slides.
  That audience is named in the roadmaps and is told to proceed alone.
- Map exhibits to RTR4 and Gregory chapter numbers in the notes or the gallery index; it gives instructors a way to
  assign exhibits alongside readings.
- The gaps against those tables of contents (shadows, fixed timestep, broadphase, temporal methods, deferred shading)
  coincide with the candidate list in section 4, which is two independent arguments for the same additions.
- Since linear algebra is the first barrier, keep exhibits free of matrix notation; the frustum in E02 is a shape you
  can see, not six plane equations, and that is the right level.

### Gaps

- No survey of learners (for example a subreddit census, a GDC education survey or a Eurographics Education paper on
  misconceptions in real-time rendering) was found. Claims about what learners struggle with rest on roadmaps and forum
  threads only.
- Reddit could not be read directly; the wiki was seen through a mirror of unknown date.
- Current syllabi for CMU 15-462/15-466, Stanford CS248 and Utah were not opened; course descriptions are recalled and
  may have changed. GPU Gems' contents were not reviewed.
- No data on GDC or SIGGRAPH course attendance or view counts was found.

## 6. What works on phones under WebGPU in late 2026?

### Takeaway

WebGPU is on by default on iPhones from iOS 26 and on most Android 12+ phones in Chrome, with compute shaders in the
core API, so the `full` tier is reachable on current phones; the holes are older iOS versions, Samsung Xclipse GPUs,
Firefox for Android, and anything that needs fine-grained GPU timing on iOS.

### Cited Findings

- [V] Chrome for Android: WebGPU on by default since Chrome 121 for Qualcomm, ARM and Intel GPUs on Android 12+;
  Imagination GPUs on Android 16+ since Chrome 139; Samsung Xclipse on Android 12+ "TBD"; other Android GPUs "TBD". —
  [gpuweb Implementation Status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status)
- [V] Safari: enabled by default from Safari 26 on macOS Tahoe, iOS 26, iPadOS 26 and visionOS 26; no earlier iOS
  version is listed. — [gpuweb Implementation Status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status)
- [V] Firefox: Windows since 141 (July 2025), Apple Silicon macOS since 145/147; Android is disabled by default (Beta or
  Nightly with `gfx.webgpu.ignore-blocklist`), with Mozilla expecting Android work in 2026. —
  [gpuweb Implementation Status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status)
- [V] Desktop Chrome: Mac, Windows x64 and ChromeOS since 113; Linux Intel Gen12+ since 144 and NVIDIA on Wayland since
  147; other Linux and Windows ARM64 behind a flag. —
  [gpuweb Implementation Status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status)
- [V] Chrome 121 exposes `timestamp-query` where the adapter reports it; it must be requested at device creation;
  results are quantised to 100 microseconds unless the WebGPU Developer Features flag is enabled. —
  [New in WebGPU 121](https://developer.chrome.com/blog/new-in-webgpu-121);
  [Intent to Ship: WebGPU timestamp queries](https://groups.google.com/a/chromium.org/g/blink-dev/c/dtYJ0MQYMlU)
- [V] web3dsurvey reports `timestamp-query` present on 97.91% of the Android browsers it tested for the feature, and
  (per a search summary) on all tested iOS/Apple-GPU browsers. These are percentages of WebGPU-capable visitors to
  participating sites, not of all phones. —
  [web3dsurvey, timestamp-query on Android](https://web3dsurvey.com/webgpu/features/timestamp-query/platform/Android);
  [on iOS](https://web3dsurvey.com/webgpu/features/timestamp-query/platform/iOS)
- [V] A 2026 WebKit bug thread (311598) about compute command buffers on iOS has a WebKit contributor stating that
  timestamp queries "only work at compute pass boundaries", so per-shader or per-pipeline breakdowns inside a pass are
  not available with that change, and that the timestamp approach needs a wait on a `MTLSharedEvent`, "fairly
  heavyweight". This is a bug discussion, not release documentation. —
  [WebKit bug 311598](https://bugs.webkit.org/show_bug.cgi?id=311598)
- [V] Third-party coverage of Safari 26 says compute shaders are supported. —
  [App Developer Magazine](https://appdevelopermagazine.com/webgpu-in-ios-26/);
  [web.dev, WebGPU is now supported in major browsers](https://web.dev/blog/webgpu-supported-major-browsers)
- [R] Compute shaders and storage buffers are part of core WebGPU, not optional features. Default limits that every
  implementation must meet include: 8 storage buffers per shader stage, 8192 for 2D texture dimension, 256 texture array
  layers, a 128 MiB storage-buffer binding, a 256 MiB buffer, 256 invocations per compute workgroup, 8 colour
  attachments. `timestamp-query`, `indirect-first-instance`, `float32-filterable`, `texture-compression-astc`,
  `texture-compression-etc2` and `texture-compression-bc` are optional features. Timestamps in the standard feature are
  written at pass begin and end only. — [WebGPU specification, limits](https://www.w3.org/TR/webgpu/#limits);
  [feature index](https://www.w3.org/TR/webgpu/#feature-index)
- [R] Core WebGPU has `drawIndirect` and `drawIndexedIndirect` (one draw per call); multi-draw-indirect is not in the
  core specification and was only an experimental Chromium feature as of the researcher's knowledge. —
  [WebGPU specification](https://www.w3.org/TR/webgpu/)
- [V] Cutaway's own capture tooling runs on the WebGL 2 backend with a software renderer, and its exhibits are tiered
  `basic` (runs almost anywhere) and `full` (WebGPU with compute). — repository files `AGENTS.md` and `docs/EXHIBITS.md`

### Inferences

- Live on a phone today, on the `full` tier: compute culling and compaction with a single indirect draw (E04),
  depth-pyramid occlusion (E05), meshlet culling (E07), GPU particle and agent simulation (E20, E21, E23), clustered
  lighting (E31). Each is one or a few indirect draws, so the missing multi-draw-indirect does not block them.
- Per-pass GPU timing (E30) is the fragile one. On Android Chrome it works at pass granularity with 100 microsecond
  quantisation, which is coarse against a 16.7 ms frame with four passes but usable. On iOS the WebKit thread suggests
  timestamps are costly and restricted; E30's existing fallback to labelled CPU timings is necessary, not optional.
- Techniques that need more than the default limits (very large storage buffers for a million instances with wide
  per-instance data, more than 8 storage buffers in a stage) must check adapter limits and scale counts rather than
  assume desktop values.
- Texture-streaming and virtual-texturing exhibits need per-platform compressed formats (ASTC or ETC2 on phones, BC on
  desktop) to show honest memory numbers; E11's note already records that it counts uncompressed RGBA8.
- The `basic` tier still matters in December 2026: iPhones that cannot run iOS 26, Samsung Exynos/Xclipse phones, and
  Firefox for Android all lack WebGPU by default. The candidate additions in section 4 (shadows, depth precision, fixed
  timestep, broadphase, netcode, deferred versus forward) are all possible on WebGL 2.

#### Implications for Cutaway

- Keep the two-tier design. The list of devices without WebGPU is shrinking but still includes a major Android GPU
  family.
- Treat `timestamp-query` as a third capability, separate from `full`: present on most Android WebGPU phones, doubtful
  on iOS. E30 and the HUD's GPU strip should label their source (GPU timestamps or CPU estimate) on screen.
- Ask the human to record, on both reference phones during a device pass, the adapter's features and limits
  (`adapter.features`, `adapter.limits`) into `.lab/device.ndjson`; that replaces every [R] in this section with a
  measurement.
- Design GPU-driven exhibits around one indirect draw per material, since multi-draw-indirect cannot be assumed.
- Prefer new exhibits on the `basic` tier unless compute is the lesson; the gap topics do not need it.

### Gaps

- `caniuse.com` was unreachable, so no global-usage percentage for WebGPU was obtained.
- Apple's Safari 26.x release notes were not read; the exact optional features and limits iOS Safari exposes (including
  whether `timestamp-query` is exposed by default and its precision) are unconfirmed. The web3dsurvey iOS figure came
  from a search summary of a third-party site.
- Status of Samsung Internet, of Xclipse support after the wiki's "TBD", and of WebGPU compatibility mode on OpenGL
  ES-class Android devices was not established.
- The WebGPU default limits and the multi-draw-indirect status are recalled; check against the installed three's
  behaviour and a live adapter before designing to them.
- No phone performance figures exist in this research; nothing here says how fast any technique runs on a phone.

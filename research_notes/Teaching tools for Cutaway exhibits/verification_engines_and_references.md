# Verification: engine debug views and reference links

Checked on 2026-12-02 against `reports/Teaching tools for Cutaway exhibits.md` (line numbers below are that file's) and
the notes in `graphics_teaching_and_debug_views.md`. Nothing in the report or the notes was edited.

## What could be opened

Pages were downloaded and read as text; quotes below are copied from that text.

- **Opened directly:** `dev.epicgames.com` (text only), `docs.godotengine.org`, `cesium.com`, `www.redblobgames.com`,
  `gabrielgambetta.com`, and `raw.githubusercontent.com` for source files.
- **Opened in part:** `docs.unity3d.com`. The 2022.3 and 2023.2 manuals and the package API pages load. Every current
  manual URL (unversioned or 6000.x) redirects to `docs.unity.com`, which is blocked.
- **Blocked, one attempt each:** `docs.unity.com`, `img.edc-cdn.net` and `d1iv7db44yhgxn.cloudfront.net` (where Epic's
  screenshots and colour swatches live), `issues.unrealengine.com`, `webgpufundamentals.org`, `fgiesen.wordpress.com`,
  `learnopengl.com`, `gafferongames.com`, `tomforsyth1000.github.io`.
- **Not attempted, search only:** `blog.unity.com`, `0fps.net`, `oskarstalberg.com`, `renderdoc.org`,
  `forums.unrealengine.com`.

Because Epic's images are blocked, any colour that Epic's docs show only as a swatch image, and not in words or in a
config listing, could not be confirmed. That affects Lightmap Density and the on-screen Shader Complexity bar.

Three references whose sites are blocked were read from the authors' own GitHub repositories instead: WebGPU
Fundamentals, Fix Your Timestep and Tom Forsyth's blog. Those are the published source of the same pages.

## Corrections needed, in order of weight

### 1. Line 432, decisions row "A wanted against loaded view for E11": needs correction

Report wording: "Blue for too little, red for too much, neutral for right, in Unity's Mipmaps view and Unreal's lightmap
density", with evidence "[R] for both; not verified" and the trade "Do not adopt on recall alone".

The Unity half is confirmed from primary. The Unreal half is the wrong view to cite, and Unreal's real mip view uses the
opposite polarity.

- Unity 2022.3, Scene view Mipmaps mode: "Red indicates that the texture is larger than necessary (at the current
  distance and resolution)" and "Blue indicates that the texture might be larger."
  ([Unity 2022.3 Scene view modes](https://docs.unity3d.com/2022.3/Documentation/Manual/ViewModes.html)). The page does
  not say in words what an ideal texture looks like, so "neutral for right" is implied and not quoted.
- Unreal's texture streaming accuracy views, which are its wanted-against-loaded views: "Red: 2X+ mips missing",
  "Yellow: 1 mip missing", "White: Good data", "Cyan: 1 extra mip", "Green: 2X+ extra mips"
  ([Epic, building texture streaming data](https://dev.epicgames.com/documentation/en-us/unreal-engine/building-texture-streaming-data-in-unreal-engine)).
  The same page describes Required Texture Resolution as showing "the relationship between the currently streamed
  texture resolution and the required texture resolution".
- Unreal's Lightmap Density is a lightmap view, not a mip view. Its three tiers are confirmed in words: "Less than ideal
  texel density", "Ideal texel density", "Max or greater than ideal texel density"
  ([Epic, viewport modes](https://dev.epicgames.com/documentation/en-us/unreal-engine/viewport-modes-in-unreal-engine)).
  The colours are swatch images that could not be opened. Search summaries of Epic forum threads give blue for low,
  green for ideal and red for high, so "neutral for right" is wrong for this view on the only evidence available.

So red means "too much" in Unity and "too little" in Unreal's streaming views. There is no shared habit to inherit. The
notes' line that a blue, neutral, red mismatch view "is the one mip view both Unity and Unreal ship" is wrong.

Replacement for the "What the notes found" cell:

> Unity's Mipmaps view: red where the texture is larger than needed, blue where it could be larger [S]. Unreal's texture
> streaming accuracy views run the other way: red for two or more mips missing, yellow for one, white for good, cyan for
> one extra, green for two or more extra [S]. Unreal's Lightmap Density has three tiers whose colours could not be
> opened; forum summaries give blue, green, red [M, anecdotal]

Replacement for the "Evidence quality" cell:

> Unity 2022.3 and Epic docs read; Lightmap Density colours unverified

Replacement for "The trade" cell:

> The two engines disagree on which colour means too little, so there is no habit to copy. Unreal's white for good and
> red for missing mips agrees with Cutaway's existing ramp; choose on legibility and put the key on the Lens

### 2. Line 427, decisions row "Does red at the coarse end read as an alarm?": needs correction

Report wording: "Engine cost ramps run green (cheap) to red, then white (expensive) [S, via Intel's guide]; Unreal's LOD
0 is white, agreeing with the white end [S]; Epic's own LOD colour comments are unreliable [S]".

- Cost ramp, confirmed from primary and now citable to Epic: "Green through red represent a linear relationship of 'very
  inexpensive' to 'expensive', while pink and white indicate a large jump to 'very expensive' pixels."
  ([Epic, viewport modes](https://dev.epicgames.com/documentation/en-us/unreal-engine/viewport-modes-in-unreal-engine)).
  The report omits pink.
- LOD 0 is white, confirmed from primary. The same page lists all eight `LODColorationColors` in order: `(1,1,1)` white,
  `(1,0,0)` red, `(0,1,0)` green, `(0,0,1)` blue, `(1,1,0)` yellow, `(1,0,1)` magenta, `(0,1,1)` cyan, `(0.5,0,0.5)`
  purple. This is a categorical list and not a ramp, and red is LOD 1, the second finest. The page adds: "By default the
  engine uses only four LODs". The notes' "begin white, red, then a purple" is wrong; the third is green.
- UE-40196 could not be opened (`issues.unrealengine.com` is blocked). A search summary of the issue page says the
  comments "are incorrect", that the bug affected 4.13.2 and 4.14.1 and was resolved on 9 January 2017 with a fix
  targeted at 4.16 ([UE-40196 issue page](https://issues.unrealengine.com/issue/UE-40196)). The report's present tense
  overstates a bug that was closed nine years ago.

Replacement for the "What the notes found" cell:

> Unreal's Shader Complexity ramp runs green to red in a straight line, then jumps to pink and white for "very
> expensive" [S]. Unreal's LOD colours are a list and not a ramp: LOD 0 white, then red, green, blue, yellow, magenta,
> cyan, purple [S]. Unreal's texture streaming views use white for good data and red for missing mips [S]. An Epic bug
> report said the engine's LOD colour comments were wrong in 4.13 and 4.14 [S, summary]

Replacement for the "Evidence quality" cell:

> Epic's docs read; the bug report seen in a summary; no cross-engine LOD standard exists

Suggested addition to "The trade" cell: an Unreal user has learned red as LOD 1, close to full detail, and red as
"missing mips" in the streaming views, so the risk is a misread of which end is which, and a label on the ramp's ends
answers both.

### 3. Lines 342 to 344 and line 48: the Shader Complexity legend bar and UE-40196: needs correction

Report wording, line 342: "Unreal draws a legend bar under its Shader Complexity view [R], and an Epic bug report
records that even the engine's own comments describing its LOD colours are wrong [S]". Line 48: "Unreal's legend bar
[R]".

- Epic's page documents a nine-swatch "Shader Complexity Coloration" key with the labels "Ideal", "Moderate",
  "Expensive", "Very Expensive", and the nine `ShaderComplexityColors` values from `(0.0,1.0,0.127)` to `(1.0,0.9,0.9)`.
  That is a documented key, confirmed from primary.
- That the bar is drawn in the viewport could not be verified from primary: the page's text does not say so and its
  screenshot is on a blocked host. A search summary of another Epic issue, UE-70589, describes the expected result as
  colours "matching the scale on the bottom of the viewport"
  ([UE-70589 issue page](https://issues.unrealengine.com/issue/UE-70589)).
- The notes' labels "Good", "Bad", "Extremely bad" were not found in any source opened or summarised.

Replacement for lines 342 to 344:

> Unreal documents a nine-step colour key for its Shader Complexity view, labelled from "Ideal" to "Very Expensive" [S],
> and by the wording of an Epic bug report draws that scale at the bottom of the viewport [S, summary]; another Epic bug
> report records that the engine's own comments describing its LOD colours were wrong in 4.13 and 4.14 [S, summary]

Replacement for the phrase on line 48:

> Unreal's documented colour key and on-screen scale [S]

### 4. Line 429, decisions row "Hatching as an ordinary second channel": confirmed, with a nuance that softens it

Report wording: "Unity's stripes and Unreal's checkerboard both mean 'exception: the legend does not apply' [S]",
evidence "Seen in summaries".

- Unity, confirmed from primary: "Mip Streaming Status: Use color on materials to indicate whether their textures use
  mipmap streaming. Diagonal stripes mean some of the textures use a requestedMipmapLevel that overrides mipmap
  streaming. Yellow means Unity can't stream the texture, or the texture is assigned to terrain."
  ([Unity HDRP 17.0 Rendering Debugger reference](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.0/manual/rendering-debugger-window-reference.html)).
  The stripes belong to this Rendering Debugger view. The older Scene view Mipmaps mode has no stripes.
- Unreal, confirmed from primary: "In addition to the standard legend, a black and white checkerboard indicates that the
  build could not generate the required shader for some reason."
  ([Epic, building texture streaming data](https://dev.epicgames.com/documentation/en-us/unreal-engine/building-texture-streaming-data-in-unreal-engine)).
- The nuance: the next sentence on Epic's page uses the same pattern as a second channel, "The two extrema
  (under-streaming and over-streaming) are displayed via the checkerboard: one shows the worst oversampling, while the
  other shows the worst undersampling." Lightmap Density also draws "a grid that maps to the actual lightmap texels" on
  every surface. Engines do use pattern for ordinary information.

Replacement for the "What the notes found" cell:

> Unity's diagonal stripes mark textures whose requested mip overrides streaming, and Unreal's checkerboard marks
> surfaces whose debug shader could not be built: both exceptions [S]. Unreal also uses that checkerboard to show two
> readings on one surface, and draws a texel grid on every surface in Lightmap Density [S]

Replacement for the "Evidence quality" cell:

> Unity's HDRP reference and Epic's docs read

The trade should say the engine precedent for "patterns are for exceptions only" is weaker than the notes claimed.

### 5. Line 431, decisions row "Overdraw as brightness or as heat": mostly confirmed; RenderDoc's part could not be

Report wording: "Additive brightness in Godot [S] and, by recall, Unity and Nanite; a heat map in RenderDoc [S]".

- Godot, confirmed from primary: "Objects are displayed semi-transparent with additive blending so you can see where
  they are drawing over top of one another."
  ([Godot Viewport class reference](https://docs.godotengine.org/en/stable/classes/class_viewport.html)).
- Unity, confirmed from primary; no longer recall: Overdraw mode renders objects "as transparent 'silhouettes'. The
  transparent colors accumulate, making it easy to spot places where one object is drawn over another."
  ([Unity 2022.3 Scene view modes](https://docs.unity3d.com/2022.3/Documentation/Manual/ViewModes.html)). The word
  "additive" is not Unity's.
- Nanite, confirmed from primary; no longer recall: "Brighter areas indicate more overdraw is happening in those areas
  than others."
  ([Epic, working with Nanite-enabled content](https://dev.epicgames.com/documentation/en-us/unreal-engine/working-with-naniteenabled-content)).
- RenderDoc, could not verify "heat map". The docs source says only that Quad Overdraw "will show a visualisation of the
  level of 2x2 quad overdraw"
  ([RenderDoc texture viewer docs source](https://github.com/baldurk/renderdoc/blob/v1.x/docs/window/texture_viewer.rst)).
- Unreal's Quad Overdraw view and its legend: could not verify. Epic's viewport modes page has no Quad Overdraw section,
  and no Epic page describing its legend was found. The report does not lean on it; the notes' [R] line does.

Replacement for the "What the notes found" cell:

> Additive brightness in Godot [S]; accumulating transparent silhouettes in Unity [S]; brighter for more overdraw in
> Nanite [S]; RenderDoc has a quad overdraw overlay whose colours its docs do not describe

### 6. Line 430, decisions row "Colours for pieces and for ordered slices": confirmed; drop "random" for Nanite

Report wording: "Random flat colour per partition (Cesium Colorize [S]; Nanite views [R]); red, green, blue, yellow for
shadow splits near to far (Godot [S])".

- Cesium, confirmed from primary: `debugColorizeTiles`, "When true, assigns a random color to each tile."
  ([Cesium3DTileset reference](https://cesium.com/learn/cesiumjs/ref-doc/Cesium3DTileset.html)).
- Nanite, confirmed from primary that the views colour by element; Epic's text does not say "random". Clusters: "Display
  colored representations of all grouping of triangles rendered in the current scene view." Instances: "Visualization
  that applies a different color for each instance in the scene."
  ([Epic, Nanite technical details](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-technical-details)).
- Godot, confirmed from primary: "In order (from closest to furthest from the camera), they are colored red, green,
  blue, and yellow."
  ([Godot Viewport class reference](https://docs.godotengine.org/en/stable/classes/class_viewport.html)).

Replacement for the "What the notes found" cell:

> A random colour per tile (Cesium Colorize [S]); a colour per cluster and per instance in Nanite's views [S]; red,
> green, blue, yellow for shadow splits closest to furthest (Godot [S])

Replacement for the "Evidence quality" cell:

> Read in each engine's docs

### 7. Line 478, future-exhibits row 9: the link is real but covers a third of the row

Report wording: "Netcode: interpolation, lag compensation, rollback" with best reference
"[Gambetta, part III](https://gabrielgambetta.com/entity-interpolation.html)" and the break-it "Lag compensation off and
good shots miss".

Part III is "Fast-Paced Multiplayer (Part III): Entity Interpolation", confirmed. Lag compensation is Part IV, a
separate page, and the series has no rollback article. The live demo has no lag compensation control and no shooting, so
the row's break-it has no demo in this reference.

Replacement for the "Best reference" cell:

> [Gambetta, part III](https://gabrielgambetta.com/entity-interpolation.html) and
> [part IV](https://gabrielgambetta.com/lag-compensation.html); rollback is not covered there

### 8. Line 480, future-exhibits row 11: the URL is the whole blog, and the article argues for a different fix

Report wording: "[Forsyth](https://tomforsyth1000.github.io/blog.wiki.html) [R]".

The article is "A matter of precision", confirmed in the
[blog's source file on GitHub](https://github.com/tomforsyth1000/tomforsyth1000.github.io/blob/master/blog.wiki.html).
It states the failure the exhibit would show: "if you're 10km from the origin (London is easily over 20km across),
you'll only get about 1cm accuracy." Its remedy is fixed-point world positions, "for absolute position and absolute
time, fixed-point works really well", and it argues against doubles. It does not describe moving the origin, so it is
the reference for the failure and not for the row's "move zero" fix.

Replacement for the "Best reference" cell, using the wiki's permalink form (not opened, since the host is blocked):

> [Forsyth, A matter of precision](https://tomforsyth1000.github.io/blog.wiki.html#%5B%5BA%20matter%20of%20precision%5D%5D)
> (the failure; his fix is fixed point, not rebasing)

### 9. Lines 422 to 423, 537 and 546 to 548: the limits text is now out of date

Report wording, line 422: "most of the engine conventions rest on recall because the engine documentation hosts were
blocked". Line 537 lists the engine hosts as blocked with the consequence "Engine legends and colours are summaries or
recall". Lines 546 to 548: "Every engine convention tagged [R] ... are recall. Most canonical references in the
candidate table are recalled URLs."

Replacement for the sentence on lines 422 to 423:

> These are open conflicts, not settled changes. Each has evidence on more than one side. The engine conventions were
> later read in the engines' own documentation, except where a row says otherwise.

Replacement for the consequence cell on line 537:

> Later opened and checked, except Unity's current manual, Epic's images and `caniuse.com`; no global WebGPU usage
> figure

Replacement for the two sentences on lines 546 to 548:

> The engine conventions were later checked against the engines' docs; the colours of Unreal's Lightmap Density and the
> look of its on-screen Shader Complexity scale were not seen. In the candidate table the Giesen and LearnOpenGL links
> were not opened.

## Confirmed from primary, no change to wording

### Line 428, decisions row "Green for drawn, orange for occluded"

Report wording: "Unreal draws a green box round occluded objects [S, summary]". Confirmed: "When enabled, a green
bounding box is drawn around any occluded Actor." under `r.VisualizeOccludedPrimitives 1`
([Epic, visibility and occlusion culling](https://dev.epicgames.com/documentation/en-us/unreal-engine/visibility-and-occlusion-culling-in-unreal-engine)).
The box is green and it marks the occluded actors. Change the tag to [S] and the evidence cell to "Read in Epic's docs".

### Lines 178 to 181, `FreezeRendering` and Cesium's Freeze Frame and geometric-error labels

Confirmed. Epic: "You can 'freeze' the rendering state for Actors in your Level while working in the Editor so that you
can freely move around within the Level viewport and inspect occlusion results. Enter the command FreezeRendering" (same
Epic occlusion page). Cesium: `debugFreezeFrame` "effectively 'freezes' the tileset to the previous frame so it is
possible to zoom out and see what was rendered", and `debugShowGeometricError`, "When true, draws labels to indicate the
geometric error of each tile."
([Cesium3DTileset reference](https://cesium.com/learn/cesiumjs/ref-doc/Cesium3DTileset.html)). The inspector view model
has `freezeFrame`, `colorize`, `showBoundingVolumes`, `showContentBoundingVolumes`, `showRequestVolumes`,
`showGeometricError`, `showMemoryUsage` and `geometricErrorScale` with default 1.0
([Cesium3DTilesInspectorViewModel reference](https://cesium.com/learn/cesiumjs/ref-doc/Cesium3DTilesInspectorViewModel.html)).
One detail the notes miss: bounding volumes are white or red, and "Tiles that don't meet the screen space error and are
still refining to their descendants are yellow."

### Lines 327 to 330, Unity's sentence saying why a draw was not batched

Confirmed for current Unity from primary: the Frame Debugger's event details have a "Batch cause" field, "The reason why
the SRP Batcher was unable to batch the selected rendering event with the previous rendering event."
([Unity 2022.3 Frame Debugger event information](https://docs.unity3d.com/2022.3/Documentation/Manual/frame-debugger-window-event-information.html)).
The 5.6 blog post was not opened; a search summary quotes it as "Unity 5.6 adds a new feature to the Frame Debugger
which says exactly why Unity started a new batch." The phrase "why this draw call can't be batched" was not found in the
2022.3 pages.

### Lines 512 to 514, draw-by-draw scrubbing in Unity's Frame Debugger

Confirmed for Unity from primary: "The Frame Debugger can step through each event and display the graphical state"
([Unity 2022.3 Frame Debugger](https://docs.unity3d.com/2022.3/Documentation/Manual/FrameDebugger.html)), and the window
has an "Event scrubber: A slider you can use to move through the rendering events in the current frame linearly."
([Unity 2022.3 Frame Debugger window](https://docs.unity3d.com/2022.3/Documentation/Manual/frame-debugger-window.html)).
The RenderDoc half was not rechecked.

### Lines 506 to 507, "the convention Nanite's views taught, one colour per cluster"

Confirmed by the Clusters quote under correction 6.

### Line 324, Patel colours a word like the thing it names

Confirmed: "I sometimes use colors in the text to match the color in the diagrams."
([Red Blob Games, Little Design Things](https://www.redblobgames.com/making-of/little-things/)). The same page adds a
caution that bears on recommendation 8: "I think I used too many colors. It would have been better to break this up into
several steps, each focusing on one concept."

### Lines 185 to 186 and 479, Red Blob Games as prior art

Confirmed that all cited pages exist and are interactive.

- [Introduction to the A\* Algorithm](https://www.redblobgames.com/pathfinding/a-star/introduction.html), created 26 May
  2014: "Move the blob (start point) and cross (end point) to see the shortest path found by the A\* Algorithm". The
  learner drags start and goal, steps the frontier, and opens holes in walls. It teaches flat A\* only, which fits the
  row's "A\* as the slow path".
- [Flow Field Pathfinding for Tower Defense](https://www.redblobgames.com/pathfinding/tower-defense/), for E21: "click
  on the map to toggle walls" and "Use the slider to see how the frontier" expands.
- [Making maps with noise functions](https://www.redblobgames.com/maps/terrain-from-noise/), for E51 and E58: sliders
  for frequency, for octaves ("Move the slider to add smaller hills to the mix") and for the exponent, then a Biomes
  section.
- [Mapgen4](https://www.redblobgames.com/maps/mapgen4/): "paint mountains, valleys, and oceans on the map". It is
  "rendered in full 3D", so the notes' "everything is top-down 2D" is not quite right.

Patel on his approach, from his own class notes
([Patel, notes for an education class](https://www.redblobgames.com/x/2306-educ432/)): "Most interactive widgets dump
the user in a sandbox and say 'figure it out for yourself'. Those are not explanations. → the explorable is not the
explanation" (his gloss on Bret Victor's definition), "I alternate explorables and explanations", and "want to guide
reader through main concepts, not throw them into an open ended simulation". The site's home page says: "I make
interactive visual explanations of math and algorithms, using motivating examples from computer games". This confirms
the notes' [V] line that had been seen only in a summary.

### Lines 477 to 478, Gambetta's URLs

Both confirmed: [Part II](https://gabrielgambetta.com/client-side-prediction-server-reconciliation.html) is "Fast-Paced
Multiplayer (Part II): Client-Side Prediction and Server Reconciliation" and
[Part III](https://gabrielgambetta.com/entity-interpolation.html) is "Entity Interpolation". The
[live demo](https://gabrielgambetta.com/client-side-prediction-live-demo.html) has three panes: Player 1 view ("move
with LEFT and RIGHT arrow keys"), Server view and Player 2 view ("move with A and D keys"). Each player has a lag field
in milliseconds (defaults 250 and 150) and four checkboxes: Prediction, Reconciliation, Interpolation, Show server
positions. The server has an update-rate field (default 3 per second). A guided tour below tells the reader which box to
tick and what to watch.

### Godot's DebugDraw list

Not quoted in the report beyond rows 4 and 5, but the notes' list is confirmed: 29 values, 0 to 28, from
`DEBUG_DRAW_DISABLED` to `DEBUG_DRAW_AREA_LIGHT_ATLAS`, in the stable docs. `DEBUG_DRAW_DISABLE_LOD`: "Draws all of the
objects at their highest polycount regardless of their distance from the camera." `DEBUG_DRAW_OCCLUDERS`: "Draws the
buffer used for occlusion culling." There is no LOD coloration mode.

### Unity's six mipmap streaming overlays

Not quoted in the report, but the notes' list is confirmed. The URP enum has `MipStreamingPerformance`,
`MipStreamingStatus`, `MipStreamingActivity`, `MipStreamingPriority`, `MipCount` and `MipRatio`
([Unity URP 17.0 DebugMipInfoMode](https://docs.unity3d.com/Packages/com.unity.render-pipelines.universal@17.0/api/UnityEngine.Rendering.Universal.DebugMipInfoMode.html)).
The reference page describes each only as "Use color to indicate ..." and names no colours beyond yellow and the
stripes, and has a Debug Opacity setting. The separate Scene view mode in 2022.3 tints "Green for Textures that have
reduced mipmaps due to the Mipmap Streaming system", "Red for Textures that have fewer mipmaps because the Mipmap
Streaming system does not have enough resources to load them all" and "Blue for Textures that are not set to stream"
([Unity 2022.3 mipmap streaming](https://docs.unity3d.com/2022.3/Documentation/Manual/TextureStreaming.html)). Unity
therefore uses red for "starved" here and for "larger than necessary" in the Mipmaps view, which is one more reason not
to treat either as a convention.

### Other Unreal views the notes list

- Nanite's menu, from Epic's technical details page: an Overview that shows "the rendered scene in the center of the
  image with select Nanite visualizations around the screen", then Mask ("marks Nanite (green) and Non-Nanite (red)
  geometry"), Triangles, Patches, Clusters, Primitives, Instances, Overdraw, Lightmap UV, Evaluate WPO, Pixel
  Programmable, Tessellation, Raster Bins, Shading Bins. Material ID, which the notes list, is not there; more modes
  appear with `r.Nanite.Visualize.Advanced 1`.
- Virtual Shadow Maps, Cached Page view: "pages that are fully cached are shaded green. Pages that are new or
  invalidated are shaded red."
  ([Epic, virtual shadow maps](https://dev.epicgames.com/documentation/en-us/unreal-engine/virtual-shadow-maps-in-unreal-engine)).
- Streaming virtual textures: "Use the console command r.VT.Borders 1 to draw a mip visualization grid"
  ([Epic, streaming virtual texturing](https://dev.epicgames.com/documentation/en-us/unreal-engine/streaming-virtual-texturing-in-unreal-engine)).
  No colour legend is given for it.
- HLOD Coloration: white "not part of HLOD", green "part of HLOD but being drawn outside of it", blue "HLOD level 0",
  yellow "HLOD level 1" (Epic's viewport modes page). Green here means "not yet merged", a third meaning for green
  inside one engine.

## Reference URLs in the future-exhibits table

- **Line 471, WebGPU Fundamentals, textures lesson: confirmed, from the site's source.** Host blocked; the lesson's
  source is titled "WebGPU Textures" and contains the mip section, "Textures offer a solution to this problem. It's
  called mip-mapping", after a passage explaining "why the colors are flickering", with live examples for `minFilter`
  and `mipmapFilter`
  ([lesson source on GitHub](https://github.com/webgpu/webgpufundamentals/blob/main/webgpu/lessons/webgpu-textures.md)).
  The published filename matches the report's URL. Remove [R].
- **Line 472, Giesen, pipeline part 7: could not open.** Host blocked. A search result for a mirror gives the title "A
  trip through the Graphics Pipeline 2011, part 7: Z/Stencil processing, 3 different ways", which is about early Z and
  so fits a draw-order exhibit. Keep [R].
- **Line 475, LearnOpenGL, Blending: could not open.** Host blocked. The URL appears in search results; the body was not
  seen. Keep [R].
- **Line 476, Fix Your Timestep: confirmed, from the author's source.** Host blocked; the post's source has
  `title = "Fix Your Timestep!"`, `date = "2004-06-10"`, the accumulator loop and a section "The final touch": "One
  solution to this problem is to interpolate between the previous and current physics state based on how much time is
  left in the accumulator"
  ([post source on GitHub](https://github.com/gafferongames/gafferongames/blob/master/content/post/fix_your_timestep.md)).
  Code only, no demo, as the notes say. Remove [R].
- **Line 479, Red Blob Games, A\*: confirmed from primary.** Remove [R].
- **Line 480, Forsyth: confirmed from the site's source, with the correction above.** Remove [R] once the anchor is
  added.

## Other [R] tags

- **Lines 185 to 186.** Red Blob Games for E21, E51 and E58 is confirmed. 0 FPS for E52 and E53: not opened; search
  results show the post "Meshing in a Minecraft Game" on `0fps.net` and quote quad counts from its second part (naive
  6634 quads, greedy 1983), with a WebGL demo mentioned. Stålberg's demo for E56: not verified; one third-party list
  points to a page on `oskarstalberg.com`. Suggested wording: "(Red Blob Games for E21, E51 and E58, pages opened; 0 FPS
  for E52 and E53 and Stålberg's demo for E56, both [R])".
- **Line 449, chapter lists of two textbooks.** Outside this check's hosts. A search confirmed only that chapter 7 of
  _Real-Time Rendering_, fourth edition, is "Shadows". Keep [R].
- **Line 466, "References marked [R] were not opened."** Still true for Giesen and LearnOpenGL only.

## Decisions for the owner: does each row still stand?

| Row (line)                          | Stands?       | What changed                                                                                                                                     |
| ----------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Red at the coarse end (427)         | Yes, reworded | Cost ramp now cited to Epic; LOD colours are a list with red as LOD 1; Unreal's mip legend has white good, red missing; the bug is old and fixed |
| Green drawn, orange occluded (428)  | Yes           | Green box round occluded actors confirmed in Epic's words; tag becomes [S]                                                                       |
| Hatching as second channel (429)    | Yes, softened | Both exception uses confirmed; Unreal also uses pattern for ordinary information, so the precedent against Cutaway is weaker                     |
| Pieces and ordered slices (430)     | Yes           | All three confirmed; Nanite [R] becomes [S]; Epic does not say "random"                                                                          |
| Overdraw brightness or heat (431)   | Yes           | Godot, Unity and Nanite confirmed as brightness; RenderDoc "heat map" and Unreal's Quad Overdraw legend not confirmed                            |
| Wanted against loaded for E11 (432) | No, rewrite   | Unity confirmed; Unreal's mip views use the opposite polarity; Lightmap Density is not a mip view and its colours are unverified                 |
| Colour-deficient viewers (433)      | Not checked   | Rests on palette sources outside this task                                                                                                       |
| Daylight (434)                      | Not checked   | Rests on a paper outside this task                                                                                                               |

The sentence under the table (lines 436 to 438) still holds, and is stronger: Unreal's streaming legend puts white at
"good" and red at "missing mips", so the red end has an engine precedent as well as an engine misreading.

## Which [R] tags can be upgraded

- Line 48 and line 342, Unreal's legend: to [S] for the documented key, [S, summary] for the on-screen scale.
- Line 428, green box: [S, summary] to [S].
- Line 430, Nanite views: [R] to [S].
- Line 431, Unity and Nanite overdraw: "by recall" to [S].
- Line 432, Unity's Mipmaps view: [R] to [S]. Unreal's Lightmap Density colours stay unverified.
- Lines 185 and 479, Red Blob Games: [R] removed.
- Line 471, WebGPU Fundamentals; line 476, Fix Your Timestep; line 480, Forsyth: [R] removed, each read from the
  author's source repository and not from the blocked site.
- Stay [R]: line 472 (Giesen), line 475 (LearnOpenGL), line 185 for 0 FPS and Stålberg, line 449 (textbooks).

## Corrections to the notes file only

These do not appear in the report but are wrong or unverified in `graphics_teaching_and_debug_views.md`.

- Line 254: `LODColorationColors` do not go "white, red, then a purple"; the order is white, red, green, blue, yellow,
  magenta, cyan, purple.
- Line 249: the legend labels "Good", "Bad", "Extremely bad" are unverified; Epic's docs label the key "Ideal",
  "Moderate", "Expensive", "Very Expensive".
- Lines 250 to 251: "Shader Complexity & Quads" and "Quad Overdraw" are not described on Epic's viewport modes page.
- Line 273: Material ID is not in Nanite's documented menu.
- Line 40: mapgen4 is rendered in 3D with tilt and rotate sliders.
- Lines 383 to 384: Unreal does not ship a blue, neutral, red mip view.

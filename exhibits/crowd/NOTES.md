# E4.3 Crowd

Teaches: animating thousands of characters: bake the skeleton's poses into a texture and let each instance read its own
frame. Needs: basic

## Beats

- Hook: 3,000 skeletons stand in an oval on the dark stage, each cheering, taunting, walking on the spot, kicking or
  jumping on its own clip and its own beat. One draw call. The slider goes to 10,000.
- Reveal: the wall behind them is the animation texture itself, 397 frames wide and 20 bones tall. Tap a skeleton: its
  clip's stretch of the wall lights up, a bright column marks the frame it is reading now and moves as it moves, and a
  line joins the two. Under the Lens each vertex takes the color of the bone it reads, and the wall's bands take the
  same colors.
- Break it: Baked poses off. The first 300 are drawn as ordinary skinned meshes: a skeleton each, twenty matrices
  uploaded each, a draw call each. "Bone matrices uploaded / frame" goes from 0 to 6,000 and draw calls from 5 to 304;
  the other 2,700 are gone.
- Play: how many characters; how many the ordinary way can have. The time controls every exhibit has do the rest: at
  quarter speed the poses can be seen to step, a frame at a time.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

Three files, in the order to read them.

1. `tools/bake/src/crowd.ts`, before the page loads. One rigged character (KayKit Skeleton Minion, CC0: D43) is welded,
   simplified from 5,288 triangles to 416, and each vertex keeps its two strongest bones. Then for every frame of twelve
   clips the skeleton is walked and each bone's matrix (bind pose to posed) is written into a table of half floats.
2. `packages/gfx/src/crowd.tsl.ts`, in the vertex stage. A character is two texels: where it stands, and (first frame,
   frames, phase, rate). The shader turns the clock into a row of the table, reads six texels (two bones, three matrix
   rows each), blends, and applies. No skeleton exists at run time.
3. `src/technique.ts`, in script: who stands where on which clip (a hash per character), which row a character is
   reading (for the X-ray), and the ordinary way for the break-it switch.

What three feature is switched off: `SkinnedMesh`, `Skeleton` and `AnimationMixer`, which are three's version of the
thing being taught. The crowd is a plain `Mesh` with an instance count. The break-it switch turns `SkinnedMesh` back on
to show what it costs.

Headless tests, on counts: the bake on the real file (triangles near the target, every bone a rotation and a move, the
posed character standing on the ground at its own height in every frame of the walking clips, a death ending lying down,
a loop's seam no wider than its widest step); the file format round trip and half floats to a millimeter; the layout the
same for the same seed, with a smaller crowd the middle of a larger; every character on a looping clip and reading only
its own rows, in order; picking; the unpacked matrices agreeing with the table.

## Targets

- Headline: "3,000 of 3,000 characters animated", one draw, 0 bone matrices uploaded. Against 300 of 3,000 and 6,000
  uploads with the technique off.
- Budgets at risk: triangles and vertex work, not script. 3,000 characters are 1.25 million triangles and 2.5 million
  vertex runs of seven texel reads each; 10,000 are 4.2 million triangles. Script does nothing per character per frame.
- GPU memory: the table is 186 kB as half floats, and the same on the wire.

## Spikes

None.

## Build notes

- **`basic`, and it holds up.** The catalog says `full`. Nothing here needs compute: the vertex stage reads two float
  textures and a half-float one with `textureLoad`, which WebGL 2 has. The captures run it on WebGL 2 (D44).
- **3,000 by default, not 10,000.** At 416 triangles a character, 10,000 is 4.2 million triangles with every vertex
  doing seven texel reads, and no phone has been asked. The slider reaches 10,000 and there is a capture of it.
- **416 triangles, and no levels.** One mesh for near and far. E2.6's lesson (fewer triangles when far) is not applied
  here, and it is the obvious next step: most of 10,000 skeletons are a few pixels tall.
- **Two bones a vertex, not four.** The file has up to three. The two strongest are kept and their weights made to sum
  to one, which halves the texel reads.
- **No blending between frames or clips.** A character is on exactly one row. At 30 baked frames a second this is
  invisible at speed and visible at quarter speed, which is where to look for it.
- **The break-it path is cheaper than a real one.** Its bone matrices are copied from the same bake; a real skinned
  character would also run an animation mixer and walk its bone hierarchy every frame. So the comparison flatters the
  ordinary way, and it still loses: one skeleton upload and one draw call per character.
- **Colors are one per triangle.** The pack colors by UV into a palette, so a simplified triangle with corners in two
  swatches would blend through every color between. Each triangle takes one corner's color (D35 found the same).
- **`Spawn_Ground` scales from nothing.** Its author's choice; the bake's "every matrix is a rotation and a move" test
  leaves that clip out. It and `Death_A` are baked for E7.2 and unused here.

## Prediction (before building)

## Measurements

| Device                       | Headline number                    | CPU ms | GPU ms | Notes                                                                                                                                                                                                            |
| ---------------------------- | ---------------------------------- | ------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium (software) | 3,000 of 3,000                     | 0      | n/a    | `hook` shot, WebGL 2 on SwiftShader, 960 x 540. 5 draw calls, 1,248,005 triangles, 0 matrices uploaded. Not a frame time                                                                                         |
| Headless Chromium (software) | 10,000 of 10,000                   | 0      | n/a    | `many` shot. 5 draw calls, 4,160,005 triangles                                                                                                                                                                   |
| Headless Chromium (software) | 300 of 3,000                       | 1.3    | n/a    | `broken` shot. 304 draw calls, 6,000 matrices uploaded, 1.3 ms of script to pose them (before three's own skeleton updates)                                                                                      |
| Bake, Node 26                | 416 triangles                      | n/a    | n/a    | From 5,288. 834 vertices, 20 bones of the rig's 41, 12 clips, 397 frames, 224 kB file of which the table is 186 kB; texture 17 kB                                                                                |
| iPhone 18 Pro Max            | 3,000 of 3,000 characters animated | 1.0    | 5.1    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. uploads 0, poseMs 0, frames 397, tableKb 186.10, each 416, drawCalls 5, triangles 1,248,005 |
| iPhone                       | 3,000 of 3,000 characters animated | 1.0    | 3.4    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 21.0 ms; 0 long of 601. Pixel ratio 2.00. uploads 0, poseMs 0, frames 397, tableKb 186.10, each 416, drawCalls 5, triangles 1,248,005 |

## What surprised me

## Explanation, in my own words

## Device quirks found

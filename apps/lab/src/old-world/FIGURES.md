# Brasswake figures

Run `npm run dev` and open `/figures.html`. Drag to turn, or use the arrows for 45° steps. Beat scrubs the action and
stops playback. Rotate runs independently. Automatic uses the displayed height, while Near, Middle and Far hold a
particular mesh at any distance. Counts include tools and loads and exclude the floor, backdrop and shadow pass. During
a dissolve both meshes count. The scene uses the game renderer, clothes, pose palette and light sources.

## Choosing the cut

The three trials used the same blue passenger, Nell and red player at noon and under two lamps, close and at play
distance. Holding the mesh fixed for both views isolates which details survive the change of scale. All four lineups
took two draws per pass, one instanced robe and one player. The column totals are per pass.

| Cut               | Each robe | Player with two bells |  Trio | Read at play distance                                        |
| ----------------- | --------: | --------------------: | ----: | ------------------------------------------------------------ |
| Island at 059cac0 |       671 |                   667 | 2,009 | Hat, belt and coat carry the figure                          |
| A, broad planes   |     1,247 |                 1,272 | 3,766 | A clear outline, but little expression below the brim        |
| B, cut cloth      |     1,495 |                 1,420 | 4,410 | Brow, jaw, high collar and pleats survive                    |
| C, dress brass    |     2,383 |                 1,668 | 6,434 | Extra fittings mostly disappear                              |
| B after review    |     1,513 |                 1,494 | 4,520 | Dark grooves separate bright brass, pupils sit farther apart |

B keeps the contrast at the eyes, collar and moving hem. C cost another 888 triangles per robe for very little at street
scale. The final coat keeps the red player's saffron scarf, pouch and paired brass bells. In town the armored player
still carries the red crest and gold device on the cape. Both always use their close mesh.

Two independent readers saw unlabeled renders only. Both chose the new trio, picked out the red player, recognized the
three people at play distance and read anger, pleasure and worry. They initially saw a cook and a porter. The white coif
and milk can, indigo stripes and coil, shifted sack and outboard basket were added or revised after that read. On a
second look both saw dairy work, smithing and maritime work. Both read all three loads. They still allowed for a dock
porter. The can hangs from the belt and can look hand-held.

## Geometry and motion

- `portrait.ts` builds the face out of planes. The shader varies jaw, temples, length of locks, graying, beard, height
  and breadth from a stable seed. The first 1,200 head, garment and dye combinations are unique. At distance similar
  colors can still read as twins. The mood bits change lid opening, gaze, brow angle and mouth.
- `tailoring.ts` uses identical perimeter vertices for panels and caps, including the underside of the brim.
  `clothes.ts` makes the apron part of the skirt and groups fingers around the shaft. Sleeves reset the material before
  each arm. Brass uses a procedural swatch, a sky reflection band, a bright rim and recessed dark end.
- The elbow, shoulder, hip and knee rings share preblended affine transforms on the 32-joint palette. This keeps three
  texture fetches per posed vertex. Both passes see the same matrices. The last row holds the side handle. A full pack
  pitches the torso, a sack raises one hand and a low basket shifts weight to the other side. A seated passenger bends
  at hip and knee. A fall rotates the whole palette, including the held tool.
- Town roles select workwear, with the dairy outfit also used by some general residents. The town economy stays the
  same. Wood and sheaves change the island player's load while traveling on foot. The waxed pole sits along the shoulder
  with its grip bound to the hand, turning with the player until fitted or set down. A sale moves a passenger to a
  seated pose aboard the ferry.
- `wardrobe.ts` crossfades over 51–64 and 175–217 projected pixels with eight complementary coverage steps. The last two
  meters of full joint motion blend into a cheap gait. Only the figure programs run the coverage test. The shadow pass
  uses the simpler silhouettes and middle meshes for residents. It keeps the player's detail. Seed, expression,
  equipment and coverage fit in one exact 24-bit integer in the existing instance layout.

## Cost

One person in a steady band is one draw per pass. A hand tool or load takes one additional draw. The old far mesh was
shared by all outfits. The new ones retain the trade colors, hat, apron or cape.

| Person                 | Near before → after | Middle before → after | Far before → after |
| ---------------------- | ------------------: | --------------------: | -----------------: |
| Blue passenger or Nell |         671 → 1,513 |             473 → 320 |            56 → 47 |
| Unadorned coat         |         595 → 1,386 |             407 → 278 |            56 → 50 |
| Mail                   |         795 → 1,557 |             523 → 280 |            56 → 52 |
| Guard                  |         825 → 1,587 |             555 → 280 |            56 → 52 |
| Dairy                  |               1,657 |                   278 |                 44 |
| Forge                  |               1,404 |                   280 |                 52 |
| Ferry                  |               1,755 |                   290 |                 52 |

The first rendered frame includes both color and shadow, with instance multiplicity. These are WebGL submissions,
including any geometry later clipped or discarded. The last column includes people, tools and loads.

| Scene        | View       | Before triangles / draws | After triangles / draws | People before → after |
| ------------ | ---------- | -----------------------: | ----------------------: | --------------------: |
| Town Low     | 1440 × 900 |            338,775 / 100 |           338,142 / 109 |       51,050 → 50,417 |
| Town Low     | 390 × 844  |             287,411 / 90 |           282,048 / 100 |       34,821 → 29,458 |
| Town High    | 1440 × 900 |            407,764 / 114 |           397,615 / 129 |       81,441 → 71,292 |
| Town High    | 390 × 844  |            352,159 / 103 |           334,679 / 116 |       61,931 → 44,451 |
| First Island | 1440 × 900 |             144,820 / 38 |            143,105 / 39 |         8,224 → 6,509 |
| First Island | 390 × 844  |             144,820 / 38 |            142,380 / 40 |         8,224 → 5,784 |

The closest approach to the 150-draw budget here is 129 at wide High. The Low baseline spent just 12–15% of its
triangles on people. Most of the room for detail came from cutting the middle and far geometry and shadow costs. A
separate draw per face or ornament would exhaust the call budget. Sizing each outfit for its own wearers instead of
reserving 5,000 instances in each of 24 batches cuts the new wardrobe's staging data from 5.76 MB to 0.76 MB, plus the
corresponding GPU buffers. Each rig now takes 1,536 bytes, up from 1,104.

### Timing and reproduction

Compare a clean 059cac0 to this branch on the lab dev server. Use Chromium 156.0.8078.79, SwiftShader WebGL 2, pixel
ratio 1, no CPU throttling. Start fresh at `/old-world.html?skip&people=1200&quality=low`, repeat with `quality=high`,
then use `/island.html` at its starting camera. Keep the camera fixed. Count indexed draws and multiply index counts by
instance count before dividing by three. Advance the game clock by 1/60 s per callback starting at 1 s. Measure real
animation frame timestamps and CPU callback duration separately. On Low skip six frames and take the nearest-rank median
and 95th percentile of the next 24. Values are milliseconds.

| Low        |   Interval before |    Interval after | Callback before | Callback after |
| ---------- | ----------------: | ----------------: | --------------: | -------------: |
| 1440 × 900 | 5,099.8 / 8,033.0 | 3,016.6 / 3,633.3 |       3.4 / 8.3 |     2.9 / 12.1 |
| 390 × 844  | 1,216.6 / 1,633.2 |     733.3 / 816.5 |       3.5 / 8.4 |      2.6 / 5.6 |

Before shader specialization the new geometry took 5,249.9 ms at wide Low and 1,100.0 ms at narrow Low. Figure programs
now omit landscape, sky and lake shading. The Low landscape uses the same material and shadow choices as before,
compiled with a constant tier so the unused paths can be dropped. The final Low frames at both sizes were
pixel-identical before and after that shader change. Wide callback p95 rose from 8.3 to 12.1 ms even as the overall
frame interval fell.

These short runs on a shared software renderer are noisy. The original wide run needed a longer timeout. Neither
viewport is a device measurement. Neither establishes the 16.7 ms hardware target. Check sustained frame intervals and
thermals on a phone. Town Auto starts at Medium and adapts. Low keeps 1,200 people, the player mesh, facial planes, hard
facets, light and 768-pixel shadows. It uses the existing flat pigment path without cloth swatches, four local lights
and a 14 m full gait radius (18 m for tools). The island uses Medium outside overview and caps pixel ratio at 1.5. The
fitting room uses High and caps pixel ratio at 2.

## Checks and remaining work

Run `node --test 'apps/lab/src/old-world/**/*.test.ts'` separately from `npm run verify`. The coverage tests check joint
matrices, shaft contact, cloth clearance, mesh sizes, packed values and variety. The visual review sampled eight
azimuths per outfit for standing, walking, the six tool actions, three loads, sitting and a fall. The gallery capture
command does not visit these standalone pages.

The far head is a wedge and the lowest skirt loses the boots. Very close eyes are painted planes, wide strides spread
the skirt, and the shoulder sack is stiff. The dissolve can show stipple. The mesh tests sample poses and vertices, so
narrow intersections can escape them. No independent fingers, cloth simulation, facial speech, ragdolls or per-person
textures were attempted.

The animals and beasts are unchanged. To match, start with a species-specific silhouette at 50 pixels, then articulate
the spine, shoulders, hocks and planted feet. Use overlapping feather or fur groups, a readable eye and jaw, weight
transfer and a delayed tail. Check harness tension under load and contact shadows in both lights. Budget the distant
outline and shadow before adding close surface detail.

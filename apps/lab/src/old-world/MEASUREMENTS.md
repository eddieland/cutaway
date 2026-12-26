# Brasswake field notes

## Open the page

Run `npm run dev` and use the paths below on the lab server. The flight takes 20 seconds. A tap skips it.

| Start           | Path                            |
| --------------- | ------------------------------- |
| Above the river | `/old-world.html`               |
| Bellwick        | `/old-world.html?skip`          |
| Figure study    | `/figures.html`                 |
| Crownfrost      | `/old-world.html?region=frost`  |
| Ochre Reach     | `/old-world.html?region=dunes`  |
| Lantern Fen     | `/old-world.html?region=fen`    |
| Cinder Scar     | `/old-world.html?region=cinder` |
| Brambleholt     | `/old-world.html?region=wood`   |

Tap ground or either map to walk. Hold or right-click for options. Drag or use arrows to orbit and tilt. Pinch or scroll
to zoom. The first press starts the local score. Use the speaker to mute it. The last button opens the frame meter,
weather, clock and crowd controls. The default is 1,200 residents plus the player.

## Graphics handoff

Keep the noon cobbles, faceted silhouettes, muted palette, overhead lettering and tile camera. The owner approved the
gate masonry, the beast from both approaches, the snow transition and the lantern positions. Swings are lower priority.

1. `sun.ts` fits one filtered directional shadow map to the camera. Both passes use the same moving joint palette.
2. `shaders.ts` shades facets per pixel with warm sun, cool sky, ground fill and a local contact field in `contact.ts`.
3. `materials.ts` generates mipmapped pixel swatches. `masonry.ts` and `town.ts` model chipped walls and timber fronts.
4. `verge.ts` adds close blades and stones. The ground shader draws broken paths, cobbles, snow patches and boot prints.
5. `renderer.ts` requests multisampling. The capture browser supplied four samples.
6. `wild.ts` builds layered, gapped tree crowns. The shader moves foliage in both passes.
7. Faceted ridges, strata, slope snow, height haze, a solar disc and painted clouds replace the smooth peaks and bare
   sky.
8. `lights.ts` selects nearby warm lights. Fire spits sparks and smoke. Water and wet cobbles reflect sky or lights.
9. `actors.ts` varies bodies, skin, hair, helmets, beards, fabric wear and metal. Distant figures keep heads and hats.

### Motion and remaining limits

- `motion.ts` keys the four attacks, grip, weight shift, contact hold and parry. Walkers skirt the duel. `splats.ts`
  draws one-second marks on any target. Only sparring currently emits damage. Every third exchange blocks. Seven and
  eight get brass rims. Gathering keeps chips and sparks. The player has no damage loop.
- Close cape and robe panels follow the torso and clear the legs. The test samples 48 frames each of walking, turning,
  stopping, four strikes, fishing and parrying for all four outfits. Against the rigid clothes at `e34c301`, sampled
  breaches over 0.001 units fell from 23,299 to zero. Worst depth fell from 0.475 to zero for robes and from 0.186 to
  zero for capes. This checks mesh vertices against panels, cuffs, headwear and plates, not every edge crossing.
- Weak spots are the robe spreading wide in a full stride, abrupt distant poses, repeated desert pillars and steep
  shadow falloff beyond the map. Wet stone reflects local lights but omits passing silhouettes.
- Run `node --test apps/lab/src/old-world/*.test.ts` separately from `npm run verify`. The frame drawer offers Auto,
  Low, Medium and High. Auto samples the first 1.8 seconds and can drop a tier after a run of late frames.

### Earlier costs before the figure pass

See [the figure study](FIGURES.md) for the current costs, comparison and turntable controls.

With 1,200 residents at noon, High at 1440 × 900 submitted 407,574 triangles and 114 calls over two passes, including
184,600 triangles and 59 calls for shadows. At 390 × 844, Low, Medium and High submitted 287,053, 325,628 and 351,857
triangles in 90, 101 and 103 calls. Their textures use 2.17, 4.17 and 9.04 MiB excluding the display buffers. The
standalone Vite build totals 45,548 bytes gzipped. These are software WebGL counts. No physical phone was measured.

### Five ideas for a later pass

1. Let the giant leave deep, slowly filling impressions in the snow.
2. Reflect red capes and moving boots in shallow puddles.
3. Send a shadow across the valley as a cloud crosses the sun.
4. Let a horn call ripple through the crowd in waves of turning heads and raised weapons.
5. Cast narrow shafts through the gate as morning mist lifts.

## Earlier measurements of the market, facing north

Measured `af029d1` and `1c9bbfe` in separate runs of the same scene, first the earlier version, then the revision. Each
run used the lab dev server and Chromium 156.0.8078.79 with WebGL 2 via SwiftShader. The viewport was 390 × 844 at pixel
ratio 1. The DevTools Protocol CPU throttling rate was 4. Load `/old-world.html?skip&people=100`, then repeat with 1000
and 5000 in fresh navigations. Leave the camera fixed and the drawers closed.

Discard the first 11 rendered frames. For each of the next 40, subtract the previous animation frame timestamp. Time the
callback separately from entry to return, including simulation, drawing the interface and submitting WebGL commands.
Count indexed triangles with instance multiplicity across both indexed draw functions. Report medians and nearest-rank
95th percentiles. Triangle and call counts are medians per frame.

| Revision | Residents | Frame ms p50 / p95 | Callback ms p50 / p95 | Triangles | Calls |
| -------- | --------: | -----------------: | --------------------: | --------: | ----: |
| af029d1  |       100 |       83.3 / 116.7 |            6.2 / 11.0 |   108,667 |    32 |
| af029d1  |     1,000 |      100.0 / 133.4 |           12.7 / 27.0 |   139,385 |    32 |
| af029d1  |     5,000 |      300.0 / 499.9 |           16.1 / 26.0 |   283,227 |    31 |
| 1c9bbfe  |       100 |       83.3 / 133.4 |            6.3 / 16.6 |    64,840 |    39 |
| 1c9bbfe  |     1,000 |       99.9 / 150.0 |            7.7 / 11.5 |    78,138 |    39 |
| 1c9bbfe  |     5,000 |      233.2 / 416.7 |           14.0 / 38.5 |   138,657 |    39 |

The 1,000-resident view submits 44% fewer triangles. The renderer trades seven extra calls for skipping hidden sectors.
Frame intervals barely changed at 1,000. Software rendering misses the 16.7 ms target in all six samples. A callback can
finish long before a frame appears. Hardware frame pacing, pinch feel and sustained performance remain unverified. The
5,000 limit is the slider ceiling. This sample measures ordinary traffic. Blowing the horn brings more costumes into
close range and makes the search for empty paving more expensive.

The production HTML, stylesheet, entry module and preload helper total 66,431 bytes, 28,730 bytes gzipped separately.
The page draws its own geometry, map, lettering and icons, and synthesizes its sounds. It requests no art or audio.

## Repeatable checks

Run `node --test apps/lab/src/old-world/life.test.ts` for reachability from the square, stationary occupancy during a
5,000-resident muster and the chop, regrow and barter sequence. The default test glob omits the lab. The gallery capture
runner has no shot for this standalone entry. Inspect the page separately at 390 × 844, 844 × 390 and 1440 × 900.

Three independent viewers saw matched stills of the earlier and revised square and a short flight recording without the
design brief. They dated the revision to 2006, 2005 and 2006. All three wanted to try the horn. They also noticed the
dull sky and repeated silhouettes. The last pass lightened the horizon, varied gables and tree crowns, and reduced the
contrast between paving tiles.

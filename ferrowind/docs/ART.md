# FERROWIND art bible: Last Light

A build document. Every number is a starting value to build with and then tune against captures; where two documents
disagree about a color or a light, this one wins. Three r187 names used here were checked in `node_modules/three`.

## The look

A foundry of bone ceramic and dark iron in the last hour of sun, above a peach sea of cloud. The sun sits 18 degrees up
and rakes everything: sunlit walls are pale, decks are mid gray, shadows are long, sharp and blue, and the sky is
brightest at the horizon. The world itself is nearly colorless. Four saturated hues exist, and each means one verb:
verdigris is a surface you **ride**, magenta **flings** you, vermilion is **hostile**, gold is yours to **take**.
Enemies are the only true black in the frame. Effects are made of light with hard edges (slivers, shards, rings) and
anything hot cools from white through gold to dull red before it goes dark.

## Five laws

1. **Three values.** Squint at any frame: pale sunlit structure, mid deck and shadow, bright horizon. Nothing in the
   world is darker than 0.025 linear; enemy shells sit at 0.008. Black means enemy.
2. **Reserved hues never decorate.** World saturation stays under 25 percent and saturated pixels under 10 percent of
   the screen. No rust, no patina, no colored trim: red and teal are taken.
3. **Light is the effect.** No soft sprites, no smoke, no alpha-blended particles: additive or opaque only. White core,
   then the accent, then gone. Nothing but heat marks and cooling plates outlives 0.5 s.
4. **Pale is yours, saturated is theirs.** Player fire is the weapon accent mixed halfway to white. Hostile fire is full
   vermilion wrapped in a dark shell.
5. **Nothing finer than 0.25 m.** Surface detail is lines and plates, antialiased with `fwidth` and faded out by 60 m,
   so the world does not shimmer at 15 m/s. Noise never moves a value by more than 6 percent.

## Palette

`src/game/render/palette.ts` should export these as the single source; shaders take them as uniforms.

| Role                                                | Hex                                        |
| --------------------------------------------------- | ------------------------------------------ |
| Sky zenith, mid, horizon sunward, horizon away      | `#2B4777`, `#6C92C6`, `#FFD3A0`, `#C6B6CC` |
| Sun light, sun disc                                 | `#FFB877`, `#FFF1D6`                       |
| Fog cool, fog sunward                               | `#8FA8CC`, `#FFC596`                       |
| Cloud lit, cloud shade, station shadow on cloud     | `#FFDDBE`, `#6E7DA8`, `#566A96`            |
| Ceramic (walls), deck (floors), iron (frames)       | `#D8D1C3`, `#8A8377`, `#2A2E36`            |
| Worn steel edge                                     | `#8E9197`                                  |
| Backdrop bands near, mid, far (flat, pre-fogged)    | `#7F8FB0`, `#A9AFC6`, `#D9C4C0`            |
| **Ride**: wall-run panel                            | verdigris `#19C2A8`                        |
| **Fling**: grapple anchor, rope, jump pad           | magenta `#FF3DCB`                          |
| **Hostile**: enemy cores, bolts, telegraphs, damage | vermilion `#FF3B1F`                        |
| **Take**: pickups, molten metal, crits              | gold `#FFD24A`                             |
| Mantle edge strip, practice Target core             | chalk `#FFF6DC`, `#F2E9D0`                 |
| Enemy shell                                         | `#15141A`                                  |
| Stitch, Kickshot, Thumper, Lance accents            | `#9FE8FF`, `#FFB347`, `#9A7BFF`, `#4D7CFF` |
| HUD ink, HUD outline                                | bone `#F2EBDD`, `#10131A`                  |

Emissive strength is set per hue so that luminance, not the red channel, crosses the bloom threshold of 1.0:

| Hue       | Rest                       | Hot                                   |
| --------- | -------------------------- | ------------------------------------- |
| Verdigris | 0.35 (holds hue in shadow) | 3.0 under the runner                  |
| Magenta   | 2.0 (out of range)         | 5.0 (in range, attached, pad pulse)   |
| Vermilion | 2.5 (idle core, no bloom)  | 10 at the end of a windup, then white |
| Gold      | 2.0                        | 6.0 (fresh molten, crit spark)        |
| Chalk     | 0.5                        | 1.5 for 100 ms on a mantle            |

Computed from three's `NeutralToneMapping`: at 2 a hue keeps 87 percent of its saturation, at 5 it keeps 63 percent and
at 8 it is half white. Large areas stay low, points go hot. Vermilion and magenta are dark hues, so at rest they sit
under the bloom threshold: a core that blooms is a core about to fire, and a ring that blooms is a ring in range.

## Lighting rig

- **Sun.** One `DirectionalLight`, color `#FFB877`, intensity 3.2. The vector toward the sun is
  `(-0.611, 0.309, -0.729)`: 18 degrees up, ahead and 40 degrees left for a player facing -Z. Shadows are 3.1 times as
  long as the thing that casts them.
- **Fill.** No ambient and no hemisphere light. `scene.environment` is `PMREMGenerator.fromScene(skyScene, 0, 1, 6000)`,
  baked once from the sky dome plus a flat disc in cloud colors, so tops facing the sky go blue and undersides take
  peach bounce off the cloud. `scene.environmentIntensity = 1.0` to start; tune it against the value targets below.
- **Back fill.** In the level shader, `sunColor * 0.10 * max(dot(N, -sunXZ), 0.0) * ao`: bounced sun on walls that face
  away, so shadow sides keep their form.
- **Shadows.** `renderer.shadowMap.type = PCFShadowMap` (`PCFSoftShadowMap` is removed in r187 and warns). One static
  4096 map (2048 on low) whose orthographic camera is fitted to the playable bounds in light space plus 2 m.
  `renderer.shadowMap.autoUpdate = false`, then `needsUpdate = true` once after the level builds and on `onWorld`.
  `shadow.radius = 1.5`, `bias = -0.0003`, `normalBias = 0.05`. Only level geometry casts.
- **Actor shadows.** Enemies, pickups and projectiles near the ground get one instanced blob each: a dark blue ellipse
  (`#1B2740`, 55 percent) on the ground, 3.1 to 1 along the horizontal sun direction, offset away from the sun by the
  actor's height above ground times 3.1, faded out by 12 m of height. It is skipped where the ground is already in
  shadow (one `traceRay` toward the sun per actor per tick).
- **Baked occlusion.** At level build, faces are cut on a 2 m grid and every vertex casts 12 seeded cosine-weighted rays
  of 3 m with the simulation's `traceRay`. The result goes in a vertex attribute and multiplies indirect light only,
  never the sun. Budget 400 ms at load.
- **Flash lights.** No `PointLight` anywhere. The level and enemy shaders take two uniforms `uFlashPos[2]` (xyz, radius)
  and `uFlashColor[2]`: Lambert times `pow(1.0 - d / radius, 2.0)`. Muzzle flashes, explosions and grapple attaches
  share them, newest wins.

**Fog.** `scene.fog = new FogExp2(...)` only switches the chunk on. `<fog_fragment>` is replaced by one shared function
that every lit material uses:

```glsl
float d = dot(normalize(wpos - cameraPosition), uSunDir);
vec3 fogCol = mix(uFogCool, uFogSun, 0.35 * pow(max(d, 0.0), 2.0) + 0.65 * pow(max(d, 0.0), 8.0));
float density = 0.0035 * (1.0 + 3.0 * smoothstep(10.0, 50.0, -wpos.y));
color = mix(color, fogCol, 1.0 - exp(-density * vFogDepth));
```

That is 10 percent at 30 m, 19 percent at 60 m and 58 percent at 250 m, and the station's legs dissolve into cloud.
Additive effects multiply by `exp(-density * depth)` instead.

Value targets, linear, before the tone map: sunlit ceramic wall 0.60 to 0.70, sunlit deck 0.16 to 0.22, shadowed ceramic
0.10 to 0.14 and distinctly blue, shadowed iron no lower than 0.025, enemy shell 0.008. Check them on a capture with the
bloom off.

## Materials

### Level: one patched `MeshStandardMaterial`

One material for all level geometry, patched in `onBeforeCompile` (set `customProgramCacheKey`), `flatShading` off with
face normals in the buffer, drawn as at most 24 chunks of merged brushes so frustum culling still works.

Vertex attributes: `position`, `normal`, `aFace` (`u, v, w, h` in meters across the rectangular source face, `u` along
its longest horizontal edge), `aBake` (`ao`, `mat`). Faces that are not rectangles pass `w = h = 1000`, `u = v = 500`.
Compute `vWPos` from `modelMatrix` after `<begin_vertex>` rather than relying on `vWorldPosition`.

Hooks: albedo after `<color_fragment>`; `roughnessFactor` and `metalnessFactor` after their map chunks;
`totalEmissiveRadiance` after `<emissivemap_fragment>`; occlusion, back fill, rim and flash lights after
`<aomap_fragment>`; fog in place of `<fog_fragment>`.

Shared terms:

```glsl
float edge = min(min(vFace.x, vFace.z - vFace.x), min(vFace.y, vFace.w - vFace.y)); // meters to the face edge
vec2 g = abs(fract(vFace.xy / 2.0 + 0.5) - 0.5) * 2.0;                             // meters to a 2 m panel line
float m = min(g.x, g.y);
float seam = (1.0 - smoothstep(0.0075, 0.0075 + fwidth(m), m)) * (1.0 - smoothstep(30.0, 60.0, vFogDepth));
float plate = hash(floor(vFace.xy / 2.0) + mat * 17.0);                            // one value per 2 m plate
vec3 rim = uHorizonColor * 0.25 * pow(1.0 - max(dot(N, V), 0.0), 4.0) * ao;         // added to indirect diffuse
```

Recipes by `mat` (the level module should export these numbers as constants):

- **0 Ceramic** (walls). `#D8D1C3`, roughness 0.75, metalness 0. Seams 18 percent darker, plates vary by 3 percent, and
  the 3 cm at a face edge is 8 percent lighter: a catch-light that draws the outline of every block.
- **1 Deck** (floors). `#8A8377`, roughness 0.85. Seams, plus anti-slip dots every 0.25 m (radius 2.5 cm, 10 percent
  darker) that fade out by 25 m.
- **2 Iron** (frames, undersides, the Spire's top). `#2A2E36`, metalness 0.8, roughness 0.45, so it mirrors the sky.
  Where `edge < 0.04 * (0.5 + noise)` it is worn steel, `#8E9197` at roughness 0.3, and the edge catches the sun. Ribs
  every 1 m.
- **3 Run panel.** `#19C2A8` at 55 percent albedo, roughness 0.4, metalness 0.3, emissive 0.35, inside a 4 cm chalk
  border. Vertical rungs every 1 m, 12 percent brighter, strobe as you pass. Within 3 m of a wall-running actor
  (`uRunner`: xyz and signed speed along `u`) the rungs go to emissive 3.0 and shear into chevrons that point along the
  run; the glow fades over 300 ms.
- **4 Pad.** Deck, plus magenta chevron rings converging on the center, emissive 2.0 pulsing to 5.0 at 1 Hz.
- **5 Gym.** Ceramic with a 1 m line grid and a bolder line every 4 m, for the practice room.

Noise is one seeded 256 by 256 tiling value-noise `DataTexture` (repeat, mipmapped), sampled by face coordinates. It is
shared with the clouds and the cirrus.

### Affordance objects

- **Grapple anchor.** One instanced camera-facing quad per anchor, 1.5 m: a ring by signed distance (radius 0.6 m, 6 cm
  thick) over a 60 percent dark disc so it reads against a bright sky. In range (25 m, tested in the vertex shader) the
  ring thickens to 12 cm, goes from emissive 2.0 to 5.0 and four ticks rotate around it. Never smaller than 10 px.
- **Mantle strip.** A 6 cm chalk strip along the top edge of every ledge between 1.2 and 2.4 m above walkable floor,
  generated at level build, emissive 0.5.
- **Pickup.** A gold ingot, 0.4 m, spinning at 90 degrees a second, emissive 2.0, with a flat gold ring on the ground.

### Enemies, projectiles, plates

Unlit `ShaderMaterial`, one `InstancedMesh` per enemy kind, under 300 triangles each, flat facets. Per-instance
attributes: `iFlash`, `iWindup`. Color is
`shell + horizon * 0.5 * pow(1 - NdotV, 3) + sun * 0.06 * max(dot(N, sunDir), 0)`: an outline of sky light on a black
body, so the shape reads against dark iron as well as against haze. Faces flagged `aCore` are emissive vermilion: 2.5
idle, rising to 10 with `iWindup`. Panel seams glow vermilion at 15 percent; they are where the body will break.
`iFlash` mixes the whole body to white for 60 ms on a hit. Fog and flash lights apply.

### Viewmodel

The level recipes on real geometry: ceramic shell, iron mechanism, one accent strip at emissive 2.5. `viewScene` gets a
copy of the sun with the same world direction and `viewScene.environment = scene.environment`. One `traceRay` from the
eye toward the sun each frame gives `uSunVis`, smoothed over 80 ms, which scales that light: the gun darkens and turns
blue as you cross a shadow. Sustained fire heats the barrel tip from dull red to gold over 1.5 s and it cools in 2 s.

## Sky and backdrop

- **Dome.** One shader on an inverted sphere, drawn first, no fog. Horizon color is `#C6B6CC` turning to `#FFD3A0`
  toward the sun's azimuth (squared half-cosine); it blends to mid by 15 degrees up and to zenith by 65. The sun is an
  oversize hard disc of 2.5 degrees radius at radiance 16, with two glow lobes: `0.6 * pow(s, 200)` and
  `0.12 * pow(s, 8)`.
- **Cirrus.** The noise texture stretched 1 to 8 along the wind, thresholded into thin streaks above 20 degrees, peach
  toward the sun and mauve away. Wind blows along +X everywhere in the game: clouds, embers, pennants, streaks.
- **Cloud sea.** An opaque disc at y = -95, radius 4 km, and two alpha shells at y = -75 and -60 (one on low). Two noise
  octaves scrolling at 0.8 and 1.3 m/s give height; color is `mix(shade, lit, height)` plus a raked highlight from
  `height(p) - height(p + sunXZ * 40.0)`, so billows have lit crests and blue troughs. The shells give parallax at
  speed, which is what sells altitude.
- **Station shadow.** In the cloud shader, analytic: the Spire as a vertical capsule and the decks as two ellipses, each
  tested against the ray from the cloud fragment toward the sun. A blue stripe more than 300 m long, soft over 6 m.
- **The pour.** Molten metal falls from the lip of the Spire's horn into the cloud: a 1.5 m gold-white ribbon, emissive
  6, scrolling, 150 m tall, with a warm underglow on the cloud where it lands. It is outside the playable space, visible
  from almost everywhere, and it gives heading.
- **Backdrop.** Three depth bands at 0.6, 1.5 and 2.5 km of instanced wind masts with slow rotors (7 masts, 4 to 9 rpm)
  and tether chains dropping into cloud. `MeshBasicMaterial`, `fog: false`, one flat pre-fogged tone per band, with a
  blinking chalk beacon on each mast. A wind wheel turns on the Spire's heel.
- **Shafts and embers.** Six additive quads aligned to the sun hang under the Spire as light blades (high quality only).
  Sparse gold embers drift downwind through the playable space, 60 alive, each 2 cm.

## Post stack

`renderer.toneMapping = NoToneMapping`. The `EffectComposer` is given a `WebGLRenderTarget` with `type: HalfFloatType`
and `samples: 4`. The world renders, depth is cleared, then the viewmodel renders into the same target, so the gun
blooms and grades with the world.

1. **Bloom.** `UnrealBloomPass(resolution, 0.35, 0.6, 1.0)`: strength 0.35, radius 0.6, threshold 1.0. It already works
   at half resolution inside.
2. **Final pass**, one `ShaderPass` that is also the output pass, in this order:
    1. Speed blur: 8 radial taps toward the screen center, length 0 below 10 m/s rising linearly to 0.018 UV at 20 m/s,
       masked by `smoothstep(0.55, 1.0, r)` with `r` the distance from center over the half diagonal. The taps are
       skipped where the mask is zero. The center 55 percent is always sharp.
    2. Chromatic aberration: radial, 0 at center, up to 1.5 px at the edge with the same speed ramp; 3 px for 120 ms on
       damage or a nearby blast.
    3. Exposure 1.0, then `NeutralToneMapping` (the function from `tonemapping_pars_fragment`). Neutral holds the
       reserved hues up to a peak of 0.76; ACES pulls saturated red toward orange and AgX desaturates bright hues.
    4. Grade: saturation 1.08; split tone, shadows 6 percent toward `#1F2F4A`, highlights 4 percent toward `#FFE2C0`.
    5. Vignette 0.22 from radius 0.65. On damage it pulses vermilion for 500 ms; under 30 percent health it stays, at
       1.4 Hz, with 30 percent desaturation.
    6. `sRGBTransferOETF`, contrast 1.08 around 0.5, grain 0.025, and a half-bit dither against banding in the sky.

One uniform `uMotionFx` (0 to 1, a setting) scales blur, aberration and grain, so a player can turn them off.

**Low quality** (`settings.quality = 0`): pixel ratio 1, no MSAA, no bloom, shadow map 2048, one cloud shell, no shafts,
particle and streak counts halved, and the final pass keeps only tone map, grade, vignette, OETF and dither. Emissive
values do not change: without bloom the hot colors still tone-map toward white. If a half-float target is not
renderable, use low.

## Effects language

Speed thresholds follow `docs/FEEL.md`: run is 8.5 m/s and a wall-run holds 11, so speed effects start at 10 and are
fully on while you are on a wall. All of it lives in `fx.ts` on the render side, with its own generator, timed in
milliseconds. Building blocks, one draw call each:

- **Sparks**: 4096 instanced quads stretched along velocity, additive. Stateless: position is closed-form in the vertex
  shader from spawn position, velocity, spawn time and gravity, and a bounce is `floorY + abs(y - floorY) * 0.4`. The
  CPU writes only on spawn into a ring. Color runs white, accent, dull red over the life.
- **Shards**: 128 instanced opaque plates (one slab shape, per-instance scale, spin and color), simulated on the CPU.
- **Streaks**: 64 instanced ribbons for tracers and the rope. **Rings**: 32 flat or camera-facing ring quads.
- **Heat marks**: 256 instanced decals in a ring buffer. Each is born gold-white (emissive 6), cools to dull red by 0.6
  s, shows a thin temper halo of straw then blue until 3 s, and stays as a dark scorch until recycled.

| Event                     | What you see                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `jump` ground, slide      | Nothing. The camera and the sound carry it                                                                                                       |
| `jump` double             | A chalk ring under the feet, 0.6 m, 120 ms                                                                                                       |
| `jump` wall               | Six sparks off the wall and the panel's rungs flash at the kick point                                                                            |
| `land`                    | Above 8 m/s of impact: a flat 1.2 m ring in the surface color, 150 ms, and chips by impact                                                       |
| Sliding                   | Gold grind sparks thrown back from the contact point, 30 a second at 12 m/s, more with speed                                                     |
| Wall-running              | Rungs light and shear under you; grind sparks at the wall contact, 20 a second                                                                   |
| `mantle`                  | The chalk strip flashes to 1.5 for 100 ms; four chips                                                                                            |
| Speed                     | From 10 m/s, up to 40 wind streaks along velocity at the frame edges; above 16, muzzle contrails                                                 |
| `grappleFire`             | A 24-segment magenta ribbon flies out with a 0.25 m wave on it                                                                                   |
| `grappleAttach`           | The wave snaps flat in 120 ms, the ring pops to 1.6 times its size with a 6 m flash light; then pulses run hand to anchor, brighter with tension |
| `grappleRelease`          | The ribbon whips back in 100 ms and breaks into eight slivers                                                                                    |
| `fire` Stitch             | A 20 ms four-point flash; a 3 m pale ice streak on every shot at 300 m/s, fading in 60 ms                                                        |
| `fire` Kickshot           | A 20 ms eight-point flash, nine pale amber slivers, an 8 m flash light, a chip ring at your feet                                                 |
| `fire` Thumper            | The shell is a pale violet core in a bone case, leaving one ring every 2 m                                                                       |
| `chargeStart`, Lance      | Motes converge in the fork's gap as it goes blue to white. The shot: a white core in a blue helix, 400 ms, thicker the faster you were           |
| `impact`                  | Ceramic and deck: chips in the surface color. Iron: sparks that bounce once. Always a heat mark                                                  |
| `hit`                     | The enemy flashes white for 60 ms; 6 to 14 sparks leave along the reflected shot                                                                 |
| Crit                      | The same in gold, plus a gold ring at the core                                                                                                   |
| `enemyDie`                | See below                                                                                                                                        |
| `explosion`               | A faceted sphere, white 30 ms then accent 80 ms; a ground ring to the radius in 120 ms; 24 sparks; a heat mark                                   |
| `enemySpawn`              | A 6 m vertical vermilion line that collapses into the body over 250 ms, with a ground ring                                                       |
| Warden windup             | A thin vermilion aim line for 300 ms, then a bolt: vermilion core, dark shell, 1.5 m tail                                                        |
| Bellows shot              | A black shell with a vermilion seam; a vermilion ring at the landing point closes as it falls                                                    |
| `actorHurt`               | Post and HUD only: aberration, vermilion vignette, a vermilion arc toward the source                                                             |
| `actorDie`, `actorSpawn`  | Exposure and saturation fall for 400 ms; a respawn opens one stop over and settles in 250 ms                                                     |
| `weaponSwitch`, `dryFire` | The accent strip wipes on in 120 ms; it blinks dim twice                                                                                         |

**The death**, the most important 300 ms in the game. On the killing hit the core overloads to white and holds through
the 40 ms hit stop. Then the shell breaks along its seams into 8 to 14 plates thrown along the shot direction, plus the
shot's knockback, each plate edged in gold that cools to black over 4 s where it comes to rest. The core leaves an
expanding vermilion ring (2 m, 200 ms) and drops as a gold ingot: the pickup. A heat mark stays on the ground.

## Traversal color code

| You see                             | It means                           | Promise the level keeps                              |
| ----------------------------------- | ---------------------------------- | ---------------------------------------------------- |
| Verdigris panel with a chalk border | Wall-run here                      | At least 5 m long and 3.5 m tall, parallel to travel |
| Magenta ring                        | Grapple point; solid when in range | Hookable, ahead and above, 12 to 20 m from take-off  |
| Magenta chevrons on the floor       | Jump pad                           | Always throws you the same way                       |
| Chalk strip on an edge              | You can mantle this                | The ledge is 1.2 to 2.4 m up                         |
| Gold                                | Pick it up                         | Never a hazard                                       |
| Vermilion                           | It will hurt you                   | Never on anything friendly or inert                  |
| Ribbed dark iron wall               | No wall-run (`SURF_NOWALLRUN`)     | Verdigris never appears on such a surface            |

The HUD may use a reserved hue only with the same meaning.

## Enemies

Black shell, sky-light outline, one vermilion core that is also the weak point. Role is told twice: by silhouette at 60
m, and by the shape of the core for anyone who cannot rely on hue. The mesh must enclose the hit capsule.

| Kind    | Silhouette                                          | Core shape              | Telegraph                                    |
| ------- | --------------------------------------------------- | ----------------------- | -------------------------------------------- |
| Stoker  | Low forward wedge, 1.4 m, two blade arms swept back | Diagonal slash          | Core ramps for 200 ms, the arms' edges light |
| Warden  | 2.4 m pillar with a T head                          | Vertical slit           | Aim line for 300 ms                          |
| Bellows | Squat drum 1.6 m wide with an offset chimney        | Ring around the chimney | The chimney glows, then the landing ring     |
| Mote    | 0.6 m diamond inside a thin ring                    | Dot                     | The ring brightens and tilts toward you      |
| Target  | Flat disc with two rings; chalk core, not vermilion | Bullseye                | None: it never attacks                       |

Every attack shows its core going white for the last 60 ms. A flinch is a 150 ms kick along the shot.

## Weapons

Viewmodels stay below the crosshair line and inside the lower right fifth of the screen; flashes never cover the aim
point. Ceramic shell, iron mechanism, one accent strip. Each must be recognizable as a black cutout.

| Weapon   | Silhouette                               | Accent    | Signature                                      |
| -------- | ---------------------------------------- | --------- | ---------------------------------------------- |
| Stitch   | Long, thin, slotted rail                 | `#9FE8FF` | The slots strobe with each shot                |
| Kickshot | Short fat twin block with two huge bores | `#FFB347` | The whole block slams back; the bores stay hot |
| Thumper  | A drum under a stub barrel               | `#9A7BFF` | The drum indexes a sixth of a turn per shot    |
| Lance    | A split two-prong fork                   | `#4D7CFF` | Charge burns in the gap and the prongs spread  |

## HUD

DOM, drawn with lines and type only. Condensed capitals with tabular figures:
`font: 600 14px "Bahnschrift", "DIN Condensed", "Roboto Condensed", "Arial Narrow", sans-serif`, letter spacing 0.08 em.
Bone `#F2EBDD` with a 1 px `#10131A` outline (`text-shadow` in four directions). No filled panels, boxes or gradients
during play.

- Crosshair: a 2 px dot and four 6 px ticks that open with bloom. Hit marker bone, 130 ms; kill marker vermilion at 1.5
  times the size, 280 ms; crit marker gold.
- Speed is the hero number, directly under the crosshair, with a thin arc ticked at 8.5, 11, 14 and 16 m/s. The arc is
  bone, and gold above 14.
- Health bottom left and ammo bottom right as a number over a thin line. Weapon accents color the ammo line. Grapple
  readiness is a small magenta ring beside the crosshair; the wall-run timer is a verdigris line that drains.
- Damage direction is a vermilion arc at 30 percent of screen height. Time-trial splits are bone, gold when ahead.
- Menus may use one filled `#10131A` panel at 80 percent with the same type. The shift log is that panel as a clipboard:
  a clip in bone lines at its top and a rule under each entry. Its way in hangs under the build stamp, bottom right.

## Frame budget

The frame is 4.17 ms at 240 Hz. These are targets and are not measured: nothing in this session can measure a GPU.

| Item                                                     | Draws    | Notes                                      |
| -------------------------------------------------------- | -------- | ------------------------------------------ |
| Level chunks                                             | up to 24 | Under 200k triangles after the 2 m cut     |
| Sky, cloud sea, backdrop, pour, shafts                   | 8        | No fog, no lights                          |
| Anchors, strips, pickups, blobs                          | 4        | Instanced                                  |
| Enemies, projectiles                                     | 7        | One instanced mesh per kind                |
| Sparks, shards, streaks, rings, heat marks, wind, embers | 7        | Additive or opaque, never sorted           |
| Viewmodel and flash                                      | up to 7  |                                            |
| Bloom and final pass                                     | 14 quads | Half resolution and below, except the last |

- At most 120 draw calls and 250k triangles in view. One directional light, zero point lights, zero shadow passes per
  frame.
- Targets: 0.8 ms of CPU to submit, 2.5 ms of GPU at 2560 by 1440 on a mid-range desktop card.
- Nothing allocates per frame. Call `renderer.compileAsync(scene, camera)` at load for both scenes and spawn one of
  every effect off screen, so no shader compiles during play.
- Every material here must run on the software renderer the capture tool uses: WebGL 2 core plus float color buffers.

## The first screenshot

The frame to aim for, and the first capture to judge the art by. Field of view 105, 16 by 9.

- Mid wall-run with the verdigris panel filling the right fifth of the frame, rungs lit and sheared under the runner,
  grind sparks streaming back from the contact point. The camera is rolled 12 degrees away from the wall.
- The sun is low on the left, just inside the frame. Long blue shadows rake left to right across a bone deck below.
- The Anvil Spire stands on the left third, backlit and rim-lit, its top third iron against the sky, the pour falling
  from its horn into peach cloud, light blades under it, and its shadow a long blue stripe across the cloud sea.
- A magenta anchor ring sits at the upper right third, over the gap ahead, solid because it is in range.
- A Stoker is on the far platform just right of center: a black wedge with a vermilion slash, cut out against the haze.
- The Stitch is at lower right, slots lit, one pale ice streak leaving it. Wind streaks at the frame edges.

Squint: three values and four accents. Shrink it to 320 px wide: the Spire, the panel, the ring and the enemy must still
read.

## What the level owes the art

- Spawn at the +Z end facing -Z with the Spire ahead, so the first view is the backlit Spire and the sun.
- Routes run across the light, not along it. The sun side of the station stays open: no tall mass within 30 m of the
  sunward edge, so shadows fall across play, not over all of it. At least 40 percent of deck is sunlit.
- The Spire is 2.5 to 3 times taller than anything else and asymmetric: a horn cantilevered toward +X, a square heel
  toward -X, the top third iron. Its shadow crosses the arena on one diagonal.
- Walls are ceramic, floors are deck, frames and undersides are iron. One hero gap jumps straight toward the sun.

## Decisions

- **Winner: Last Light** (light-first). It gives the strongest single frame, its three-value structure is what makes
  enemies and routes read at speed, and nearly all of its cost is paid once at load.
- From the screenprint proposal: `NeutralToneMapping` in place of AgX; one hostile hue with role told by core shape;
  black reserved for enemies; pale player fire against saturated hostile fire; hard-edged effects with no soft
  particles; flash lights as uniforms; flat pre-fogged backdrop bands; the oversize sun; the dark disc behind an anchor.
- From the temper proposal: heat that cools (heat marks, plate edges, barrels); grind sparks from slides and wall-runs;
  the pour as a heading beacon; the core that drops as the pickup; embers that show the wind; an off switch for motion
  effects.
- Rejected: a dark iron world (black enemies vanish in it); a shadow map re-rendered as you move (a hitch every half
  second at speed); a separate hue per enemy and a lime pad (too many hues near each other); rust and patina (they spend
  the reserved hues); triplanar metal with three fetches a fragment.

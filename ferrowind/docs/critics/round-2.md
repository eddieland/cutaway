# Critic round 2: the grey room, second pass

Three critics reviewed the build after the round 1 briefs landed. This file keeps the findings that survived the lead's
spot-check against the code and the frames in `.captures/`, then gives one brief per owner. Line numbers are from the
tree as reviewed; find the symbol if they have moved.

## Movement by numbers, round 2

### M1 First grapple on the run is a dead click (major)

Headless, gym field spawn, W held 40 ticks, then grapple held 120 ticks. Running at pitch 52: attached 6 ticks, cooldown
47, exit 8.50 m/s on 8.50 entry. Pitch 56: attached 10 ticks, exit 8.50. Standing still with the same aim: attached 86
to 89 ticks, exit 10.97 to 13.09 m/s. The hook flies 35 ticks; the player runs about 2.4 m in that time and the
eye-to-anchor line then crosses the first gantry beam.

Checked: `holdGrapple` (`player.ts:1270-1287`) counts blocked ticks from the first tick attached and calls
`releaseGrapple(w, a, true)` at `MOVE.grappleBlockedTicks` 6. The grappleable test the fix needs already exists at
`player.ts:1129`. Kept as the critic wrote it.

### M2 Slide-hop into a wall with crouch held refuses the wall-run (major)

Crouch released on the jump: 102 wall ticks, 11.00 m/s. Crouch held through the jump: 0 wall ticks, 7.50 m/s, and no
event, sound or HUD cue.

Checked: `tryWallAttach`, `player.ts:754`, `if ((buttons & BTN_CROUCH) !== 0 || a.grapple === GRAPPLE_ATTACHED) return`.
The critic reports the exit is already edge-based (`pressed & BTN_CROUCH`, line 911). Kept.

### M3 A jump 0.2 m from a wall scrapes for 13 ticks before attach (major)

Jumped 1.0 m out at 30 to 75 degrees: 8.11 m/s at attach, 10.20 on the wall. Jumped 0.2 m out: attach is always tick 13
and the hull grinds until then: 30 degrees 7.36, 40 degrees 6.51, 50 degrees 5.46, 60 degrees 4.25 (under
`wallMinSpeedMps` 5.0, no attach).

Checked: `wallGroundClearM` 0.6 gate at `player.ts:803-806`; `hs` tested at 757-758 and `keep` at 833 both use the
scraped speed; `carrySpeed` holds the peak for `mantleCarryTicks` 36, which covers the 13 ticks. Kept.

### M4 A hop pressed late still pays friction from the first grounded tick (major)

Slide-hop at 11.25 m/s. Pressed 1 to 14 ticks early: 11.25 kept. 1 tick late: 10.69. 3 late: 9.65. 5 late (42 ms): 8.71.
7 late: 8.50, the slide boost is gone.

Checked: `player.ts:480`, `lazyWait` needs `BTN_JUMP` held; `jumpBufferTicks` is 14, nothing on the late side. Kept at 3
ticks, no more: a wider grace makes every landing ice.

### M5 The no-raw-input spike filter can eat the first event of a flick (minor, read from code)

`input.ts:42` `SPIKE_COUNTS = 500` with `SPIKE_RATIO` 8; from rest `before` is 0, so any first event over 500 counts is
dropped. At 0.022 degrees per count that is 11 degrees in one frame, an ordinary fast flick at 60 Hz. Only on the
fallback path (`game.rawMouse` false). Kept as a one-number change; nobody reproduced it.

## Gun feel and hit feedback, round 2

### G1 The Lance has no beam on screen (major)

`fire-lance-after.png`: a kill ring and a gun; between the barrel tip near (725,385) and the hit at (640,372) there is
no line. The lead looked at the frame and agrees.

Checked: `fx.ts:387-388`, `nearFade = smoothstep(0.5, 6.0, -mv.z)` is folded into `vMisc.z`, and line 427
`col *= vMisc.z` multiplies core and helix alike. The beam branch (lines 416-425) never reads `vCol.a`, so the alpha is
free to carry the fade. Kept.

### G2 A Thumper blast's first frame is a small knot and a blown-out wall (major)

`explosion-burst.png`: the lead recounted the right wall region (x 750-1280, y 100-400): 17,509 pixels at 245 or more,
11.0%. The blast itself is a soft haze about 50 px wide.

Checked: `fx.ts:1551` `blast(0.12, 0.5, BLAST_S, BLAST_WHITE_S, c, 10)`; `level.ts:104` `FLASH_EXPLOSION` strength 3.0.
Kept, split across two owners.

### G3 Every kill is the same chalk bubble, whichever weapon made it (major, round 1 finding 2.6 again)

Killing tick, pixels at 245 or more near the crosshair: 2626 for a Stitch round, 2611 Kickshot, 3055 Lance. The ring in
`fire-lance-after.png` is about 190 px across around a 70 px target.

Checked: `enemies.ts:1451-1452`, both `addPop` calls take no weapon; `SHOCK_R0` 0.4 and `SHOCK_R1` 2.0 are constants;
`THROWS` already differs per weapon. Kept, cut into two edits.

### G4 No kill in the grey room can stop the clock (major, round 1 finding 2.7 again)

Checked: `main.ts:309`, `if (e.actor !== game.localActor || e.kind === ENEMY_TARGET) break` runs before both stop
branches, and the room spawns only Targets. FEEL 4.3 row "Hit stop, none" says this is on purpose. Kept anyway; see the
argument.

### G5 The grapple pip sits in the firing lane (minor)

Checked on three frames: the magenta ring at (702,421) sits between the muzzle and the crosshair with every weapon, and
inside the blast haze in `explosion-burst.png`. `reticle.ts:70` `GRAPPLE_X = 62`. Kept.

## Screen language and readability, round 2

### S1 Shaded floor is crushed to near-black (major)

The lead re-read `spawn.png`: (300,520) is (23,32,43), luma 31; (600,510) luma 40; sunlit floor at (300,450) luma 119;
shaded wall at (1000,300) luma 114; sunlit wall at (1200,150) luma 190. A floor shadow is nearly four times darker than
the shaded wall standing on it, and the 1 m grid is gone inside it.

Checked: `level.ts:37` floor `0x5f5d59`, `level.ts:295` `reflectedLight.indirectDiffuse *= lvAo;`. Kept; the predicted
numbers are the critic's and were not captured.

### S2 Esc then a quick Resume is silently eaten for 1.5 s (major, read from code)

Checked: `input.ts:201`, `lockFailed` returns bare inside `RELOCK_COOLDOWN_MS` 1500 while the footer still pulses "Click
anywhere to resume". Kept; needs a person in Chrome and Firefox.

### S3 The title screen teaches nothing (major)

Checked: `menu.ts:69-71`, the footer is one line, and the bindings live a menu deeper. Kept as one legend line.

### S4 Sensitivity slider step is too coarse; Field of view does not say which (major)

Checked: `menu.ts`, `slider('Sensitivity', SETTINGS_RANGES.sensitivity, 0.05, ...)`; at 0.55 to 1.1 one step is 4.5 to
9% of turn distance. The FOV row reads `Field of view`. Kept the step and the label; numeric entry is not asked for.

### S5 The sun disc is the brightest thing in a look-up-and-grapple frame (minor)

The lead re-read `grapple-throw.png`: (410,288) is (255,255,255) and (330,285), 80 px out, is still (224,218,221).
`level.ts:131`, disc term `16.0 * smoothstep(0.99895, 0.99915, s)`. Kept, last in its brief.

## Thrown out

- First paint is an empty dark page: read from `index.html`, not timed, and no owner holds that file. Not this round.
- Numeric sensitivity entry and a wider relock redesign: more than a few minutes each.

## The lead's argument for round 2

Every code citation I checked was exact, and the three pixel claims I re-measured matched to the digit, so I did not
bargain numbers down. I cut scope instead. The four movement findings share one fault: the sim punishes what a hand does
(running while hooking, holding crouch, jumping late or close). All four stay, tests included, in that order.

The hit-stop guard contradicts FEEL 4.3, which exempts Targets on purpose. I side with the critic: the grey room exists
to tune feel and only spawns Targets, so the exemption makes the heaviest layer untunable. The guard goes and the FEEL
row follows.

The Lance beam and the kill pop are round 1 fixes that overshot or half-landed; both are shader or constant edits. The
floor-shade fix is a prediction, so it carries a check and a fallback value. The relock retry and the spike threshold
are read from code only; they are cheap, but a person must confirm the first in a real browser.

Rejected: the first-paint placeholder (untimed, unowned file). Camera and audio drew no surviving findings.

## Task briefs for round 2

### Owner: sim

1. `player.ts` `holdGrapple` (lines 1280-1284): when `++a.grappleBlockedTicks >= MOVE.grappleBlockedTicks`, test the
   blocker as line 1129 does (`tr.allSolid || tr.brush < 0 || flags & SURF_NOGRAPPLE`). If it is grappleable, copy
   `tr.endpos` into the anchor, set `a.grappleBlockedTicks = 0`, refresh any stored rope length, and do not release.
   Otherwise release as now. Test in `player.test.ts`: field spawn, run 40 ticks, pitch 52, hold grapple 120 ticks;
   expect attached 30 ticks or more and exit speed above 8.50.
2. `player.ts:754` `tryWallAttach`: change the condition to `if (a.grapple === GRAPPLE_ATTACHED) return`. Confirm the
   hull stands on attach. Test: slide, jump 1 m from the wall with crouch held; expect `wallRunning` true. In
   `docs/FEEL.md` line 216 delete `crouch not held, `; in row 377 ("Hit stop, none") delete
   `, and kills of a practice Target` (main-input edit 1 changes that behavior).
3. `player.ts` `tryWallAttach`: after `hs` (line 757) add `const entry = hs > a.carrySpeed ? hs : a.carrySpeed`. Line
   758 becomes `if (entry < MOVE.wallMinSpeedMps || hs < 0.01) return`. Line 833 becomes
   `const keep = MOVE.wallKeepFraction * entry`. Test: 50 degrees, jump 0.2 m out, on-wall speed within 0.5 m/s of the
   1.0 m case (10.20).
4. `tuning.ts`: add `landGraceTicks: 3` beside `lazyHopTicks`. `player.ts:481`: change to
   `if (!lazyWait && a.groundTicks >= MOVE.landGraceTicks) friction(a)`. Test near `player.test.ts:263`: a hop pressed 2
   ticks late keeps 11.25; pressed 6 ticks late does not. Add the `landGraceTicks` row to `docs/FEEL.md`.

### Owner: main-input

1. `main.ts:309`, `case 'enemyDie'`: change the guard to `if (e.actor !== game.localActor) break`. Leave the weapon
   branches alone (the Stitch still never stops the clock). Remove the `ENEMY_TARGET` import if it is now unused.
2. `input.ts` `lockFailed` (line 201): replace the bare `return` in the cooldown branch with one queued retry. Add
   `let retryQueued = false`. In the branch: `if (retryQueued) return`, `retryQueued = true`, then
   `setTimeout(() => { retryQueued = false; if (!locked && !lockPending && game.paused) requestLock() }, waitMs + 20)`
   with `waitMs = RELOCK_COOLDOWN_MS - (performance.now() - lastExitMs)`. Use the module's own names for the locked
   state. Report that a person must confirm it: Esc, click within half a second, play resumes without a second click.
3. `input.ts:42`: `SPIKE_COUNTS = 500` to `SPIKE_COUNTS = 2000`. Extend the comment above it: a flick's first frame from
   rest can pass 500 counts at 60 Hz; the lock warp it guards against is far larger.

### Owner: fx-enemies

1. `fx.ts` `STREAK_VERT` (lines 383-388): take `nearFade` out of `vMisc.z` (leave `exp(-uFog * max(-mv.z, 0.0))`) and
   send it in the alpha: `vCol = vec4(aC.rgb, kind < 0.5 ? bright : nearFade)`, computing `nearFade` first. In
   `STREAK_FRAG`'s beam branch multiply the white core line (418) by `vCol.a` and the helix line (425) by
   `max(vCol.a, 0.4)`. Check `fire-lance-after.png`: a blue line 2 px or wider from barrel tip to hit; in
   `fire-lance-flash.png` the target silhouette still shows.
2. `fx.ts:1551` `explosion()`: `blast(0.12, 0.5, BLAST_S, BLAST_WHITE_S, c, 10)` to
   `blast(0.3, 0.6, BLAST_S, BLAST_WHITE_S, c, 10)`. Check `explosion-burst.png`: a white core 120 px or wider at 9 m.
3. `enemies.ts`: add `size: number` to `Throw`. Values: `THROW_DEFAULT` 0.8, Stitch 0.5, Kickshot 0.8, Thumper 0.9,
   Lance 1.0. In `onDie` (lines 1451-1452) multiply `across1` and `up1` of both pops by `t.size` (1.7 and 0.75 become
   `1.7 * t.size` and `0.75 * t.size`), and skip the white core pop when `weapon === WEAPON_STITCH`. Check
   `kill-hit.png`: under 1000 pixels at 245 or more near the crosshair.
4. `enemies.ts`: add `const sSize = new Float32Array(SLOT_MAX)` beside `sCrit`, set `sSize[i] = t.size` in `onDie`, and
   at line 1287 use `SHOCK_R1 * sSize[i]` in place of `SHOCK_R1`. Check `kill-after.png`: ring under 110 px across;
   `fire-lance-after.png` unchanged.

### Owner: hud

1. `reticle.ts:70`: `GRAPPLE_X = 62` to `GRAPPLE_X = -62`. Check any fire frame: no magenta ring between the muzzle and
   the crosshair.
2. `menu.ts`: after `foot.appendChild(footAction)` (line 71) append `el('div', 'fw-legend', text)` with the text
   `WASD move \u00b7 Space jump \u00b7 Shift slide \u00b7 Mouse 2 grapple \u00b7 1-4 weapons \u00b7 Esc pause`. Read the
   key names from the bindings table if they differ. `style.ts`: add
   `.fw-legend { margin-top: 0.9em; letter-spacing: 0.12em; color: rgb(242 235 221 / 80%); }`.
3. `menu.ts`: the Sensitivity `slider` step `0.05` to `0.01`. Rename the row label `'Field of view'` to
   `'FOV, horizontal'`.

### Owner: renderer-level

1. `level.ts`: add `const FLOOR_SKY = 1.0` beside the `FILL_*` constants. In `LEVEL_LIGHT` (line 295) change
   `reflectedLight.indirectDiffuse *= lvAo;` to
   `reflectedLight.indirectDiffuse *= lvAo * (1.0 + ${FLOOR_SKY.toFixed(2)} * max(lvN.y, 0.0));`. Check `spawn.png`:
   (300,520) at luma 60 or more and at least 30 under the sunlit floor at (300,450); sunlit floor to sunlit wall at
   (1200,150) stays at or under 0.5 linear. If the sunlit floor goes over, use 0.7.
2. `level.ts:104`: `FLASH_EXPLOSION` `strength: 3.0` to `strength: 1.5`. Check `explosion-burst.png`: under 1% of the
   region x 750-1280, y 100-400 at 245 or more (it is 11.0% now).
3. `level.ts:131` `lvSky`: `16.0 * smoothstep(0.99895, 0.99915, s)` to `6.0 * smoothstep(0.99895, 0.99915, s)`, and
   `0.6 * pow(s, 200.0)` to `0.3 * pow(s, 200.0)`. Check `grapple-throw.png`: (330,285) at luma 170 or less (it is about
   219 now) and the lattice bars beside the disc visible.

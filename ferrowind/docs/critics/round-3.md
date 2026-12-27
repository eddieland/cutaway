# Critic round 3: the grey room, third pass

Three critics (audio mix, camera and motion, first two minutes of play). The lead spot-checked each finding against the
code and the frames in `.captures/`. Line numbers are as of this round.

## Surviving findings

### Audio critic

- **A1 Confirms go through the glue compressor (major).** Confirmed: `feedback.connect(mix)` at `audio.ts:276` and
  `mix.connect(glue)` at line 239. The header at line 7 says a confirm is never ducked or muffled, which is true of
  `duck` and `muffle` only. `flushHits` fires 25 ms (`HIT_CONFIRM_DELAY_S`) into the gun's own gain reduction. The 11 to
  13 dB figure is the critic's static-curve arithmetic, not a listening test.
- **A3 Loop gains are written as `.value` once a frame (major).** Confirmed: lines 1010, 1028 to 1031, 1042 to 1045,
  1055, 1056, 1070, 1071, 1088 and 968. `smooth()` moves 43% of the way in one frame at tau 0.03 s and 60 Hz, so each
  write is a step. Scoped below to the seven fast or pitched gains; wind, wall and hums move slowly enough to wait.
- **A4 The kill duck is a one-sample step (minor).** Confirmed: `duckWorld` line 518 is
  `duck.gain.setValueAtTime(gain, t)`, called from lines 551 and 555.
- **A5 The heartbeat ignores the SFX slider (minor).** Confirmed: `heartGain = silentGain(live)` at line 811, and the
  SFX volume is on `world.gain` and `feedback.gain` only (lines 283 and 284).

### Camera critic

- **C3 The slide does not tip the view (major).** `slide.png` at 10.9 m/s has a level horizon. `SLIDE_REST_DEG = 1.5`
  and `SLIDE_DROP_M = 0.035` (`camera.ts:155`, `:173`), while the viewmodel rolls 22 degrees into the same slide. FEEL
  4.4 allows up to 4 degrees while sliding.
- **C4 The grapple attach has almost no camera event (minor).** `TUG_PITCH_DEG = 0.8`, `TUG_DROP_M = 0.025`,
  `TRAUMA_GRAPPLE = 0.08` (lines 185, 188, 229); trauma is squared, so 0.08 is 0.009 degrees of shake. Rests on the
  constants: the tug's own frames are not in `seq/grapple` at 167 ms spacing.
- **C5 Speed lines vanish over the pale walls (minor).** Confirmed cause, which the critic had only inferred:
  `SPEED_FRAG` writes `vec4(col, 0.0)` into a `OneFactor` / `OneMinusSrcAlphaFactor` blend (`fx.ts:682`, `:858`), which
  is purely additive, and bone added to a cream wall is invisible. About 6 of 24 drawn lines read in `straight.png`.

### First two minutes critic

- **P1 No step-down snap (major).** Confirmed in `probeGround` (`player.ts:392`): the only probe is `groundProbeM` 0.03
  m and the kick-off test rejects any down-slope entered from the flat; the not-ground branch ends the slide. The
  critic's headless run gave 54 air ticks down seven 0.25 m steps and one `land` of impact 8.9.
- **P2 Esc then Enter reopens the panel (major).** Confirmed: `closePanel` (`menu.ts:397`) returns focus to
  `openButton`, the Escape case (line 459) does nothing else, and the foot text (lines 70, 506) never names Enter.
- **P3 Hurt pulse and low-health vignette are drawn twice (major).** Confirmed: DOM `.fw-hurt` and `.fw-vignette`
  (`hud.ts:101`, `HURT_S = 0.4`) on top of the post pass (`renderer.ts:535`, `HURT_S = 0.5`). No capture shows damage.
- **P5 A click beside an open panel resumes the run (minor).** Confirmed the part the critic could not: `.fw-menu` is
  `pointer-events: none` (`style.ts:115`), so the click reaches the canvas and `input.ts:343` calls `game.play()`.

## Thrown out or deferred

- **A2 Stitch at 0.6 to restore the gun hierarchy.** A balance change argued from arithmetic. Once A1 takes the confirms
  out of the glue the worst harm is gone; the threshold retune and the Stitch level wait for ears.
- **A6 Sliders are set in silence.** Silence in the pause menu is a choice, and the critic did not check how the panel
  is reached. Not this round.
- **C1 Only 8 sequence frames exist.** True, and it limits every camera finding, but it is capture tooling, which no
  owner here holds. The lead regenerates `--seq wallrun`, `slide`, a firing shot and a landing before round 4.
- **C2 Kickshot kick not visible between flash and after.** Two readings and no way to tell them apart from two stills;
  the fix offered is in `tools/`. Carried to round 4 with the new sequences.
- **P4 Settings panel scrolls at 720p.** Read from CSS with no frame of the menu; `nowrap` on a row that does not fit is
  a guess. Needs a capture of the panel first.
- **P6 Ranking of the remaining Status items.** Agreed: no change. The up-ramp crest launch stays on purpose.

## The lead's argument

The audio critic is right about routing and wrong about scope. Taking the confirms out of the compressor, gliding the
loud loops and softening the duck are certain from the code; turning the Stitch down and playing music in the menu are
mix opinions nobody has listened to. The camera critic's best finding is about evidence, not the camera: eight frames
cannot judge a 25 ms kick, so I accept only what constants and one still support (a flat slide, a silent grapple bite)
and take values below the critic's, since the tug's trauma should not exceed a hit's by much. The speed lines are a real
bug the critic guessed at: the blend is additive, so the fix is alpha, not width. The third critic found the one thing a
player feels in the first ramp, and it is the riskiest edit here: it goes in behind a test and comes out if a metrics
band moves. The doubled hurt overlay is deleted, not hidden. Nothing for the renderer, the level or the input files this
round.

## Briefs

### Owner: sim

1. `src/sim/player.ts`, `probeGround`: after the slim-hull block and before `const n = tr.normal`, add
   `const stick = was && vel.y <= MOVE.kickOffSpeedMps`. If `stick && !found`, set `p0` to `pos.y - MOVE.stepHeightM`
   (0.46), re-trace the full hull (`HULL_MINS`, `hullOf(a)`), and set
   `found = tr.fraction < 1 && !tr.startSolid && tr.normal.y >= MOVE.walkNormalY` and `snap = true`.
2. Same function: change the kick-off test to `found && (stick || into <= MOVE.kickOffSpeedMps)` where `into` is the
   existing dot of `vel` and `n`. In the `was` branch, when `stick` and that dot is not zero, remove the normal
   component from `vel` and rescale `vel` to its length before the clip (use `Math.sqrt`, no allocation), so the
   slide-ramp number is not taxed.
3. Add a test beside `player.ts`: a 2 m platform, then 7 steps of 0.25 m rise and 0.5 m run, W held at 8.5 m/s. Assert
   no `land` event and `airTicks === 0` for the whole descent, and with crouch held that `a.sliding` is still true at
   the bottom. Run `npm test` and `npm run metrics`. If the ramp-launch or slide-ramp band moves, revert edits 1 and 2
   and report; do not widen a band.
4. `docs/FEEL.md` section 2.4, rule 4: add one sentence saying a grounded actor with `vel.y <= 0.25` m/s stays on ground
   that drops up to `stepHeightM` (0.46 m), so "leaving the ground" no longer ends a slide at a down-crest.

### Owner: audio

1. `src/game/audio/audio.ts:276`: `feedback.connect(mix)` becomes `feedback.connect(trim)`. Correct the header diagram
   (lines 7 and 8): feedback joins after the glue, and a confirm is never ducked, muffled or compressed.
2. Add once, in the same scope as `settingsChanged`:
   `function glide(p: AudioParam, v: number): void { p.setTargetAtTime(v, ctx.currentTime, 0.012) }`. Replace the
   `.gain.value = x` writes with `glide(node.gain, x)` at lines 1010 (`live`), 1042, 1044, 1045 (`slideHissGain`,
   `slideGrindGain`, `slideRingGain`), 1070, 1071 (`reelGain`, `ratchetGain`) and 1088 (`chargeGain`). Leave line 242
   and every frequency, pan, wind, wall and hum write as it is.
3. `duckWorld`, line 518: `duck.gain.setValueAtTime(gain, t)` becomes `duck.gain.setTargetAtTime(gain, t, 0.004)`. Keep
   the three lines around it.
4. `heartbeat`, line 901: `const peak = 0.26 * level * clamp(game.settings.sfxVolume, 0, 1)`.

### Owner: camera-viewmodel

1. `src/game/render/camera.ts`: `SLIDE_REST_DEG` 1.5 to 3 (line 155) and `SLIDE_DROP_M` 0.035 to 0.06 (line 173).
   `SLIDE_STEER_DEG = 4` stays, so steering still wins.
2. Same file: `TUG_PITCH_DEG` 0.8 to 1.6 (line 185), `TUG_DROP_M` 0.025 to 0.045 (line 188), `TRAUMA_GRAPPLE` 0.08 to
   0.2 (line 229; `TRAUMA_HURT` is 0.15). Run `npm test` in case a camera test pins the old values.

### Owner: fx-enemies

1. `src/game/render/fx.ts`, `SPEED_FRAG` (lines 680 to 682): compute
   `float k = edge * vK.y * max(sin(vK.x * 3.14159), 0.0);`, then `if (k < 0.002) discard;`, then
   `gl_FragColor = vec4(uColor * (0.6 * k), 0.9 * k);`. With the premultiplied blend this darkens a streak over a pale
   wall and still brightens it over a dark floor. Recapture `straight.png` (16.1 m/s): expect 15 or more legible lines.
   If the streaks over the dark floor are lost, try `0.75 * k` and `0.8 * k`, and report the count either way.

### Owner: hud

1. `src/game/hud/menu.ts`, `onKeyDown` case `'Escape'` (line 459): after `if (openPanel !== null) closePanel()`, always
   call `playButton.focus({ preventScroll: true })`. Change the foot strings at lines 70 and 506 to
   `'Enter or click to run'` and `'Enter or click to resume'`.
2. Delete the DOM hurt and vignette pair and keep the post pass: in `src/game/hud/hud.ts` remove `HURT_S` (line 60), the
   two `el('div', ...)` lines and their appends (101 to 104), the state `vignetteQ`, `hurtQ`, `hurtBornS`,
   `hurtStrength` (113 to 116), the writes at 402 and 403, the block at 536 to 553 and the reset at 600; in
   `src/game/hud/style.ts` remove the `.fw-vignette` and `.fw-hurt` rules (101 to 104).
3. Click outside an open panel closes it and does not resume: in `menu.ts`, `wrap.setAttribute('data-panel', '')` where
   `toggle` opens a panel and `wrap.removeAttribute('data-panel')` in `closePanel`; add a `mousedown` listener on `wrap`
   doing `if (e.target === wrap && openPanel !== null) closePanel()`; in `style.ts` add
   `.fw-menu[data-panel] { pointer-events: auto; }`.

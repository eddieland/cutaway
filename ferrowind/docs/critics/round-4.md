# Critics, round 4

Three critics read the grey room again: one on what the capture tool can show, one on the four weapons as movement tools
(headless runs), one on the level (arithmetic from coordinates). The lead spot-checked each finding against the code and
`.captures/`; the time box was seven minutes, so "checked" below means the cited lines were read, not re-run.

## Surviving findings

### Critic 1: capture

- **A firing pair cannot show a 25 ms kick.** Checked: `AFTER_TICKS = 6` (`tools/shots.ts:70`) at 120 Hz is 50 ms, and
  `captureSequence` (`tools/capture.ts:250`) names frames by absolute tick (`t00412.png`) and steps from tick 0, so a
  dense run around an event needs the fire tick in advance. `PlanSave` (`shots.ts:287`) already records tick and suffix.
  Merged with the file-name finding.
- **Camera offsets are never printed.** Checked: `src/game/api.ts:57-61` exposes `kickPitch`, `kickRoll`, `fxSpeed`;
  `FrameStats` (`shots.ts:297`) carries none of them. A curve is being read off software-GL pixels.
- **Slide and wallrun keep one frame 24 ticks after the event.** Checked: `shots.ts:215` and `:226` have `must: true`
  and no `save`. The entry transient has no anchor.
- **No shot holds a landing.** Checked: the shot list has none. The weapon switch half is deferred (see the argument).

### Critic 2: weapons

- **Kickshot back-blast chain runs away: 21.9 m/s in 3 s, 26 m/s in 6 s, one button held.** Checked in `fireKickshot`
  (`src/sim/weapons.ts:783-805`): `brakeKeep` trims only the opposing half; nothing limits the adding half, and a 90
  tick fire interval against 83 ticks of air resets `airBlasts` every hop. The comment "cannot be chained into flight"
  is false on flat ground. FEEL's top band is 17 to 21 m/s for a held grapple sling.
- **Lance payoff is real and ungated.** Half charge: 75 standing, 103 at 14 m/s. Nothing pins it.

### Critic 3: level

- **The kill pit is in the drop shadow of step B and the deck lip.** Checked the constants: pit x 24..32, z 7..13
  (`src/sim/level.ts:131-134`); steps x 25..37 north edge z 15. A 3.7 m fall at 8.5 m/s carries 5.2 m, to z 9.8.
- **An early kick off panel 2 lands on the `SURF_NOWALLRUN` stretch** between `PANEL_3_X1` (-8) and `PANEL_1_X0` (4).

## The lead's argument

Accepted: the capture critic's core. Round 3 judged recoil from two frames 50 ms apart; that is guessing. `--around` and
printed offsets are cheap and unblock every later feel question. Cut: the contact sheet (fifteen lines plus debugging,
not three minutes), the hit stop readout (crosses two owners for one number), the `switch` shot (its `select` segments
are unverified).

Accepted: the Kickshot cap. The code confirms the hole and the fix mirrors `brakeKeep`. Rejected: the Thumper flat top,
because its numbers are arithmetic the critic says was never run, and it rewrites `radiusDamage`; it needs a measured
pass, not a brief. Rejected: `STITCH.speedTight` 14 to 11, taste, by the critic's own account the hook works; its
metrics row lives in a file nobody here owns. The Kickshot sideways note is a non-bug.

Accepted: the pit move and `PANEL_3_X1`, both one-line and parametric, with a revert condition since neither was
simulated. Rejected: moving the grapple spawn; `world.test.ts:434` and the grapple bot hard-code it, so it is a retune,
not an edit.

## Briefs

### Owner: capture-tools

1. `tools/capture.ts`: add `--around <suffix>`, `--before N` (default 4), `--after N` (default 30). In
   `captureSequence`, when set, find `p.saves.find((s) => s.suffix === around)`, fail if absent, loop
   `for (let t = s.tick - before; t <= s.tick + after; t += every)` with `every` defaulting to 1, write to
   `seq/<shot>--<suffix>/` as `m004.png` .. `m001.png`, `p000.png` .. `p030.png` (m sorts before p; say so in the header
   comment). Run `--seq fire-kickshot --around flash`.
2. `tools/shots.ts`: add `kickPitchDeg` and `kickRollDeg` to `FrameStats`, filled in `replayTo` from the hook's game
   (`kickPitch`, `kickRoll`, `src/game/api.ts:57-59`, converted to degrees); print both in `frame()` in
   `tools/capture.ts` beside tick and m/s.
3. `tools/shots.ts`, `makeShots`: add `save: 'enter'` to the slide's `until: 'slide'` segment (line 215) and to
   `{ ...WALLRUN_TRENCH.segments[2], must: true }` (line 226). Then `--seq slide --around enter` and
   `--seq wallrun --around enter --after 36`.
4. `tools/shots.ts`: add a `land` shot: spawn `SPAWN_STRAIGHT`, `{ ticks: 40, moveZ: 1 }`,
   `{ ticks: 2, moveZ: 1, tap: BTN_JUMP }`, `{ ticks: 240, moveZ: 1, event: 'land', must: true, save: 'touch' }`,
   `{ ticks: 18, moveZ: 1, save: 'after' }`. Put the impact speed in `about`; if `'land'` is not an event name the plan
   accepts, stop and report instead of inventing one.

### Owner: sim

1. `src/sim/weapons.ts`: add `boostCapMps: 16` to `KICKSHOT`. In `fireKickshot`, after the `brakeKeep` block and before
   `applyKnockback`, scale `impulse.x` and `impulse.z` so the resulting horizontal speed is at most
   `Math.max(hs, KICKSHOT.boostCapMps)`; leave `impulse.y` alone. Add a test in `weapons.test.ts`: jump and fire held,
   yaw 180, no move keys, 6 s on a flat floor, horizontal speed under 17 m/s. Add the row to `docs/FEEL.md` and fix the
   comment at line 784.
2. `src/sim/level.ts`: `PIT_X0 = 19`, `PIT_X1 = 23` (were 24 and 32). Run `npm test`. If any brush or range target
   overlaps x 18.5..23.5, z 6.5..13.5, revert and report.
3. `src/sim/level.ts`: `PANEL_3_X1 = -4` (was -8). Run `npm test` and `npm run metrics`; if the lap row leaves its band,
   revert and report the number.
4. `src/sim/weapons.test.ts`: beside the Lance test assert `lanceDamage(0.5, 14) >= 100` and
   `lanceDamage(0.5, 0) < 100`.

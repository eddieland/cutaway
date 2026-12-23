# Critic round 1: the grey room

Three critics studied the Phase 1 frame captures and numbers; a lead argued with them and ranked the fixes.

## Movement by numbers

### 1.1 The speed ladder is upside down: hooking the bare floor gives 21 m/s in one second, and... (blocker)

The speed ladder is upside down: hooking the bare floor gives 21 m/s in one second, and hops hold it forever

Headless run on an empty flat plane, no geometry at all (scratch/crit/e6.ts): run 0.25 s, grapple the floor 12 to 24 m
ahead, hold. Release at 21.0 m/s, 20 m/s reached 0.96 to 1.15 s after spawn. Then W held plus buffered hops and nothing
else: still 21.0 m/s after 12 s, average 20.2. Same plane with the slide boost and buffered hops: 11.2. Every skill tier
in FEEL 1.6 sits below that one button: slide entry 11.5, wall-kick chain 14.5, 20 degree ramp 16.0, and the lap bot
(which never grapples) averages 12.35 (npm run metrics). Getting from 12.5 to 21 by strafing takes 5.5 s of perfect
input at 52 m2/s3. Cause: the pull target is absolute (10 to 20 m/s closing, cap max(21, current), player.ts:1313-1331)
and any surface without SURF\_NOGRAPPLE qualifies, the floor included (player.ts:1127-1131). Cooldown 1.25 s, so it is
always available.

Fix: Make the rope amplify what you bring instead of replacing it: store horizontal speed at attach in attachGrapple,
and in grapplePull use cap = max(before, min(grapplePullMaxSpeedMps, max(14, entrySpeed + 7))). Tried on a scratch copy
of the sim: the floor hook from a run releases at 15.5, a 14.5 m/s wall-kick entry still slings to 21.0, a 20 m/s entry
is unchanged. Then add the FEEL 1.6 sling check and a floor-hook check to tools/metrics.ts so this cannot drift back.

Files: src/sim/player.ts (attachGrapple 1196-1229, grapplePull 1313-1331), src/sim/tuning.ts:118-121, tools/metrics.ts

### 1.2 A held grapple on a steep anchor is a winch: it takes your horizontal speed and leaves ... (major)

A held grapple on a steep anchor is a winch: it takes your horizontal speed and leaves you hanging under the beam

FEEL 2.7.6 promises 'holding is always safe; every held grapple ends with speed kept'. Measured, beam 14 m away, hold to
auto-release, horizontal speed in to out (scratch/crit/e8.ts): elevation 60 degrees: 8.5 to 8.0, 14.5 to 10.9, 20 to
14.8. Elevation 75: 8.5 to 4.5, 14.5 to 4.5 (minus 10.0), 20 to 16.5. On a flat 12 m ceiling at 45 degrees up, held, a
20 s chain averages 9.61 m/s against 20.7 for 0.2 s taps (e5.ts). The capture shows it: .captures/seq/grapple t00100.png
reads 15.4 m/s, t00120.png reads 8.3 m/s under the gantry beam with 'SLING 17.2' on screen: below run speed, celebrated
as a sling. Two causes: the uniform rescale at player.ts:1324-1331 trades horizontal speed for vertical, which the
release clamp (vy at most 10, line 1357) then deletes; and once you pass under an overhead anchor the pull keeps closing
at or above zero each tick, so the passed-anchor release (1306-1311) never fires and the pull brakes you to the 4.5 m/s
air floor.

Fix: In grapplePull, before the armed check: if grappleTicks >= grappleHopMinTicks and the anchor is more than 45
degrees overhead (unit dy > 0.7) and behind the line of travel (dx\*vel.x + dz\*vel.z &lt; 0), releaseGrapple(w, a,
true). Five lines. Tried on a scratch copy: worst case over the whole table becomes minus 0.4 m/s (was minus 10.0); 75
degrees gives 14.5 to 14.7 and 20 to 19.9; anchors to the side and behind below 45 degrees are unchanged. The
overhead-lift test at player.test.ts:987 starts from rest and should be unaffected; rerun it.

Files: src/sim/player.ts:1289-1341, src/sim/player.test.ts:987

### 1.3 Jumping at a ledge has a dead band of takeoff distances that zeroes your speed on the lip (major)

Jumping at a ledge has a dead band of takeoff distances that zeroes your speed on the lip

Run at a ledge, jump at distance d, read speed on arrival on top (scratch/crit/e3.ts). At 12 m/s: ledge 1.0 m, d 1.5 to
2.0 m arrives at 5.1 (speed hit 0 on the way); ledge 1.2 m, d 2.0 to 4.0 m arrives at 1.0; ledge 1.6 m, d 4.0 m arrives
at 1.0. Either side of each band is fine: closer mantles at 10.2, further clears at full speed. At 8.5 m/s the same
holes exist (1.0 m ledge at d 1.5: 5.1; 1.2 to 1.3 m at d 2.0 to 2.5: 1.0). At 12 m/s a 2 m band is 167 ms of jump
timing, and the punishment for the middle is worse than for jumping too late. Cause: when the hull meets the face with
the feet 0 to 0.46 m below the top while still rising, the mantle refuses (below mantleMinUpM, player.ts:982) and the
step-up refuses (the rising guard, player.ts:1519-1524), so the slide move clips all forward speed. The FEEL 1.4 note
'do not build ledges at 1.05 to 1.2 m' is this bug written down as a level rule, and it does not cover it: every height
from 0.6 to 1.6 m has the hole.

Fix: Delete the rising guard in stepSlideMove (player.ts:1519-1524, the `if (startVel.y > 0) {...}` block). The mantle
check runs earlier in the tick and still owns every top 0.46 m or more above the feet, and the step is already kept only
when it lands on walkable ground and gets further. Tried on a scratch copy: every dead cell in both tables becomes full
speed (8.5 and 11.4), mantle cells unchanged. Then drop the 1.05 to 1.2 m ban from FEEL 1.4 and add one test: jump at a
1.0 m ledge from d = 1.5 m at 12 m/s arrives above 11.

Files: src/sim/player.ts:1511-1529, docs/FEEL.md:100-101

### 1.4 Wall attach has a cliff at 26 degrees: one degree decides between keeping 87% and keepi... (major)

Wall attach has a cliff at 26 degrees: one degree decides between keeping 87% and keeping 41%

Approach a wall in the air at 12 m/s, W held, angle measured off head-on (scratch/crit/e2.ts): 26 degrees attaches at
10.41 m/s (87%); 24 degrees does not attach, the clip leaves 4.88 (41%); 20 degrees 4.10; 10 degrees 2.08. At 18 m/s: 26
degrees keeps 15.30, 25 degrees attaches late at 7.82. The rule is wallHeadOnDot 0.9 (tuning.ts:81, player.ts:779):
inside it the Runner is just a box hitting a plane. The Titanfall brief this project cites attaches from any air
approach angle (wallrun\_minAngle\_air 180, docs/research/titanfall-apex-movement.md:57-58) and FEEL 2.5.1 advertises
wall magnetism, but magnetism stops exactly where a misjudged line needs it.

Fix: Set wallHeadOnDot to 0.985 (10 degrees). One constant. Tried by mutating MOVE: 10, 20, 24 and 25 degrees at 12 m/s
all attach at 10.2 to 10.4 (85 to 87%), 26 and up unchanged. For the last 10 degrees pick the run direction from the
wish direction instead of refusing, or leave it as the bounce. Update the 'refused head-on' test at player.test.ts:657
to the new angle.

Files: src/sim/tuning.ts:81, src/sim/player.ts:777-780, src/sim/player.test.ts:657

### 1.5 A wall-run into an inside corner is a dead stop in mid-air (major)

A wall-run into an inside corner is a dead stop in mid-air

Wall-run at 13.0 m/s along a wall into a perpendicular wall, W held, view straight or 30 degrees toward the new wall
(scratch/crit/e14.ts): speed goes 13.0 to 0.0 in one tick at the corner, the run ends, the Runner drops. 40 input
mashers for 120 s each in the gym (e10b.ts) hit it repeatedly: 11.0 to 0.0 at the south-west hall corner (-44.5, 1.4,
24.6), at the west wall by the surf pair (-44.6, 5.2, 11.4), at the trench end (17.6, -1.7, -24.6), and 14.6 to 0.0
where the rocket-jump ledge block sticks out of the deck face (36.5, 2.5, -5.5). Cause: after the move,
player.ts:372-375 keeps whatever is left along the old wall (zero against a perpendicular face), and the new wall is
head-on by definition so tryWallAttach refuses it. The Anvil Spire will be full of inside corners.

Fix: In wallRunTick, probe along the run direction by one tick of travel plus wallReachM; if it hits a surface that
passes isWall, turn the run onto it: set wallNormal to the new normal, the tangent to the side the old wall's normal
points, speed = max(projection, wallKeepFraction \* along), keep wallTicks. About a dozen lines, same shape as the bend
handling at player.ts:884-907. Add a test: 13 m/s into a 90 degree inside corner leaves on the second wall above 11.

Files: src/sim/player.ts:852-948 and 367-376

### 1.6 The wall-kick chain earns nothing after the first kick: eight kicks, plus 0.00 m/s (major)

The wall-kick chain earns nothing after the first kick: eight kicks, plus 0.00 m/s

Two parallel walls 5 m apart, enter at 11.5, W held, kick every 24 ticks (scratch/crit/e11.ts): on wall 11.00, kick out
14.53, then every attach reads 13.00 on the wall and 14.53 off it, identical to two decimals for 8 kicks (10 kicks with
6-tick touches: the same). Enter at 18: 16.91 and 18.12, frozen. The kick's 6.5 m/s outward is destroyed at the next
attach, because the projection always beats 0.85 x speed above 10.5 m/s (player.ts:831-832), and the forward bonus stops
at 13 (tuning.ts:76). So the signature Titanfall verb, the one the research brief calls the speed engine ('the most
acrobatic line is always the fastest line'), tops out at 13.0, under what one slide tap every 2 s plus hops gives with W
only (12.46 average, e12.ts) by half a meter, and far under the floor hook. The gym check passes at 16.17 only because
the bot arrives off the ramp at 15.

Fix: Raise wallKeepFraction from 0.85 to 0.93. One constant. Tried by mutating MOVE: the chain now pays per link and
limits itself: 13.00, 13.52, 13.95, 14.31, 14.62, 14.88, 15.10, 15.29 on the wall over 8 kicks (16.6 in the air),
converging near 16.4; a faster entry still keeps what it brought. It also cuts the 15% attach tax on a 45 degree
approach to 7%. Retune the trench panel spacing after.

Files: src/sim/tuning.ts:59,75-76, src/sim/player.ts:821-834

### 1.7 The grapple's free cancel is its best use: tap it and the 1.25 s cooldown never applies (major)

The grapple's free cancel is its best use: tap it and the 1.25 s cooldown never applies

An attach shorter than 30 ticks costs the 36-tick miss cooldown (player.ts:1360-1361), but the pull starts on tick 1 at
30 m/s2 toward a 10 m/s target, the release hop (+3 m/s up) is earned at tick 12, and the attach hands back the double
jump (player.ts:1221). So 18 to 29 tick taps are a full grapple at a quarter of the price. Hall with a 12 m ceiling,
hook 45 degrees up whenever allowed, 20 s (scratch/crit/e5.ts): 24-tick holds make 40 attaches (one every 0.5 s),
average 20.81 m/s, finishing 7.7 m up; 31-tick holds make 12 attaches, 18.02; holding to auto-release makes 8, 9.61. A
single 29-tick tug takes 8.5 to 14.0 to 14.4 m/s (e6.ts). Titanfall's free cancel is 0.25 s behind a 0.2 s pull delay
(docs/research/titanfall-apex-movement.md:91,105), so it frees about 0.05 s of pull, not 0.24 s.

Fix: Scale the cooldown with time attached instead of switching at 30 ticks: grappleCooldown =
round(grappleMissCooldownTicks + (grappleCooldownTicks - grappleMissCooldownTicks) \* min(1, grappleTicks / 60)). One
line in releaseGrapple. A panic tap under 12 ticks stays nearly free, a 29-tick tug costs 91 ticks, a real sling the
full 150. Add the tap chain to metrics with a ceiling on attaches per 20 s.

Files: src/sim/player.ts:1344-1366, src/sim/tuning.ts:128-136

### 1.8 W plus mouse does not steer in the air at all, and the post-jump keyboard grace from th... (major)

W plus mouse does not steer in the air at all, and the post-jump keyboard grace from the brief was never built

One 83-tick hop, view turning left at a fixed rate from aligned (scratch/crit/e1.ts). W only at 30, 60 and 100 deg/s:
heading change 0.0 degrees and gain 0.00 at 8.5, 12 and 16 m/s: the view has swung 69 degrees and the body has not moved
a degree. W+A at 30 deg/s: 0.0 degrees; at 60: 3.2 degrees. Nothing happens until the wish direction is about 83 degrees
off the velocity (cap 1.0 m/s, player.ts:528-532). A alone with no mouse adds 1.0 m/s sideways and stops. The other side
is a wall too: A at 150 deg/s at 16 m/s loses 4.97 m/s in one hop, at 200 deg/s 10.45. So the usable strafe is a band
about 4 to 7 degrees wide that only someone who already knows Source strafing will find, and everyone else has no air
control after leaving the ground except the one double jump. FEEL 6.2 chose this ('forward gains nothing'), but the
Titanfall brief's kindness list has the fix (jump\_keyboardgrace: 0.2 to 0.5 s after a jump a new key redirects up to
70% of sprint speed, docs/research/titanfall-apex-movement.md:77-79, must-have at 139) and neither tuning.ts nor
player.ts has it.

Fix: Add the smaller of the two: in airAccelerate, when only forward is held (no strafe) above airLowSpeedMps, rotate
the horizontal velocity toward the wish direction at up to about 60 deg/s scaled by the square of their dot product,
speed unchanged (the CPM air-control form in docs/research/quake-source-movement.md:117-120). It adds no speed, so
'forward-only air gain is 0' stays true, and strafe gain is untouched. About eight lines and one constant
(airTurnRadPerS). Measure the lap with it before keeping it.

Files: src/sim/player.ts:523-545, src/sim/tuning.ts:21-23, docs/FEEL.md:433

### 1.9 The metrics gate does not measure the grapple, the forgiveness windows, or the wall-kic... (major)

The metrics gate does not measure the grapple, the forgiveness windows, or the wall-kick chain it claims to

FEEL 1.6 lists the bot checks 'the metrics run fails outside the band'. tools/metrics.ts has 24 checks and prints 'All
24 checks inside their bands', but grep finds no check and no script for: the held grapple sling (17 to 21),
forward-only air gain (0), buffered hop keeps 100% and lazy hop 89 to 91%, wall arc peak (1.3 to 1.6 m), Thumper jump
apex (5.5 to 6.5 m), coyote. src/bots/scripted.ts uses BTN\_GRAPPLE only in the masher, and the LAP script never
grapples, so the fastest verb in the game is unmeasured and the 19.72 s lap is not the fast line. The one chain check
was loosened to fit: FEEL says 'wall-kick chain 14 to 15 m/s', metrics.ts:264 checks trench top speed against 14 to 17
and passes at 16.17, which is ramp speed carried through, not the chain (the chain alone is 14.53, finding above).
Findings 1, 2 and 7 would all have failed a check that existed.

Fix: Add four scripts and checks, each a few lines in the existing pattern: (1) FEEL 1.5's sling (8.5 m/s at an anchor
16 m ahead, 8 m up, held: horizontal exit 17 to 21) plus 'held grapple never exits below entry' at 60 degrees elevation;
(2) floor hook from a run: exit at most entry + 7; (3) lazy hop from 12 m/s keeps 89 to 91% and forward-only gain is 0;
(4) a parallel-wall chain entered at 11.5 reporting on-wall speed per kick. Restore the chain band to what FEEL says or
change FEEL with a note in NOTES.md, and add a grapple leg to LAP.

Files: tools/metrics.ts:200-282, src/bots/scripted.ts:423-451, docs/FEEL.md:138-141

### 1.10 Hop timing: 11 ticks early is free, 1 tick late costs 5%, and one tick in between eats ... (minor)

Hop timing: 11 ticks early is free, 1 tick late costs 5%, and one tick in between eats the press

Hop at 12 m/s, jump pressed N ticks before the landing tick (scratch/crit/e9.ts). N = 11 to 0: 12.00 kept. N = 13 or
more: double jump (correct). N = 12 with the double jump available: no jump of any kind, speed decays to 8.5: landing
prediction (0.1 s x vy + 0.1 m, player.ts:571-576) says wait, but the buffer set at player.ts:298 runs out one tick
before the landing. Late side: N = -1 gives 11.40, -2 gives 10.83, -3 gives 10.29, -5 gives 9.29, so a press 42 ms late
costs 2.7 m/s, more than holding the button does (lazy hop 10.80). Human timing error is symmetric; the window is not.

Fix: Two small edits. (1) Off by one: make the buffer outlast the prediction, jumpBufferTicks 12 to 14 (tuning.ts:25),
or shorten landPredictS to 0.09. (2) Landing grace: at player.ts:478 skip friction for the first 3 grounded ticks after
a landing whether or not jump is held (extend the lazyWait condition to a.groundTicks &lt; 3), so a press up to 25 ms
late keeps 100% and the lazy hop still pays its 10%. Add both cases to the hop test at player.test.ts:263.

Files: src/sim/player.ts:298,478-479,571-576, src/sim/tuning.ts:25-29, src/sim/player.test.ts:263

## Gun feel and hit feedback

### 2.1 Thumper blinds its own shooter: the shell fills the screen at launch and its trail veil... (blocker)

Thumper blinds its own shooter: the shell fills the screen at launch and its trail veils the crosshair for ~0.4 s

fire-thumper-flash.png: the whole frame is the shell seen from inside (grey slab, a 160 px lilac hexagon = the shell's
waist glow); the room and target are gone. weapons.ts:797 spawns the shell at the eye and fx.ts:1763-1795 draws it at
the simulated position with no local-player offset (tracers get the muzzle through resolvePending, shells do not). At 30
m/s it needs 4 ticks to get 1 m out, so this is 3-4 frames at 120 Hz. fire-thumper-after.png (+50 ms): a lilac disc at
x550-720, y290-450 sits on the crosshair and the 8 m target is invisible. explosion-burst.png (+277 ms): the launch ring
(~245 px radius) and stacked lilac discs still cover the center, and the 100-damage blast's white core is a ~20 px glint
behind them. explosion-late.png (+430 ms) still has trail discs top center. Cause: a puff every 0.45 m, alpha 0.62, life
0.6 s (fx.ts:81-82, 1843-1859) and a 0.42 m ring after the first 0.8 m (fx.ts:1818, 1889) are laid along the line of
sight, so the shooter sees about 18 of them end-on. gun-feel-and-juice.md pitfall: smoke must not cover the target when
the hit lands.

Fix: In projectiles() (fx.ts), for shells whose ownerActor is the local actor: offset the drawn position by
(muzzleWorld - eye) \* (1 - saturate(flown / 3 m)), skip the instance while flown &lt; 0.6 m, emit no puff and no ring
until flown > 4 m, and give the local trail alpha 0.3 and life 0.3 s. Re-capture fire-thumper-\* and explosion-\*: the
crosshair pixel must be unobstructed at +6 ticks and the blast core visible on the burst frame.

Files: src/game/render/fx.ts, src/sim/weapons.ts, .captures/fire-thumper-flash.png, .captures/fire-thumper-after.png,
.captures/explosion-burst.png

### 2.2 Lance fire is a white-out: the target and the gun vanish and the beam never reads as a ... (blocker)

Lance fire is a white-out: the target and the gun vanish and the beam never reads as a line

fire-lance-flash.png: a white-lilac haze runs from about (560,300) to the right edge; the target under the crosshair and
the whole viewmodel (x700-1280, y380-720) are blown to featureless white; no rail line is visible. fire-lance-after.png
(+50 ms): the gun is still white and the helix shows only as a zigzag within ~100 px of the muzzle. Causes, all stacked
on the crosshair because the beam is seen end-on: flash star radius 0.2 m with 0.6 m blades at level 7 for 80 ms
(viewmodel.ts:1285, 2045; about 165 px radius at 720p beside the crosshair), gun emissive 4.5 x lanceFlash decaying over
130 ms (viewmodel.ts:1873, 2029), beam core at 13x white with a 9 px floor from the muzzle (fx.ts:371, 411), room flash
strength 1.6 placed 0.7 m from the eye (level.ts:102, 106). FEEL 4.1 says flashes stay below the crosshair; the
precision weapon hides its target for the 80+ ms in which the hit resolves.

Fix: Flash star radius 0.2 -> 0.08 and visible 30 ms (keep the 80 ms light). Cap the gun's fire emissive at about 2. For
the local shooter ramp the beam core and helix in over the first 6 m (multiply by smoothstep(0.0, 6.0, vGeo.x)), so the
350 ms helix beyond that is what reads. FLASH\_LANCE strength 1.6 -> 0.8. Re-capture: target silhouette and kill marker
must be legible on the flash frame.

Files: src/game/render/viewmodel.ts, src/game/render/fx.ts, src/game/render/level.ts, .captures/fire-lance-flash.png,
.captures/fire-lance-after.png

### 2.3 Every hit is the same full-white cutout: a 10-damage Stitch round erases the target, an... (major)

Every hit is the same full-white cutout: a 10-damage Stitch round erases the target, and the white marker sits on it

fire-stitch-flash.png: one 10-damage round turns the whole Target, rings and health pips included, into a flat white
shape; the white hit marker (reticle.ts:377, gap 5.5 px, 2 px stroke) survives only by its 1 px ink edge.
enemies.ts:1356 sets sFlash = FLASH\_S on every hit whatever the damage; FLASH\_POWER 0.92, 30 ms hold then 30 ms fall
(enemies.ts:49-53, 1155, 486). The Stitch refires every 75 ms, so under sustained fire the target is fully white 40% of
the time and partly white another 40%; the pips on its ring are the only enemy health readout (PART\_PIPS) and are
unreadable while you hose it. A 10-damage tink and a 110-damage Lance hit produce the identical flash; only the scale
punch differs. The file's own comment (line 51) says a flash that hides the target is the opposite of feedback.

Fix: In onHit: flash strength = lerp(0.35, 0.92, saturate((damage - 10) / 50)), and no hold under 40 damage (35 ms
total). Pass flash 0 to the pip ring in writeRing so health stays readable. Draw the hit marker in the weapon accent, or
keep white with a 2 px ink edge.

Files: src/game/render/enemies.ts, src/game/hud/reticle.ts, .captures/fire-stitch-flash.png

### 2.4 The Stitch's speed hook does nothing at fight range: standing still costs 0% to 6% (major)

The Stitch's speed hook does nothing at fight range: standing still costs 0% to 6%

npm test, time-to-kill table at 10 m: 'Stitch, standing' 0.68 s (10.0 shots) / 1.29 s (18.2) / 3.12 s (42.6) against
'Stitch, 14 m/s' 0.68 (10.0) / 1.27 (18.0) / 2.92 (40.0) for 100 / 180 / 400 health. npm run metrics: fire-stitch-20m,
standing, still 0.675 s. With +0.16 bloom a shot and -0.105 between shots (weapons.ts:128-137) the standing cone is
about 2.6 degrees at shot 10, which is 0.45 m at 10 m, inside the 0.5 m target. The 'laser at speed, hose standing
still' only exists past about 25 m (fire-stitch-45m: no kill in 120 rounds). My own quick Monte Carlo of the same bloom
rule says spread alone cannot fix it: a cone wide enough to cost 25% at 10 m (3.0 + 0.6 degrees: 0.86 s) costs 3x at 15
m (2.26 s), because hit chance falls with distance squared. That figure is an estimate, not from the project's tests.

Fix: Reward speed at every range instead of gating range: scale the fire interval with the same s as the cone,
intervalTicks = round(lerp(10, 7, s)) in fireWeapon for the Stitch (12 shots/s standing, 17/s at 14 m/s: 100 health in
about 0.75 s standing, 0.53 s moving). Add a metrics check 'Stitch TTK standing / at 14 m/s, 10 m, >= 1.3' and update
FEEL section 3.

Files: src/sim/weapons.ts, src/sim/weapons.test.ts, tools/metrics.ts, docs/FEEL.md

### 2.5 The Kickshot does not read as ten pellets: the fan is one faint frame and there is no p... (major)

The Kickshot does not read as ten pellets: the fan is one faint frame and there is no pattern on the target

fire-kickshot-flash.png (3x crop of 480-880 x 240-500): the pellet tracers are a few pale streaks between the muzzle
(743,427) and about (670,407), lost in the muzzle bloom against a near-white floor. fire-kickshot-after.png (+50 ms):
none left. fx.ts:74-77 and 339-344: 220 m/s, 1.5 m long, born 0.9 m out, fade from 30 ms; an 8 m shot is over in 36 ms
(4 frames at 120 Hz, 2 at 60), and after the first frame the streaks are within ~20 px of the crosshair inside the hit
flash. Width 1.4 cm clamps to 1.5 px at range (fx.ts:362-365), color is the pale FIRE tint at gain 5 (fx.ts:1433). In a
still the Kickshot is a warm blob at the muzzle and a white target: nothing shows the 1 + 3 + 6 pattern FEEL section 3
says can be learned.

Fix: Draw Kickshot pellets as full-length lines from muzzle to hit that are born complete and fade over 80 ms (reuse the
beam kind with no helix, 2.5 px minimum width, saturated amber #FFB347 at gain 8) instead of travelling 1.5 m streaks.
Keep the per-pellet hit sparks. The fan then holds for about 10 frames and the ring pattern is visible on walls and
targets.

Files: src/game/render/fx.ts, .captures/fire-kickshot-flash.png, .captures/fire-kickshot-after.png

### 2.6 Every kill is the same chalk bubble, whichever weapon made it (major)

Every kill is the same chalk bubble, whichever weapon made it

kill-after.png (Stitch), fire-kickshot-after.png and fire-lance-after.png, all 50 ms after the kill: the same
pale-yellow faceted shell about 70 px in radius around the crosshair; side by side the Stitch and Lance kills cannot be
told apart. enemies.ts:1409-1412: the pop color is chalk (gold on a crit) and its size is fixed (0.55 to 1.7 m) for all
weapons; only shard velocity differs (THROWS, enemies.ts:92-97) and that shows later. kill-late.png (+167 ms): what
remains is a thin beige polygon outline about 230 px wide that reads as a debug wireframe, pale on a pale wall. FEEL
wants a kill to be a small event; a 110-damage rail kill and the tenth Stitch round get the same one.

Fix: In onDie tint the pop with the killing weapon's accent instead of chalk and scale it by weapon (Stitch 0.7x,
Kickshot 1.0x pushed 0.4 m along the shot, Thumper 1.4x, Lance 1.2x stretched 2x along the beam). Give the fading shell
a rim at least 3 px wide or end it at 110 ms so no hairline outline lingers.

Files: src/game/render/enemies.ts, .captures/kill-after.png, .captures/kill-late.png, .captures/fire-lance-after.png

### 2.7 Hit stop cannot happen in the grey room, and when it does the effects will not hold wit... (major)

Hit stop cannot happen in the grey room, and when it does the effects will not hold with it

main.ts:309 skips hit stop for ENEMY\_TARGET, and the gym spawns only Targets, all 100 health (sim/level.ts:261-264,
sim/enemies.ts:24, 67). So in the phase meant for gun feel, a Kickshot, Thumper or Lance kill never stops the clock and
STOP\_LIGHT / STOP\_HEAVY (main.ts:81-85) are tuned by nobody's hands; no capture shows one. When it does fire:
fx.ts:2171 runs its clock on f.time and never reads game.timeScale, while enemies.ts:1512 does scale. Sparks, tracers,
the blast's 30 ms white phase (BLAST\_WHITE\_S) and smoke play through at full speed inside a 45-70 ms stop over a
frozen body, so the held impact frame is half frozen. The one-size roster also hides breakpoints: every table row at 100
health is a one-shot for three weapons, and the only place the Lance's speed bonus pays against 100 health (a 0.47
charge kills at 14 m/s: about 0.28 s instead of 0.60 s) is not measured anywhere.

Fix: Add a 180-health and a 400-health target to targetSpawns (a maxHealth argument on spawnEnemy) and drop the Target
exemption for non-Stitch kills. Advance the fx clock by f.dt \* game.timeScale. Add metrics rows for 180 and 400 health
and one for 'Lance, least charge that kills, at 14 and 20 m/s'. Capture a kill-lance shot 2 ticks into the stop.

Files: src/game/main.ts, src/game/render/fx.ts, src/sim/level.ts, src/sim/enemies.ts, tools/metrics.ts

### 2.8 The hit confirm plays on the same instant as the gunshot and under it (read from code, ... (major)

The hit confirm plays on the same instant as the gunshot and under it (read from code, not heard)

audio.ts:1114-1117 plays the shot at ctx.currentTime on the 'fire' event; flushHits (audio.ts:510-524) runs in onTick of
the same task and schedules the confirm at the same ctx.currentTime. For hitscan that is every hit. Stitch: confirm is a
1500 Hz triangle at level 0.3 x 0.9 for 65 ms; the shot (audio.ts:406-413) is band-passed noise sweeping 2300 -> 950 Hz
at 0.62 for 100 ms plus 5.2 kHz noise at 0.5, straight across the tink's band and about 7 dB over it. Kickshot: a 600 Hz
thock at 0.46 under low-passed noise at 1.0 and a 130 Hz sine at 1.0. The world bus ducks only on a kill
(audio.ts:533-536), never on a hit. FEEL 4.3 and the research brief ask for confirmation by ear first.

Fix: Schedule hitscan confirms at t + 0.03 s, after the shot's 12-16 ms crack. Duck the world bus 2 dB for 40 ms on any
hit of 40 damage or more. Move the 10-damage tink to a sine ping near 2.4 kHz, above the Stitch's sweep. Someone with
ears should then confirm each of 10 Stitch hits is countable in a burst.

Files: src/game/audio/audio.ts

### 2.9 Firing the Kickshot forward in the air halves your speed: the chase weapon punishes the... (major)

Firing the Kickshot forward in the air halves your speed: the chase weapon punishes the chase

weapons.ts:149-151 and 783-791: every blast applies -viewDir x 7.0 m/s in the air (4.2 after the first), 3.0 on the
ground, in full, whatever the shooter's velocity. A wall-kick chain is 14.5 m/s in the air (FEEL 1.3); one forward blast
leaves 7.5 m/s, under the 8.5 run speed, and a second leaves 3.3. On the ground at 8.5 m/s a forward shot leaves 5.5 and
applyKnockback (player.ts:242-251) suspends ground friction and ground acceleration for 18 ticks.
fire-kickshot-flash.png shows 3.0 m/s backward from a standing shot. The weapon's range is 8 m for full damage (metrics:
0 s at 7.8 m, 8.25 s at 20 m), so its one job is closing and firing forward, which costs the most momentum in the game.
Tests cover the boost (424, 470) but nothing measures the brake.

Fix: In fireKickshot scale only the part of the impulse that opposes current horizontal velocity by 0.4 (a forward air
blast costs 2.8 m/s, not 7.0); backward, downward and sideways blasts unchanged. Add a test: a blast along velocity at
14.5 m/s leaves at least 11 m/s.

Files: src/sim/weapons.ts, src/sim/player.ts, src/sim/weapons.test.ts

### 2.10 Stitch view kick never climbs: 0.43 degrees steady, and the 1.8 degree stack cap is unr... (minor)

Stitch view kick never climbs: 0.43 degrees steady, and the 1.8 degree stack cap is unreachable

camera.ts:253-263 (0.35 degrees up, punch 16 ms peak, 140 ms to a tenth) with a shot every 75 ms: stepping the file's
own punch model at 120 Hz gives per-shot peaks of 0.350, 0.416, 0.427, 0.429, then flat at 0.429 degrees (3.7 px at
720p), so STITCH\_STACK\_MAX\_DEG 1.8 (camera.ts:297, 412) never engages. fire-stitch-flash.png and
fire-stitch-after.png (sustained fire, 6 ticks apart): world features sit within 1-2 px of each other, e.g. the pink
beam corner at (555,57) in both. The gun held most of the time has no recoil pose; FEEL 4.1 expects stacking toward 1.8.

Fix: KICKS[WEAPON\_STITCH]: punch makePunch(16, 300) and upDeg 0.5, so a held burst climbs to roughly 1.1-1.4 degrees
over the first six shots and settles in 300 ms on release. Recoil is cosmetic (D6), so aim is unaffected.

Files: src/game/render/camera.ts, .captures/fire-stitch-flash.png, .captures/fire-stitch-after.png

## Screen language and readability

### 3.1 Thumper: your own shell and its smoke are drawn from the eye and block the shot (blocker)

Thumper: your own shell and its smoke are drawn from the eye and block the shot

fire-thumper-flash.png: a bone hexagonal prism with a lavender hex ring spans x 190-1080, y 0-720 (about 60% of the
frame) on the firing frame. It is the shell itself: sim spawns it at the eye (src/sim/weapons.ts:797, speed 30 m/s =
0.25 m per tick) and fx.ts projectiles() draws it at p.pos (fx.ts:1779) with length 0.44 m, radius 0.085 m
(SHELL\_SHAPE, fx.ts:755), so the camera sits inside it. Tracers get a muzzle correction (resolvePending, fx.ts:1938);
shells do not. fire-thumper-after.png (6 ticks later): a ~200 px translucent lavender disc plus cone sits exactly on the
crosshair and hides the target: the launch ring born 0.8 m out (fx.ts:1818, radius 0.42 m at fx.ts:1889) and trail puffs
of 0.36-0.50 m radius at 0.62 alpha every 0.45 m (fx.ts:1843-1858), all on the line of sight for SHELL\_TRAIL\_S 0.6 s.
explosion-burst.png and explosion-after.png: the same trail seen end-on is a flat lavender blob from (270,0) to
(770,440) covering your own explosion 9 m away. These alpha discs also break ART.md law 3 (no smoke, additive or opaque
only).

Fix: In projectiles(), for shells with ownerActor === game.localActor: on first sight take muzzleWorld(WEAPON\_THUMPER),
store offset = muzzle - shell pos, and add offset \* (1 - saturate(traveledM / 4)) to the drawn x, y, z and to tx, ty,
tz. Start the trail 4 m out: init trailPuff[slot] = -4 and trailRing[slot] = -4 (replace line 1818). Cut local trail
puff alpha 0.62 -> 0.3 or make trail and blast puffs (fx.ts:1575) additive slivers per ART law 3.

Files: src/game/render/fx.ts, src/sim/weapons.ts

### 3.2 Grapple beam floods the frame with magenta at the moment you need to pick the next move (major)

Grapple beam floods the frame with magenta at the moment you need to pick the next move

grapple-release.png: 47.9% of pixels are saturated magenta (hue 285-335, sat > 0.4); the beam face spans y 370-630 and
reads (170-250, 0, 130-190) across its whole 260 px height, the skylight above is tinted purple, and the speed number
and SLING 17.2 callout sit on pink. grapple.png is 11.0% magenta, and the beam face is (120-160, 0, 96-125), not iron.
The same beam out of range in spawn.png is (0, 6, 23): the notes promise 'dark beams edged in magenta'. Cause:
level.ts:277-280 gives every free edge a 7 cm strip at emissive 2.0 to 3.8 inside 25 m, on beams tens of meters long, 4
edges per face; bloom (strength 0.35, radius 0.6, renderer.ts:39-41) fills the dark face between the two lines. ART.md
says 'large areas stay low, points go hot'; a 5.0 hot value was meant for a 12 cm ring on a 1.5 m quad.

Fix: level.ts:277 strip width 0.07 -> 0.04. level.ts:280 multiply the emissive by mix(0.35, 1.0, smoothstep(3.0, 10.0,
lvDist)) so a beam within 3 m sits near 1.3 (at the bloom threshold) and the face stays dark iron. Keep the hot value
only on the 1 m of trim nearest the hook point (reuse uFlashPos or a uAnchor uniform) if a 'bitten' cue is wanted.

Files: src/game/render/level.ts, src/game/render/renderer.ts

### 3.3 Wall-run panel is a flat teal wall filling 59% of the view, and its timer is teal on teal (major)

Wall-run panel is a flat teal wall filling 59% of the view, and its timer is teal on teal

wallrun.png at 14.8 m/s: 59.3% of pixels are verdigris (0,164,141), against ART.md's 'saturated pixels under 10
percent'. The rungs are 5 cm lines (level.ts:265), 1-2 px wide on screen; one lit rung near x 880-940 is the only sign
of motion on half the screen, and nothing points along the run (ART.md asks for chevrons that shear in the run
direction). The wall-run timer is stroked in VERDIGRIS (reticle.ts:366) at (612-668, 415), drawn over the verdigris
panel and the dark floor: about 1.3:1 against the panel.

Fix: level.ts:269 field albedo hue \* 0.55 -> hue \* 0.3 and level.ts:272 rest emissive 0.35 \* (1 + 0.8 \* rung) ->
0.18 \* (1 + 2.5 \* rung), so the field goes dark teal and the rungs carry the hue. level.ts:265 rung width 0.05 -> 0.12
and shear it into a chevron: use lvUv.x + 0.5 \* abs(fract(lvUv.y \* 0.5) - 0.5) as the grid coordinate. reticle.ts:366
VERDIGRIS -> BONE (the ink outline already exists).

Files: src/game/render/level.ts, src/game/hud/reticle.ts

### 3.4 The muzzle and the speedometer fight for the same pixels under the crosshair (major)

The muzzle and the speedometer fight for the same pixels under the crosshair

The speed bar spans x 566-714 at y 460 and the number sits at y 430-450 (style.ts .fw-speed, top 50% + 6.4em, width
14em). At rest the Stitch front sight is at x 712-745, y 420-435 (spawn.png), touching the bar's end. slide.png (10.9
m/s): the gun cants 22 degrees and moves 4 cm toward the middle (viewmodel.ts:1937-1939), the muzzle lands at (670-700,
410-440), 30 px from the crosshair, hides the 'M/S' unit and the bar from x 655, and sits on the grapple pip at
(680,400). wallrun.png: the gun covers the bar from x 690 and the fourth tier tick. The hero number is occluded in
exactly the states it exists for.

Fix: viewmodel.ts:1938 px -= 0.04 \* slide.x -> 0.012; viewmodel.ts:1939 py += 0.014 \* slide.x -> py -= 0.01 \* slide.x
(the slide lowers the gun, it does not raise it into the reticle). viewmodel.ts:133 RIGHT\_REST.x 0.158 -> 0.18. If the
gun must stay, narrow the readout instead: style.ts .fw-speed width 14em -> 10em, margin-left -5em.

Files: src/game/render/viewmodel.ts, src/game/hud/style.ts

### 3.5 HUD ink is the color of the room: 1.5-1.9:1 contrast, 8-9 px labels, stat blocks sittin... (major)

HUD ink is the color of the room: 1.5-1.9:1 contrast, 8-9 px labels, stat blocks sitting on the hands

HUD ink is bone #F2EBDD; sunlit floor is (176,169,159) and sunlit wall (202,192,178) in spawn.png: contrast 1.9:1 and
1.5:1, held up only by a 1 px outline (style.ts:26). --dim is 55% alpha (style.ts:25), about 1.3:1. At 720p the root
font is 11.2 px (hud.ts:30-32, SCALE\_MIN 0.8), so .fw-slots (0.8em) is 9 px and .fw-stat-label (0.72em) is 8 px: the
row '1 120 2 24 3 12 4 12' at y 686 cannot be read in any capture; at 1080p they are still 11 and 10 px. The health line
(x 30-178, y 690) crosses the gauntlet in every frame, and in fire-stitch-after.png, fire-kickshot-after.png,
kill-\*.png a blown-out specular and magenta bloom patch (about 70 px) sits right beside '100'. The ammo block lies on
the gun for Kickshot, Thumper and Lance (fire-lance-flash.png: '11' on a white glow). Separate tooling defect: tier
colors in captures are stale because .fw-speed-num uses a wall-clock CSS transition (style.ts:44-48): straight.png shows
16.1 m/s (tier 3, gold) in bone and grapple-release.png shows 8.1 in gold.

Fix: style.ts:26 --outline: 2 px in 8 directions plus '0 0 0.4em rgb(16 19 26 / 75%)'. style.ts:25 --dim 55% -> 80%.
.fw-slots and .fw-stat-label font-size -> 0.95em. hud.ts:30 SCALE\_MIN 0.8 -> 1.0. Raise roughness on the gauntlet's top
plate (viewmodel.ts STEEL 0.26 -> 0.5 for that part) so it cannot bloom under the health number, or move LEFT\_REST
(viewmodel.ts:134) to (-0.25, -0.235, -0.35). In tools/capture.ts add page.addStyleTag({ content:
'\*{transition:none!important}' }) so captures show true HUD state.

Files: src/game/hud/style.ts, src/game/hud/hud.ts, src/game/render/viewmodel.ts, tools/capture.ts

### 3.6 Crosshair disappears on the thing you are shooting (major)

Crosshair disappears on the thing you are shooting

Centering is exact (ink pixels at x 639-640, y 359-360 of 1280x720). But at 720p the Stitch ticks are 4.8 px long and
1.6 px wide (TICK\_LEN 6, width 2, scale 0.8; reticle.ts:52, 318) with a 0.8 px outline at 80% alpha
(reticle.ts:135-137); no pixel of the crosshair in spawn.png exceeds 0.85 in every channel. The crosshair is bone
\#F2EBDD and the target's cap and lamp are chalk #F2E9D0 at 0.85-1.5 (enemies.ts:466-467): the same color by
specification. fire-stitch-after.png: with the crosshair on the target face it cannot be separated from the pupil.
fire-stitch-flash.png and kill-hit.png: the hit flash turns the whole target white (FLASH\_POWER 0.92) under it for 60
ms, so the aim point vanishes on every hit.

Fix: reticle.ts:135 and :153 outline alpha 0.8 -> 1.0; reticle.ts:137 and :155 lineWidth = width + 4 (2 design px of ink
each side); dot() ink square 4 -> 6. Floor the reticle's own scale at 1.0 in resize() independent of the HUD scale. Then
add a crosshair color setting (default pure white fill); every arena player will look for it.

Files: src/game/hud/reticle.ts, src/game/render/enemies.ts

### 3.7 Values are flat: sunlit floor nearly equals sunlit wall, and every shaded wall is dead ... (major)

Values are flat: sunlit floor nearly equals sunlit wall, and every shaded wall is dead neutral grey

spawn.png: sunlit floor (176,169,159) = 0.40-0.43 display-linear, sunlit wall (202,192,178) = 0.54, ratio 0.75-0.8.
ART.md targets 0.16-0.22 against 0.60-0.70 (ratio about 0.3): the 'three values' law fails and floor and wall merge at
speed. Cause: the sun was raised to 50 degrees (level.ts:55-58), so the floor takes N.L 0.77 against at most 0.49 on a
wall while floor albedo stayed 0x8f8d88 (level.ts:37). Shaded walls measure (131,132,134) and (133,133,133): saturation
under 0.04 on 54.0% of seq/lap/t01200.png and 23.4% of seq/lap/t00800.png, which read as an untextured default material;
ART.md asks for shadowed ceramic 'distinctly blue'. Cause: HemisphereLight sky 0xcfddf5 and ground 0x7e7971
(level.ts:62-63) average to neutral on a vertical face. Only shaded floor goes blue (69,77,89).

Fix: level.ts:37 floor 0x8f8d88 -> 0x5f5d59 (about 0.43 of the current linear albedo; target sunlit floor at or under
0.25). level.ts:63 FILL\_GROUND 0x7e7971 -> 0x5c6880 so shaded vertical faces land near (118,128,150). Re-measure
spawn.png and t01200.png: floor to wall ratio at or under 0.45, shaded wall B - R at or over 25.

Files: src/game/render/level.ts

### 3.8 Lance shot whites out the lower-right quarter of the screen and the beam does not read (major)

Lance shot whites out the lower-right quarter of the screen and the beam does not read

Lower-right quadrant luminance, 5th percentile: 0.30 in fire-stitch-after.png, 0.52 in fire-lance-flash.png, still 0.445
in fire-lance-after.png 50 ms later; mean 0.62 -> 0.81 -> 0.75. Blacks are lifted by 0.15-0.22 over a quarter of the
frame, the gun loses its form (the dark right prong at x 980-1280, y 460-720 reads as a blurred second barrel), and the
ammo '11' sits in the haze. No crisp rail line is visible from muzzle to target, only a white blob at (600-720,
340-420). Cause: coil glow at 0.9 + 2.6 = 3.5 over the whole coil stack (viewmodel.ts:2023), flash mesh at 7x
(viewmodel.ts:2046) and flashLight 0.8 + 0.35 (viewmodel.ts:2050), all well above the bloom threshold of 1.0 on a model
kicked 16 cm toward the lens. The code comment at viewmodel.ts:2021 already admits 'bloom erases a third of the screen'.

Fix: viewmodel.ts:2023 coilLevel 0.9 + 2.6 \* x -> 0.9 + 1.1 \* x (only the wipe front crosses threshold).
viewmodel.ts:2046 uLevel 7 -> 4 when shown === WEAPON\_LANCE. viewmodel.ts:2050 0.35 \* lanceFlash -> 0.15. Spend the
saved light on the beam: LANCE\_BEAM\_WIDTH\_M 0.06 -> 0.09 (fx.ts:79) with a white core.

Files: src/game/render/viewmodel.ts, src/game/render/fx.ts

### 3.9 Targets carry no signal hue and vanish into the room at range; the death ring looks lik... (minor)

Targets carry no signal hue and vanish into the room at range; the death ring looks like a debug wireframe

spawn.png: targets at (369,198), (547,321), (578,360), (690,335) are 8-20 px grey specks on grey and bone walls; only
the nearest at (340,362), about 55 px, reads. The shader is chalk cap, chalk lamp, chalk pips on a black cage
(enemies.ts:466-475): bone on a bone room. Every other interactive thing in the gym has a reserved hue; the thing you
shoot has none. kill-late.png: the shock ring is a 12-sided double-line polygon about 130 px in radius, 1 px lines, pale
yellow on pale wall, visibly faceted; it shares TARGET\_RING\_SEGMENTS = 12 (enemies.ts:253, :1144) with the pip ring.

Fix: enemies.ts:475 lit pips uChalk \* 0.75 -> vermilion #FF3B1F \* 2.5 (ART.md: hostile cores idle at 2.5, under
bloom), and the pupil dot at enemies.ts:465 the same; keep the cap chalk. Build the PART\_SHOCK ring from its own 32-48
segment geometry instead of the 12-segment pip ring.

Files: src/game/render/enemies.ts

### 3.10 A slide is not readable as a slide (minor)

A slide is not readable as a slide

slide.png (10.9 m/s, 24 ticks into the slide) against spawn.png (0.0 m/s): same room, same horizon; the differences are
a canted gun, four sparks of 12 px or less at (485,445), (462,605), (860,523), (1085,685) and one wind streak at
(1100-1220, 408). SLIDE\_SPARKS\_PER\_S is 30 at 12 m/s (fx.ts:95) with 2 cm slivers, wind streaks start at 10 m/s
(fx.ts:97), and the slide's FOV kick is 4 degrees (camera.ts:134). A slide entry is the first speed tier a new player
finds and nothing on screen marks it.

Fix: fx.ts:95 SLIDE\_SPARKS\_PER\_S 30 -> 80 and the slide spark half-width (grind(), arr[o + 10]) 0.02 -> 0.035.
fx.ts:97 SPEED\_LINES\_FROM\_MPS 10 -> 8 while the local actor is sliding. Add two gold grind lines on the floor under
the lens edges (reuse the heat-mark ring pool) for the length of the slide.

Files: src/game/render/fx.ts, src/game/render/camera.ts

## The lead's argument

Critic 1's floor-hook fix is wrong as written: a flat cap of entry + 7 on every anchor contradicts critic 1's own
proposed sling check (17 to 21 from a run), FEEL 1.6 and LEVEL.md's 18 m/s slings. I blend the cap by anchor elevation
instead; on a scratch copy the floor hook releases at 15.5 and the reference sling test still passes. Critic 1's W-only
air steering reverses FEEL 6.2, a recorded decision. Critics 2 and 3 disagree on the Lance: 3 wants a wider, whiter
beam; 2 says the core at the muzzle is part of the white-out. The frame sides with 2. Critic 3's vermilion Target pips
contradict ART.md (Target core is chalk; vermilion never on anything inert). "Crosshair disappears" is overstated: crops
show it legible on stairs, target and panel, so only a stronger ink edge survives. Critic 2's saturated amber pellets
break "pale is yours". Some evidence is stale: fx.ts gained a shell grow-in after the captures, and the HUD sizes critic
3 quotes have already moved. The wrong tier colors are a capture artifact (one shot behind), not a HUD bug. Critic 1's
other sim numbers all reproduced when I reran the scripts.

## Task briefs

### Owner: sim

You own src/sim/\* only, plus the rows of docs/FEEL.md sections 1 to 3 for numbers you change (nobody else edits
FEEL.md). Work in /home/user/cutaway/prototypes/fps-feel. Line numbers below are as of 05:12 UTC; find by symbol. The
lead applied edits 1 to 5 to a scratch copy and reran the critic's scripts and the sim tests there; the diffs are
scratch/lead/sim-edits-1-4.diff and scratch/lead/sim-edit-5.diff. Apply by hand. Finish with `npm run check`, then
`npm run metrics` and report any check that left its band (do not edit tools/). Report each number before and after.

1. Floor hook gives 21 m/s from a run in one second (src/sim/player.ts attachGrapple and grapplePull, src/sim/types.ts).
   Add `grappleCapMps: number` to Actor (init 21 in createActor and the spawn reset; the scratch diff used `(a as any)`,
   do not). In attachGrapple after `a.grappleLen = ...`: `hs0` = horizontal speed, `elev = dy / a.grappleLen`,
   `k = saturate(elev / 0.4)`, `low = min(MOVE.grapplePullMaxSpeedMps, max(14, hs0 + 7))`,
   `a.grappleCapMps = low + (MOVE.grapplePullMaxSpeedMps - low) \* k`. In grapplePull the cap line uses
   `a.grappleCapMps` in place of `MOVE.grapplePullMaxSpeedMps`. Put 14, 7 and 0.4 in tuning.ts with units in the names.
   Do NOT use the critic's flat entry + 7 cap for every anchor: it breaks the 17 to 21 sling and LEVEL.md's routes.
   Measured on scratch: floor hook from 8.5 m/s, held, releases at 15.5 (was 21.0 for points 12 to 24 m ahead); the
   existing sling test (anchor 16 m ahead, 8 m up) is unchanged. Add a test: run, hook the floor 16 m ahead, hold:
   horizontal exit at most 15.6.

2. Held grapple on a steep anchor winches away your speed (player.ts grapplePull). Right after dx, dy, dz are normalized
   add: `if (a.grappleTicks >= MOVE.grappleHopMinTicks &&` `dy > 0.7 &&` `dx \* vel.x +` `dz \* vel.z &lt;`
   `0) { releaseGrapple(w, a, true);` `return }`. Measured, beam 14 m away, held: 75 degrees up 14.5 in, 14.7 out (was
   4.5); 60 degrees 14.5 in, 16.6 out (was 10.9); worst case over the table -0.4 m/s (was -10.0). The overhead-lift test
   still passes. Add a test: enter at 14.5 toward a beam 75 degrees up, hold, horizontal exit at least 14.

3. Tapping the grapple dodges the cooldown (player.ts releaseGrapple). Replace the 30-tick switch with
   `a.grappleCooldown = Math.round(MOVE.grappleMissCooldownTicks +`
   `(MOVE.grappleCooldownTicks - MOVE.grappleMissCooldownTicks) \* Math.min(1, a.grappleTicks / 60))`. Delete
   `grappleFreeCancelTicks` from tuning.ts (no other user). Update the assertion 'a short attach is a free cancel' in
   player.test.ts: an 18-tick tap now costs 70. Measured: the 24-tick tap chain on a 12 m ceiling drops from 40 attaches
   in 20 s to 19, and holding to auto-release averages 16.6 m/s (was 9.6, with edit 2).

4. Ledge dead band zeroes speed on the lip (player.ts stepSlideMove). Delete the block
   `// Never step up while still rising ...` with its `if (startVel.y > 0) {...}`. Measured: at 12 m/s every dead cell
   (5.1, 3.7, 1.0 m/s on arrival, ledges 0.6 to 1.6 m) becomes 11.4; mantle cells unchanged; all 83 sim tests still
   pass. Add a test: 12 m/s, jump 1.5 m before a 1.0 m ledge, arrive on top above 11. Remove the '1.05 to 1.2 m' ban
   from FEEL 1.4.

5. Three constants in src/sim/tuning.ts: `wallKeepFraction` 0.85 to 0.93, `wallHeadOnDot` 0.9 to 0.985 (fix its comment:
   10 degrees), `jumpBufferTicks` 12 to 14. Measured: a wall-kick chain entered at 11.5 now reads 13.0, 13.5, 13.9, 14.3
   ... 15.3 on the wall over 8 kicks (16.6 in the air) where it was frozen at 13.0 and 14.53; approaches 10 to 25
   degrees off head-on at 12 m/s attach at 11.2 (were bounces keeping 2.1 to 4.9); a jump pressed 12 ticks before
   landing now hops (was eaten). Update the test 'chains settle at 14.5' to a 16 to 17 band (scratch got 16.44), and
   FEEL rows 1.1, 1.3, 1.6 and the 2.5.1 text.

6. A forward Kickshot blast in the air halves your speed (src/sim/weapons.ts fireKickshot). Before `applyKnockback`,
   build the impulse, then keep only 40% of the part that opposes current horizontal velocity:
   `hs = hypot(a.vel.x, a.vel.z);` `if (hs > 1) { ux = a.vel.x / hs;` `uz = a.vel.z / hs;` `opp = impulse.x \* ux +`
   `impulse.z \* uz;` `if (opp &lt;` `0) { impulse.x -= ux \* opp \* 0.6;` `impulse.z -= uz \* opp \* 0.6 } }`. Name the
   0.4 `KICKSHOT.brakeKeep`. Backward, downward and sideways blasts are unchanged. Add a test in weapons.test.ts: a
   blast along velocity at 14.5 m/s in the air leaves at least 11 (now 7.5). Update the 'forward an air brake' sentence
   in FEEL 3.2.

### Owner: fx-enemies

You own src/game/render/fx.ts and src/game/render/enemies.ts only. Work in /home/user/cutaway/prototypes/fps-feel. Other
owners are editing viewmodel.ts, level.ts and the HUD right now; find code by symbol, line numbers are stale. The frames
in .captures/ were taken at 05:38 UTC, before the shell grow-in that is now in projectiles() (the `eyeT` and `grow`
lines): keep it, do not add a second one. Check with
`node tools/capture.ts --only fire-thumper,explosion,fire-lance,fire-stitch,fire-kickshot,kill,slide` and open the PNGs
with Read. Do not edit docs; list every spec number you changed in your report.

1. Thumper blinds its own shooter (fx.ts projectiles()). In fire-thumper-after.png a 200 px lilac disc sits on the
   crosshair; in explosion-burst.png the launch ring and stacked trail puffs cover the blast. For shells with
   `p.ownerActor === game.localActor`: (a) no puff and no ring for the first 4 m: at slot init set
   `trailPuff[slot] = -4` and `trailRing[slot] = -4` in place of `SHELL\_RING\_EVERY\_M - 0.8`; (b) local trail puffs at
   alpha 0.3 (the `stylePuffs(TRAIL\_SMOKE, ..., 0.62, ...)` call) and half of SHELL\_TRAIL\_S; (c) draw the shell
   leaving the gun: at slot init call `muzzleWorld(WEAPON\_THUMPER)`, store `muzzle - shell position` per slot, track
   meters flown per slot, and add `offset \* (1 - saturate(flown / 3))` to the drawn x, y, z. Goal: crosshair pixel
   clear 6 ticks after the shot; the blast's white core visible on explosion-burst.png.

2. Lance beam is a white blob at the muzzle (fx.ts STREAK\_VERT, beam branch). The core is clamped to 9 px and drawn at
   13x white from the muzzle, seen end-on. For kind >= 0.5 multiply brightness by `smoothstep(0.5, 6.0, -mv.z)` (fold it
   into `vMisc.z`). Do not widen LANCE\_BEAM\_WIDTH\_M. Goal on fire-lance-flash.png and fire-lance-after.png: the
   target stays visible and the helix reads as a line from about 6 m out to the hit.

3. Every hit is a full-white cutout (enemies.ts onHit, frame, writeRing). In fire-stitch-flash.png one 10-damage round
   turns the whole Target and its health pips white. Add a per-slot gain `lerp(0.35, 1, saturate((damage - 10) / 50))`
   set in onHit and multiplied into the flash written to `bodyData.fx`; under 40 damage skip the hold
   (`sFlash[i] = FLASH\_S - FLASH\_HOLD\_S`). Pass flash 0 to `writeRing` for the PART\_PIPS ring so health stays
   readable under fire. Goal: body shape and pips visible through a Stitch hit; Kickshot and Lance hits still go full
   white.

4. Kickshot does not read as ten pellets (fx.ts constants). No streak is visible in fire-kickshot-flash.png. Make each
   pellet a full-length line born complete: KICK\_TRACER\_MPS 220 to 4000, KICK\_TRACER\_M 1.5 to 1000 (in STREAK\_VERT
   the tail `s0` then stays at the muzzle and the head is at the hit from the first frame; read that math before you
   trust this), KICK\_TRACER\_FADE\_S 0.06 to 0.05 (gone by 100 ms), KICK\_TRACER\_WIDTH\_M 0.014 to 0.035, and the gain
   in `addStreak(STREAK\_KICK, ..., c, 5)` to 8. Keep the pale FIRE tint: saturated amber breaks ART law 4. Goal: ten
   distinct lines fanning into the 1 + 3 + 6 pattern on the flash frame.

5. The death ring reads as a debug wireframe (enemies.ts PART\_SHOCK). In kill-late.png (20 ticks after the kill) it is
   a 1 px, 12-sided pale polygon about 230 px wide. Raise the line floor in the discard `d > 0.012 + 0.035 \* heat` to
   about 0.03, and cut SHOCK\_S 0.2 to 0.13 so it is gone before it thins. If the 12 facets still show at full size,
   give PART\_SHOCK its own 32-segment ring.

6. A slide is barely marked (fx.ts). slide.png at 10.9 m/s shows four sparks. SLIDE\_SPARKS\_PER\_S 30 to 60 and the
   slide spark half-width in grind() 0.02 to 0.03. Nothing else: no new floor lines.

### Owner: camera-viewmodel

You own src/game/render/camera.ts and src/game/render/viewmodel.ts only. Work in /home/user/cutaway/prototypes/fps-feel.
Find code by symbol; line numbers are stale. Other owners are fixing the Lance beam near the eye (fx.ts) and the Lance
room flash (level.ts) at the same time, so judge only the gun and the flash star. Check with
`node tools/capture.ts --only fire-lance,slide,wallrun,fire-stitch,spawn` and open the PNGs with Read. Do not edit docs;
list every FEEL 4.1 number you changed in your report.

1. The Lance shot whites out the gun and the lower-right quarter of the frame (viewmodel.ts, Lance block around
   `coilLevel`). In fire-lance-flash.png and fire-lance-after.png (50 ms later) the whole viewmodel is featureless
   white. Change `0.9 + 2.6 \* Math.max(chargeSmooth, lanceFlash)` to `0.9 + 1.1 \* ...`; in the channel 2 call change
   `4.5 \* lanceFlash` to `2 \* lanceFlash`; change `0.35 \* lanceFlash` on `flashLight.intensity` to
   `0.15 \* lanceFlash`. Goal: the gun keeps its form on both frames (the dark inlay on the prong stays dark) and only
   the coil wipe front is above the bloom threshold of 1.0.

2. The Lance flash star hides the target (viewmodel.ts). `flashGeometry(4, 0.2, 0.011, 1, 0.3, 0.6)`: radius 0.2 to 0.09
   and length 0.6 to 0.3. Where `flashUniforms['uLevel'].value = 7 \* flashNow`, use 4 when `shown === WEAPON\_LANCE`.
   Hide the Lance's flash mesh after 35 ms while `flashLight` keeps the full `feel.flashS` (80 ms). Goal: the target
   silhouette and the kill marker are legible on fire-lance-flash.png, and the flash stays below the crosshair as FEEL
   4.1 says.

3. The muzzle covers the speed readout in a slide (viewmodel.ts, the `slide.x` lines). In slide.png the muzzle sits on
   the 'M/S' unit and the right end of the speed bar (bar spans x 566 to 714 near y 460 at 720p). Change
   `px -= 0.04 \* slide.x` to `px -= 0.012 \* slide.x` and `py += 0.014 \* slide.x` to `py -= 0.01 \* slide.x`: the
   slide lowers the gun, it does not raise it into the reticle. If wallrun.png still has the front sight on the bar's
   right end, move RIGHT\_REST.x from 0.158 to 0.17 and no further.

4. Stitch view kick never climbs (camera.ts KICKS[WEAPON\_STITCH]). With a shot every 75 ms and `makePunch(16, 140)` the
   kick settles at 0.43 degrees, so STITCH\_STACK\_MAX\_DEG 1.8 is never reached. Set `punch: makePunch(16, 300)` and
   `upDeg: 0.5`. Step the punch model for shots 1 to 8 and report the peaks; the target is about 1.1 to 1.4 degrees by
   shot six. Recoil is cosmetic (D6), so aim does not move.

5. The gauntlet blows out beside the health number (viewmodel.ts). In the fire-\*.png frames a white and pink bloom
   patch sits at about x 150 to 260, y 630 to 700, next to '100'. Its top plate uses STEEL (`lit(HEX\_STEEL, 0.26, 1)`):
   give that plate its own material at roughness 0.5. Do not move LEFT\_REST.

### Owner: renderer-level

You own src/game/render/renderer.ts and src/game/render/level.ts only. Work in /home/user/cutaway/prototypes/fps-feel.
Find code by symbol. Check with `node tools/capture.ts --only spawn,grapple,wallrun,straight,fire-lance` and open the
PNGs with Read; measure pixels with a short script and report the numbers before and after. Do not edit docs; list every
ART.md value you departed from in your report.

1. Grapple beams flood the frame with magenta (level.ts, MAT\_BEAM branch). grapple-release.png, 2 m under a beam, is
   48% saturated magenta with the speed number sitting on pink; in grapple.png at 12 m the beam face is magenta, not
   iron, because bloom fills between the two trim lines. Change `lvStrip(lvEdge, 0.07)` to 0.04 and multiply the
   `lvGlow` term by `mix(0.35, 1.0, smoothstep(3.0, 10.0, lvDist))`. If the face in the new grapple.png is still not
   dark iron, lower the in-range value in `mix(2.0, 3.8, inRange)` from 3.8 to 3.0. Goal: a beam reads as two bright
   lines on a dark face at any distance, and magenta pixels in the grapple release frame fall under 15%.

2. The wall-run panel is a flat teal wall over 59% of the view (level.ts, MAT\_PANEL branch). In wallrun.png the rungs
   are 1 to 2 px lines and nothing shows motion. Change the field `hue \* 0.55` to `hue \* 0.4`, the rest glow
   `0.35 \* (1.0 + 0.8 \* rung)` to `0.2 \* (1.0 + 2.5 \* rung)`, and the rung width in `lvGrid(lvUv, 0.05)` to 0.10.
   Goal: the rungs are the brightest thing on the wall and the field is a darker teal. Do not start the chevron shear
   this round.

3. Floor and wall have nearly the same value, and shaded walls are neutral grey (level.ts constants). In spawn.png the
   sunlit floor is about (176,169,159) against a sunlit wall of (202,192,178), a ratio near 0.8 where ART.md's targets
   give about 0.3; shaded walls measure (131,132,134). PALETTE floor 0x8f8d88 to 0x5f5d59, and FILL\_GROUND 0x7e7971 to
   0x5c6880. Goal on spawn.png: floor to wall luminance ratio at or under 0.5, and shaded wall blue minus red at
   least 20. Fix the comment on the floor entry to say why.

4. The Lance's room flash adds to the white-out (level.ts). FLASH\_LANCE strength 1.6 to 0.8. The gun glow and the beam
   are being reduced by other owners at the same time, so judge only the light on the floor and walls in
   fire-lance-flash.png.

### Owner: hud

You own src/game/hud/\* only. Work in /home/user/cutaway/prototypes/fps-feel. style.ts and hud.ts changed at 05:36 UTC,
after the critic read them, so the current values below are the ones in the file now; find by selector or symbol. Check
with `node tools/capture.ts --only spawn,straight,slide,wallrun,fire-stitch,kill` and open the PNGs with Read. Do not
edit docs or tools.

1. HUD ink is the color of the room (style.ts, `.fw`). Bone text on a bone wall is held up by a 1 px outline. Make
   `--outline` 2 px of ink in eight directions plus `0 0 0.4em rgb(16 19 26 / 75%)`, and `--dim` 55% to 80%.

2. The small labels cannot be read at 1280x720 (style.ts, hud.ts). `.fw-slots` font-size 0.86em to 0.95em,
   `.fw-stat-label` 0.78em to 0.95em, and SCALE\_MIN in hud.ts 0.85 to 1.0. Goal: the slot row '1 120 2 24 3 12 4 12'
   and the HULL label are readable in spawn.png.

3. The crosshair's ink edge is thin (reticle.ts strokeSegs, strokePath and dot). It is legible in the frames but only
   just on pale surfaces. Outline `globalAlpha = alpha \* 0.8` to `alpha`, and `lineWidth = width + 2` to `width + 3`,
   in both functions; grow the dot's ink square to match. This also carries the white hit marker over a flashing target.
   No crosshair color setting this round.

4. The wall-run timer is teal on a teal panel (reticle.ts). `strokeSegs(c, 2, VERDIGRIS, 1)` for the timer bar becomes
   BONE; the ink edge is already there.

5. Captures show the wrong speed tier color (style.ts). straight.png shows 16.1 m/s in bone and slide.png shows 10.9 in
   gold: each frame carries the previous shot's tier, because the CSS transitions do not advance in the headless
   capture. Remove `transition: color 0.12s` from `.fw-speed-num` and `transition: background-color 0.12s` from
   `.fw-speed-fill`; a tier change should snap anyway. Goal: straight.png gold, slide.png bone.

### Owner: audio

You own src/game/audio/\* only. Work in /home/user/cutaway/prototypes/fps-feel. Nobody in this round can hear the
result: these are read from the code, so keep each change small, run `npm run check`, and say in your report exactly
what a person with ears must confirm (ten Stitch hits in a burst should be countable). Do not edit docs; list the FEEL
4.3 hit-sound numbers you changed.

1. The hit confirm plays on the same instant as the gunshot (audio.ts flushHits). The 'fire' event plays the shot at
   `ctx.currentTime`, and flushHits schedules the confirm at the same `ctx.currentTime`, under the shot's 12 to 16 ms
   crack. Schedule everything in flushHits at `t = ctx.currentTime + 0.025` (name it HIT\_CONFIRM\_DELAY\_S), the kill
   confirm and its duck included; the streak and chain timers use the same `t`.

2. The Stitch shot sits on its own tink (audio.ts flushHits, stitchShot). The shot's band-passed noise sweeps 2300 to
   950 Hz at level 0.62 for 100 ms, straight across the 1500 Hz triangle tink at about 0.3. Change the pitch from
   `1500 \* Math.pow(0.4, x)` to `2400 \* Math.pow(0.25, x)`: 10 damage rings at 2400 Hz, 120 damage is still a 600 Hz
   thock. Under 40 damage use a sine for the main partial.

3. Nothing steps back for a heavy hit (audio.ts flushHits). The world bus ducks only on a kill. For a hit of 40 damage
   or more that is not a kill, duck by 2 dB (gain 0.794) for 40 ms with the same `duck.gain` scheduling the kill uses; a
   kill keeps its 3 dB for 120 ms.

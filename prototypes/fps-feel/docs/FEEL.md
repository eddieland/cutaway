# FERROWIND feel specification

Starting values for every builder. These numbers win over a research brief and over memory. Change one only with a bot
metric or a critic round behind it, and note it in `NOTES.md`. The simulation runs at 120 Hz: 1 tick is 8.33 ms, and a
"Ticks" column is exact. Constant names are suggestions for `MOVE` and `WEAPONS`; the values are the specification.
Derived figures (apex, reach, sling speed, time to kill) were computed from these constants by a 120 Hz script.

Source key: Q3 Quake III source, SRC Source SDK 2013, TF2 Titanfall 2 files and Apex convars, CEL Celeste, LVL level
brief, GUN gun brief, LAT latency brief, API `src/game/api.ts`, OURS chosen or derived here.

## 1. Movement constants

### 1.1 Ground, air, jump

| Constant           | Value    | Ticks | Note                                                      | Source    |
| ------------------ | -------- | ----- | --------------------------------------------------------- | --------- |
| runSpeed           | 8.5 m/s  |       | ground wish speed; diagonal input is normalized           | Q3 8.13   |
| crouchSpeed        | 4.25 m/s |       | 0.5 x run (Quake's 0.25 feels stuck)                      | OURS      |
| groundAccel        | 12 /s    |       | Quake form `accel * dt * wishSpeed`; 0 to run in 14 ticks | Q3 10     |
| friction           | 6 /s     |       | `drop = max(speed, stopSpeed) * friction * dt`            | Q3        |
| stopSpeed          | 2.5 m/s  |       | run to rest in 44 ticks over 1.15 m; zero below 0.03 m/s  | Q3 2.54   |
| gravity            | 20 m/s^2 |       | trapezoidal: move with the mean of old and new vy         | Q3 20.3   |
| jumpSpeed          | 6.9 m/s  |       | apex 1.19 m, 83 ticks of air, 5.9 m reach at run speed    | Q3 6.86   |
| doubleJumpSpeed    | 6.4 m/s  |       | +1.02 m, one per airtime                                  | TF2       |
| doubleJumpRedirect | 4.5 m/s  |       | most speed it may add toward the wish direction           | TF2 4.57  |
| airAccel           | 3.5 /s   |       | x runSpeed = 29.75 m/s^2 = 0.248 m/s per tick             | SRC form  |
| airWishCap         | 1.0 m/s  |       | caps the projection test only, never the accel term       | SRC 0.76  |
| airLowSpeed        | 4.5 m/s  |       | below this horizontal speed the cap is 4.5                | OURS      |
| coyoteTicks        | 150 ms   | 18    | ground jump still allowed after leaving a ledge           | TF2 24    |
| jumpBufferTicks    | 117 ms   | 14    | a press this early fires on the landing tick              | CEL       |
| lazyHopTicks       | 17 ms    | 2     | a held jump re-jumps after 2 grounded ticks               | OURS      |
| lazyHopKeep        | 0.9      |       | speed kept by a held-jump hop, never cut below run speed  | OURS      |
| landGraceTicks     | 25 ms    | 3     | no ground friction on the first 3 grounded ticks          | OURS      |
| stepHeight         | 0.46 m   |       | level steps are at most 0.45 m                            | Q3        |
| walkNormalY        | 0.7      |       | steeper is not ground: no friction, surfable              | Q3        |
| kickOffSpeed       | 0.25 m/s |       | no grounding while leaving the plane faster than this     | Q3        |
| eyeLerpSpeed       | 8 m/s    | 12    | eye 1.62 to 0.82 m; step-ups smooth at the same rate      | Q3 100 ms |
| knockbackTicks     | 150 ms   | 18    | no ground friction, air accel rules, after any impulse    | Q3        |
| softSpeed          | 24 m/s   |       | horizontal speed above this decays; no hard cap           | OURS      |
| softRate           | 1.0 /s   |       | `v -= (v - softSpeed) * softRate * dt`, in every state    | OURS      |

Air strafing, measured: a perfect strafe gains `d(v^2)/dt = 52 m^2/s^3`, independent of tick rate because the per-tick
accel is below the cap. One 0.69 s hop from 8.5, 12, 16, 20 m/s ends at 10.4, 13.4, 17.1, 20.9 (perfect) or 9.5, 12.7,
16.6, 20.5 (half efficiency). Air turn authority is 201, 142, 107, 85 deg/s at those speeds. Holding forward alone adds
nothing above 4.5 m/s; holding back stops a run in 0.29 s; a standing jump with forward held travels 2.8 m.

### 1.2 Slide

| Constant           | Value     | Ticks | Note                                                       | Source   |
| ------------------ | --------- | ----- | ---------------------------------------------------------- | -------- |
| slideMinSpeed      | 6.0 m/s   |       | crouch below this, slide at or above it; ground only       | TF2      |
| slideBoost         | 3.0 m/s   |       | added along horizontal velocity at entry                   | TF2 3.8  |
| slideBoostCap      | 12.5 m/s  |       | boost is `min(3.0, 12.5 - speed)`, never negative          | TF2 10.2 |
| slideBoostCooldown | 2.0 s     | 240   | from the boosted entry; unboosted slides are free          | TF2      |
| slideDecel         | 3.0 m/s^2 |       | constant, not exponential: fast slides carry far           | TF2 1.27 |
| slideSlopeGravity  | 1.0       |       | x gravity along the ground plane; break-even slope 8.6 deg | OURS     |
| slideSteerRate     | 70 deg/s  |       | heading turns toward the wish direction, speed unchanged   | OURS     |
| slideEndSpeed      | 4.0 m/s   |       | below it the slide becomes a crouch                        | OURS     |

A flat slide from 11.5 m/s lasts 2.5 s and 19.4 m. A 16 m ramp entered at 11.5 m/s exits at 14.2 (15 deg), 16.0 (20 deg)
or 17.5 m/s (25 deg): the +3 to +6 m/s the level brief expects.

### 1.3 Wall-run and wall-jump

| Constant         | Value    | Ticks | Note                                                         | Source      |
| ---------------- | -------- | ----- | ------------------------------------------------------------ | ----------- |
| wallReach        | 0.35 m   |       | hull side to wall; probed left, right and along velocity     | TF2 0.33    |
| wallMaxNormalY   | 0.2      |       | walls within 11 degrees of vertical                          | LVL         |
| wallMinSpeed     | 5.0 m/s  |       | horizontal speed to attach; the run ends below 3.0           | OURS        |
| wallKeepFraction | 0.93     |       | tangent speed is at least this share of the entry speed      | OURS        |
| wallRunSpeed     | 11.0 m/s |       | forward held: accelerate along the wall up to this           | TF2 10.7    |
| wallRunAccel     | 25 m/s^2 |       | 8.5 to 11.0 in 0.1 s; no friction and no cap above 11.0      | TF2 38      |
| wallAttachUp     | +2.0 m/s |       | `vy = clamp(vy + 2.0, 1.0, 3.5)`: arrests a fall             | TF2 6.35    |
| wallGravity      | 0 to 0.5 | 180   | gravity scale, linear ramp over 1.5 s                        | TF2 to 1.0  |
| wallRunTicks     | 1.75 s   | 210   | then a 1.5 m/s push off the wall                             | TF2         |
| wallStick        | 2.0 m/s  |       | velocity into the wall each tick, clipped by collision       | OURS        |
| wallJumpAway     | 6.5 m/s  |       | along the wall normal                                        | TF2 5.2     |
| wallJumpUp       | 6.9 m/s  |       | vy is set, not added                                         | TF2 5.8     |
| wallJumpForward  | 2.0 m/s  |       | forward held: `min(2.0, 13.0 - tangentSpeed)`, never below 0 | TF2 2.03    |
| wallCoyoteTicks  | 83 ms    | 10    | wall-jump still allowed after the wall runs out              | OURS        |
| wallCooldown     | 250 ms   | 30    | no attach to any wall after a run ends                       | TF2 0.2-0.4 |
| wallRollDeg      | 12 deg   |       | camera rolls away from the wall (section 4.4)                | TF2 15      |

On the wall: a level attach (vy 2.5 after the lift) peaks +1.45 m at 0.86 s and is back at entry height at 1.5 s; a
falling attach (vy 1.0) peaks +0.37 m. The natural exit is a jump near the top. A kick from an 11 m/s run leaves at 12.8
m/s, 31 degrees off the wall; with forward held a chain entered at 11.5 climbs 13.0, 13.5, 13.9, 14.3 on the wall kick
by kick, to 15.3 on the wall and 16.6 in the air after 8 kicks. Chains keep all of a faster entry speed. An approach
more than 10 degrees off head-on attaches: at 12 m/s, 10 to 25 degrees off, it keeps 11.2. A kick crosses 5.3 m of wall
spacing level, 6.1 m with a 1 m drop, 7.4 m with a double jump.

### 1.4 Mantle

| Constant       | Value       | Ticks    | Note                                             | Source   |
| -------------- | ----------- | -------- | ------------------------------------------------ | -------- |
| mantleReachUp  | 1.3 m       |          | ledge top at most this far above the feet        | LVL      |
| mantleMinUp    | 0.46 m      |          | anything lower is a step                         | Q3       |
| mantleProbe    | 0.45 m      |          | forward hull trace that finds the wall           | TF2 0.13 |
| mantleTicks    | 0.18-0.30 s | 22 to 36 | `round(22 + 14 * height / 1.3)`                  | TF2 0.35 |
| mantleKeep     | 0.85        |          | exit speed is `max(0.85 * entry speed, 5.0 m/s)` | OURS     |
| mantleCooldown | 250 ms      | 30       |                                                  | TF2      |

Ledge bands for the level: step to 0.45 m, jump onto to 1.0 m, mantle from a single jump to 2.4 m (reach 2.49), mantle
from a double jump to 3.4 m (reach 3.51). Do not build ledges at 2.4 to 2.6 m. A jump that meets a face while rising,
with the top less than a step (0.46 m) above the feet, steps onto it with its speed: 11.4 of 12 m/s.

### 1.5 Grapple

| Constant            | Value        | Ticks | Note                                                     | Source      |
| ------------------- | ------------ | ----- | -------------------------------------------------------- | ----------- |
| grappleRange        | 25 m         |       | HUD range; the hook still bites out to 27 m              | job brief   |
| grappleHookSpeed    | 80 m/s       |       | 0.667 m per tick, one ray per tick; 25 m in 0.31 s       | TF2 76      |
| grapplePullAccel    | 30 m/s^2     |       | toward the anchor, only while closing speed < target     | TF2 25.4    |
| grapplePullTarget   | 10 to 20 m/s | 72    | closing-speed target, ramps over 0.6 s from attach       | TF2 to 20.3 |
| grapplePullMaxSpeed | 21 m/s       |       | the pull never raises total speed above max(cap, speed)  | OURS        |
| grappleLowCap       | 14 m/s, +7   |       | level anchor: cap is `min(21, max(14, entry + 7))`       | OURS        |
| grappleFullCapElev  | 0.4          |       | rope elevation sine (24 degrees) where the cap is 21     | OURS        |
| grappleSteepDirY    | 0.7          |       | steeper rope (44 degrees) pulling against you lets go    | OURS        |
| grappleGravity      | 0.35         |       | gravity scale while attached                             | TF2 .25-.7  |
| grappleNear         | 2.0 m        |       | auto-release distance (2.5 m for an enemy anchor)        | TF2 0.8-1.3 |
| grappleMaxTicks     | 2.5 s        | 300   | auto-release                                             | OURS        |
| grappleReleaseHop   | +3.0 m/s     |       | on release, if vy < 7: `vy = min(vy + 3.0, 7.0)`         | TF2 +5.08   |
| grappleExitUpMax    | 10 m/s       |       | vy clamp on release: at most 2.5 m of rise afterwards    | OURS        |
| grappleCooldown     | 1.25 s       | 150   | after an attach of 60 ticks or more                      | OURS        |
| grappleMissCooldown | 300 ms       | 36    | after a miss; an attach of t ticks costs 36 + 114 * t/60 | TF2 grace   |

Measured from a run at 8.5 m/s toward an anchor 16 m ahead and 8 m up: a 0.25 s tug releases at 15.5 m/s, 0.5 s at 20.0
m/s, and holding auto-releases at 0.87 s with 19.1 m/s horizontal and 8.5 m/s up. Entering at 20 m/s the pull only
steers. An anchor straight overhead lifts you 0.6 m above itself and no further. A hook on the floor 16 m ahead, held
from the same run, releases at 15.5 m/s. Entering at 14.5 m/s under an anchor 75 degrees up and holding leaves at 14 m/s
or more. An 18-tick tap costs a 70-tick cooldown.

### 1.6 Speed tiers

| Tier                      | Speed m/s    | How                                                              |
| ------------------------- | ------------ | ---------------------------------------------------------------- |
| Run, lazy hops            | 8.5          | holding jump keeps run speed; faster, it bleeds 10% a landing    |
| Slide entry               | 11.5         | +3.0 boost once per 2 s; a hop 0.3 s later still has 10.6        |
| Timed hops with strafing  | 9.5 to 14.7  | half efficiency: 9.5, 10.4, 11.2, 12.0 and 14.7 after 8 hops     |
| Wall-run, wall-kick       | 11-15, 16.5  | the fastest surface a beginner can find; first kick 14.5         |
| Slide ramp (20 deg, 16 m) | 16.0         | terrain teaches carrying speed                                   |
| Kickshot air blast        | +7.0         | along minus view direction; +4.2 for later blasts in one airtime |
| Kickshot boost cap        | 16.0         | `boostCapMps`: a kick adds no horizontal speed past this         |
| Thumper jump              | +8.2 to +8.9 | upward; 5.7 to 6.3 m apex with a jump, for 14 to 15 health       |
| Grapple tug, sling        | 15.5, 18-21  | 0.25 s tug; held sling                                           |
| Soft ceiling              | 24 to 25     | no hard cap; a perfect strafe bot settles at 25.0 after 60 s     |

Bot checks (the metrics run fails outside the band): rest to 99% of run speed in 14 ticks +/-1; run to rest in 44 +/-2;
jump apex 1.19 m in 83 ticks; perfect strafe `d(v^2)/dt` 49 to 55; forward-only air gain at 8.5 m/s is 0; a buffered hop
keeps 100% and a lazy hop from 12 m/s keeps 89 to 91%; flat slide from 11.5 m/s goes 18.5 to 20.5 m; wall arc peak 1.3
to 1.6 m; wall-kick chain 14 to 17 m/s; held grapple sling exits at 17 to 21 m/s; Thumper jump apex 5.5 to 6.5 m.

## 2. State rules

One tick of `stepActorMove`, in order: (1) timers count down, button edges are read against `prevButtons`; (2) grapple;
(3) if mantling, advance it and stop; (4) ground probe and landing; (5) mantle check, then wall-run check; (6) jump
resolution; (7) crouch and slide state; (8) one acceleration model (wall-run, slide, ground or air), then the grapple
pull, then gravity; (9) soft speed drag; (10) slide move with step-up, eye height lerp. When two states could start on
one tick the order is mantle, wall-run, slide. The grapple overlays any state except the mantle.

### 2.1 Ground and knockback

1. Ground is a walkable plane (normal y >= 0.7) within the probe below the hull, unless velocity leaves that plane
   faster than 0.25 m/s (ramps launch you).
2. Landing emits `land` with the downward speed, sets `airJumps = 1`, clears the same-wall lockout and clips velocity to
   the plane. On a slope that clip turns fall speed into downhill speed: the slope-landing boost.
3. Jump resolution runs before friction. A tick that jumps runs the air model and takes no friction.
4. Otherwise: friction (skipped while `knockbackTicks` run), then `accelerate(wishDir, runSpeed, groundAccel)`, then
   clip to the ground plane and restore the pre-clip speed, so slopes redirect momentum instead of draining it.
5. `accelerate`: `add = wishSpeed - dot(vel, wishDir)`; when positive,
   `vel += wishDir * min(accel * dt * wishSpeed, add)`. Horizontal speed is never clamped anywhere in the player code;
   only `softRate` touches it.
6. `applyKnockback` adds the impulse as given, in m/s (actors have no mass), and sets `knockbackTicks = 18`: no ground
   friction and air-rule acceleration, so your own feet cannot cancel a blast. An upward part above 1.0 m/s lifts the
   actor off the ground that tick. It never ends a slide, a wall-run or a grapple and does not reset `airJumps`.

### 2.2 Jump, coyote, buffer, double jump

1. A jump press sets `jumpBufferTicks = 14`. The first rule below that applies consumes the buffer.
2. Mantling: the jump waits and fires on the mantle's last tick as a ground jump (mantle-hop).
3. Wall-running, or within 10 ticks of a wall running out: wall-jump (2.5).
4. On the ground, or `airTicks <= 18` after walking or sliding off a ledge (not after a jump): ground jump with
   `vy = 6.9 + max(0, vy)`, so a jump up a ramp stacks and a jump down one is never smaller. Horizontal velocity is
   untouched. The kind is `slide` out of a slide (the slide-hop), otherwise `ground`.
5. Attached to the grapple: release it (2.7), then double jump as below.
6. Airborne with `airJumps > 0`: when falling, first trace the hull down by `-vy * 0.1 + 0.1` m. If walkable ground is
   there, keep the buffer and do not spend the double jump (landing prediction: the press becomes a perfect hop). Else
   double jump, kind `double`: `vy = 6.4 + 0.25 * max(0, vy)`, and horizontal velocity gains
   `clamp(8.5 - dot(vel, wishDir), 0, 4.5)` along the wish direction: it redirects or brakes, and adds nothing forward.
7. A buffered press followed by a landing inside 14 ticks jumps on the landing tick with zero friction ticks.
8. Jump held with no buffered press (lazy hop): jump once grounded for 2 ticks and scale horizontal speed by 0.9, never
   below run speed. The same cost applies out of a slide. Timing the press is rewarded; holding still works.
9. `airJumps` resets to 1 on landing, wall attach, mantle end and grapple attach.

### 2.3 Air

1. `cap = horizontalSpeed < 4.5 ? 4.5 : 1.0`, then `add = cap - dot(vel, wishDir)`; when positive,
   `vel += wishDir * min(airAccel * runSpeed * dt, add)`. The accel term uses the full run speed, never the cap.
2. No air friction. Surfaces steeper than walkable are air: pushing into one while the clip removes the into-plane part
   is surfing, and it works with these numbers.
3. Crouch in the air lowers the hull from the top (feet stay), so a held crouch slides on landing.

### 2.4 Crouch and slide

1. Starts when crouch is held on the ground at 6.0 m/s or faster: on the press, or on the landing tick when it was held
   in the air. Never starts in the air. Below 6.0 m/s the same button is a crouch.
2. Entry: hull and eye go low, `slideStart` is emitted, and if `slideBoostCooldown` is 0 the velocity gains
   `min(3.0, 12.5 - speed)` along itself (nothing when negative) and the cooldown is set to 240.
3. Every tick: no ground friction, no ground acceleration. Speed drops by `3.0 * dt`. Gravity along the ground plane is
   added in full (downhill gains, uphill costs). The heading turns toward the wish direction at up to 70 deg/s. Velocity
   is clipped to the plane without the speed restore.
4. Ends on: jump (slide-hop, speed kept, no friction tick); crouch released (stand if the standing hull fits, else
   crouch); speed below 4.0 m/s (crouch); leaving the ground. Emits `slideEnd`. Kindness: a new slide may start on the
   very next landing; the cooldown gates only the boost. A grounded actor with `vel.y <= 0.25` m/s stays on ground that
   drops up to `stepHeightM` (0.46 m), so "leaving the ground" no longer ends a slide at a down-crest.

### 2.5 Wall-run and wall-jump

1. Starts when all hold: airborne for 6 ticks or more with no walkable ground within 0.6 m below; not mantling, not
   grapple-attached, `wallCooldown` 0; entry speed (horizontal, or `carrySpeed` if more) 5.0 m/s or more; a 0.35 m hull
   trace to the left, the right or along horizontal velocity hits a surface with `abs(normal.y) <= 0.2` and no
   `SURF_NOWALLRUN`; velocity is not within 10 degrees of head-on (`dot <= 0.985`); the wish direction does not point
   away (`dot <= 0.5`); and it is not the same wall as the last run. Wall magnetism: no key toward the wall is needed.
2. Same wall means the same brush, or a normal within `dot > 0.9` whose plane is within 0.5 m of the last one. The
   lockout clears on landing, on attaching to a different wall, on mantle end and on grapple attach.
3. On attach: tangent speed is `max(projected speed, 0.93 * entry speed)` along the wall in the direction of travel;
   `vy = clamp(vy + 2.0, 1.0, 3.5)`; `airJumps = 1`; `wallSide` is set; `wallrunStart` is emitted.
4. Every tick: probe 0.5 m toward the wall. With forward held and tangent speed below 11.0, accelerate along the tangent
   at 25 m/s^2; with back held, brake at 12 m/s^2; otherwise keep speed. Gravity is scaled by
   `0.5 * min(1, wallTicks / 180)` and vy stays within -9 to +3.5. Add 2.0 m/s into the wall before the slide move.
5. Ends on: jump (wall-jump); 210 ticks (push 1.5 m/s off the wall); a crouch press (same push); holding away for 6
   ticks; tangent speed below 3.0 m/s; landing; grapple attach; a mantle starting; the probe missing or the normal
   bending over 37 degrees in a tick (only this opens the 10-tick wall coyote). Every end sets `wallCooldown = 30`.
6. Wall-jump: horizontal velocity becomes `tangent * (tangentSpeed + bonus) + normal * 6.5`, where the bonus is
   `min(2.0, 13.0 - tangentSpeed)` with forward held, never negative; `vy = 6.9`; kind `wall`.

### 2.6 Mantle

1. Starts when all hold: airborne and falling no faster than 12 m/s, or wall-running; cooldown 0; a 0.45 m forward hull
   trace hits a wall; wish direction and view yaw are each within 50 degrees of straight at it (`dot >= 0.64`); a trace
   down from above finds a walkable top 0.46 to 1.3 m above the feet; the standing hull fits there (else the low hull,
   ending crouched). Ledge forgiveness: no button, brushing the lip counts, and a fall past a ledge still catches it.
2. On start: record `mantleFrom`, `mantleTo` (hull center 0.45 m past the lip) and the entry horizontal speed; emit
   `mantle` with the height; set the duration to `round(22 + 14 * height / 1.3)` ticks.
3. Every tick, with `t` running 0 to 1: height follows `1 - (1 - t)^2` and horizontal position follows `t^2` (up first,
   then in). Collision is skipped because the path was traced at the start. Velocity is zero. Weapons keep firing.
4. At `t = 1`: horizontal velocity is `max(0.85 * entry speed, 5.0)` along the entry direction (straight in when the
   entry was more than 70 degrees off), `vy = 0`, grounded, `airJumps = 1`, cooldown 30. A buffered jump fires here.

### 2.7 Grapple

1. A grapple press when idle with `grappleCooldown` 0 fires the hook from the eye along the view direction at 80 m/s,
   one ray per tick, for at most 27 m. Emits `grappleFire`.
2. The hook attaches to the first brush without `SURF_NOGRAPPLE`, or to an enemy capsule. A miss or a refused surface
   retracts at once with the 36-tick cooldown.
3. On attach: `grappleLen` is the distance from the chest (feet + 1.0 m). Velocity is kept in full, except that downward
   vy is scaled by 0.4. On the ground, `vy = max(vy, 2.5)` and the actor leaves the ground. `airJumps = 1`. Friction is
   suspended for 18 ticks. An enemy anchor flinches for 30 ticks. Emits `grappleAttach`. The pull's speed cap is set
   here from the rope's elevation `e = dy / grappleLen`: `low = min(21, max(14, horizontal speed + 7))` and
   `cap = low + (21 - low) * clamp(e / 0.4, 0, 1)`. A hook on the floor ahead is a tug; one overhead is the sling.
4. Every tick while attached, with `dir` from chest to anchor and `closing = dot(vel, dir)`:
    - After 12 ticks, if `dir.y > 0.7` and the horizontal part of `dir` opposes horizontal velocity, release: a steep
      rope would only winch your speed away.
    - If `closing >= 4`, the release is armed. If armed and `closing < 0`, release: you have passed the anchor.
    - `target = 10 + 10 * min(1, ticks / 72)`. If `closing < target`, add `min(30 * dt, target - closing)` along `dir`,
      then scale velocity back to `max(cap, speed before the add)` if it went above that.
    - Gravity is scaled by 0.35. Normal air steering still applies, so strafing bends the line.
    - Rope: if the distance is at least `grappleLen` and `closing < 0`, remove the outward part of velocity. Then
      `grappleLen = min(grappleLen, distance)`: the rope reels in and never pays out.
5. Releases on: button up; jump (then a double jump); distance below 2.0 m; the passed-anchor and steep-rope rules; 300
   ticks; the ray from eye to anchor blocked for 6 ticks by a surface that refuses the hook (one that takes it becomes
   the anchor, with `grappleLen` reset to it); the anchored enemy dying. Emits `grappleRelease`.
6. On release after 12 or more attached ticks: if `vy < 7`, `vy = min(vy + 3.0, 7.0)`; then `vy = min(vy, 10)`.
   Horizontal velocity is untouched. Friction is suspended for 18 ticks. Cooldown
   `round(36 + 114 * min(1, attached ticks / 60))`: 70 for an 18-tick tap, 150 from 60 ticks. Kindness: holding is
   always safe; every held grapple ends with speed kept.

## 3. Weapons

Shared rules. Shots leave the eye along the command's yaw and pitch; recoil never moves aim (D6). No accuracy penalty in
the air, on a wall, in a slide or on the rope. Refire timers are per weapon, so a switch never shortens one (the weapons
author adds the array). Fire repeats while held, except the Lance. Speed for the Stitch and the Lance is the full 3D
speed. The crit zone is the top 25% of the enemy capsule unless the kind defines a weak point. Spread uses `world.rng`.
Knockback to an enemy is the listed impulse divided by the kind's mass (1.0 at 100 health). The player has 100 health.

| Stat                 | Stitch          | Kickshot            | Thumper               | Lance                 |
| -------------------- | --------------- | ------------------- | --------------------- | --------------------- |
| Kind                 | hitscan         | hitscan, 10 pellets | projectile            | hitscan, pierces 4    |
| Damage               | 10              | 12 a pellet (120)   | 100 direct, 80 splash | 40 to 110 by charge   |
| Fire interval, ticks | 9 (13.3 /s)     | 90 (0.75 s)         | 96 (0.8 s)            | 72 charge, 84 recover |
| Spread half-angle    | 0.15 to 3.6 deg | pattern, 3.6 deg    | none                  | 0, beam radius 0.08 m |
| Speed, gravity       | instant         | instant             | 30 m/s, 4 m/s^2       | instant               |
| Range, falloff       | 300 m, none     | 8 m full, 25 m 35%  | lives 480 ticks       | 300 m, none           |
| Splash radius        | none            | none                | 3.5 m, linear to 0    | none                  |
| Crit                 | x1.5            | none                | none                  | x1.5                  |
| Knockback to others  | 0.4 m/s         | 0.9 m/s a pellet    | 10 m/s x falloff      | 8 m/s x charge        |
| Knockback to self    | none            | 3.0 ground, 7.0 air | 12 m/s x falloff      | none                  |
| Self damage          | none            | none                | splash x 0.25, max 20 | none                  |
| Ammo (Phase 1)       | 120             | 24                  | 12                    | 12                    |
| Raise time, ticks    | 18              | 24                  | 28                    | 28                    |
| Source               | GUN, OURS       | OURS                | Q3 rocket 100, 3.05 m | Q3 rail, OURS         |

Movement hooks, exact:

1. **Stitch tightens with speed.** `s = saturate((speed - 3) / 11)`: 0 at 3 m/s, 1 at 14 m/s. The cone in degrees is
   `lerp(0.6, 0.15, s) + bloom * lerp(3.0, 0.6, s)`. Each shot adds 0.16 to `bloom` (at most 1); it decays at 1.4 per
   second. Standing: 0.6 on the first shot, 2.1 after nine, 3.6 at worst. At run speed: 0.38 to 2.2. At 14 m/s and
   above: 0.15 to 0.75, a laser. Points are uniform in the disc.
2. **Kickshot kicks the shooter.** Pattern: 1 pellet at the center, 3 on a 1.5 degree ring, 6 on a 3.6 degree ring, the
   whole pattern rotated by a seeded angle, each pellet jittered 0.25 degrees. All ten land on a 100 health enemy inside
   about 6 m: a one-shot. On firing, `applyKnockback(-viewDir * K)`. K is 3.0 on the ground; 7.0 in the air, or from the
   ground at a pitch below -45 degrees (the shotgun jump: 1.2 m alone, 4.8 m right after a jump); 4.2 for every further
   blast before touching ground or a wall. Backward it is a boost. Forward it is a soft brake: only 40% (`brakeKeep`) of
   the part of the kick that opposes your own horizontal velocity is applied, so a blast along a 14.5 m/s flight leaves
   11.7 m/s, not 7.5. The horizontal kick is cut to the share that fits under 16 m/s (`boostCapMps`), or under the speed
   you already had if that is higher; the lift is never cut. Jump and fire held with the gun pointed backward peaks at
   16.0 m/s and holds 14.4 after 6 s (it was 26).
3. **Thumper is the rocket jump.** Splash damage and knockback fall linearly with the distance from the blast to the
   target's center and need a clear ray to it. A direct hit deals 100 and the full 10 m/s along the flight direction
   plus 4 m/s up, which pops enemies into the air for a follow-up. On yourself: 12 m/s at the center and a quarter of
   the splash damage, so a jump with a shot at your feet reaches about 6 m for 14 health. The shell explodes on any
   contact at any range (no arming distance) and does not inherit the shooter's velocity.
4. **Lance pays for speed.** Holding fire charges 0 to 1 over 72 ticks (`chargeStart` on the first); releasing fires. A
   release below 0.2 keeps charging to 0.2 and then fires, so a tap is never a dead click. A full charge may be held 240
   ticks, then it fires by itself. `damage = lerp(40, 110, charge) * (1 + 0.75 * saturate((speed - 8) / 12))`, speed
   read on the firing tick: x1.0 at run speed or below, x1.375 at 14 m/s, x1.75 at 20 m/s. Charging costs no movement.
   Switching away drops the charge.

Time to kill with perfect aim, from the trigger press (shots in brackets). Bot acceptance at 75% accuracy: 100 health in
0.5 to 1.0 s, 180 in 1.0 to 1.8 s, 400 in 2.4 to 4.0 s, each with at least one weapon.

| Case                             | Damage | 100 health  | 180 health  | 400 health  |
| -------------------------------- | ------ | ----------- | ----------- | ----------- |
| Stitch, body                     | 10     | 0.68 s (10) | 1.27 s (18) | 2.92 s (40) |
| Stitch, crits                    | 15     | 0.45 s (7)  | 0.82 s (12) | 1.95 s (27) |
| Kickshot, all pellets            | 120    | 0 s (1)     | 0.75 s (2)  | 2.25 s (4)  |
| Kickshot, 7 of 10 pellets        | 84     | 0.75 s (2)  | 1.50 s (3)  | 3.00 s (5)  |
| Thumper, direct                  | 100    | 0 s (1)     | 0.80 s (2)  | 2.40 s (4)  |
| Lance, full charge, standing     | 110    | 0.60 s (1)  | 1.90 s (2)  | 4.50 s (4)  |
| Lance, full charge, 14 m/s, crit | 227    | 0.60 s (1)  | 0.60 s (1)  | 1.90 s (2)  |
| Lance, full charge, 20 m/s, body | 193    | 0.60 s (1)  | 0.60 s (1)  | 3.20 s (3)  |

## 4. Feedback timings

All of this is render side: in milliseconds, evaluated every rendered frame with closed-form decay, driven by its own
generator (never `world.rng`), and never written into the simulation. View kick and shake scale with `settings.shake`,
bob with `settings.viewBob`. Fire feedback starts on the frame that ran the firing tick.

### 4.1 Per weapon

| Weapon   | Kick deg: up, yaw, roll | Peak ms | To 10% ms | Model: cm, deg, ms | Flash ms | Light m |
| -------- | ----------------------- | ------- | --------- | ------------------ | -------- | ------- |
| Stitch   | 0.35, +/-0.12, +/-0.10  | 16      | 140       | 3.5, 2.5, 110      | 25       | 5       |
| Kickshot | 3.2, +/-0.6, +/-1.0     | 25      | 320       | 13, 9, 300         | 45       | 9       |
| Thumper  | 2.2, +/-0.3, +/-0.8     | 30      | 380       | 10, 6, 350         | 60       | 7       |
| Lance    | 1.2 + 2.8c, 0, +/-0.5   | 20      | 300       | 4 + 12c, 7, 400    | 80       | 10      |

`c` is the charge. "Model" is the viewmodel's kick back, pitch up and settle time. View kicks are the cosmetic offsets
`kickPitch`, `kickYaw`, `kickRoll`: fast attack, slow release, a critically damped spring stepped at 1/240 s or its
closed form, always back to zero. Stitch kick stacks to at most 1.8 degrees. The Kickshot pumps from 250 to 600 ms. The
Lance narrows the field of view by 2 degrees x c while charging and punches it +3 degrees x c on firing, back in 160 ms.
Flashes get a random roll and scale per shot and stay below the crosshair. Source: GUN; Q3 flash 20 ms, light 8 m.

### 4.2 Screen shake

`shake = trauma^2`. Rotation only: pitch and yaw up to 1.4 degrees, roll up to 2.4, each `max * shake * noise(t)` with
smooth noise near 24 Hz. Trauma is clamped to 1 and decays linearly at 1.5 per second. Source: Eiserloh, through GUN.

| Event             | Trauma                 | Event                       | Trauma                       |
| ----------------- | ---------------------- | --------------------------- | ---------------------------- |
| Stitch shot       | 0.04                   | Explosion at distance d     | 0.65 x (1 - d / 14 m)        |
| Kickshot shot     | 0.30, +0.05 in the air | Damage taken                | 0.15 + 0.5 x damage / 100    |
| Thumper shot      | 0.22                   | Landing, impact over 10 m/s | 0.02 a m/s over, at most 0.3 |
| Lance shot        | 0.15 + 0.25c           | Kill (not by the Stitch)    | 0.10                         |
| Lance held charge | floor of 0.10c         | Wall-jump, grapple attach   | 0.05, 0.08                   |

### 4.3 Hit stop, markers, sound, tracers

Hit stop is a time scale on the simulation clock in `main.ts`. Mouse look, the camera and the HUD stay live, and the
scale eases back over 30 ms. Headless runs and trial clocks count ticks, so they are unaffected.

| Cue             | Timing and shape                                                                               |
| --------------- | ---------------------------------------------------------------------------------------------- |
| Hit stop, none  | kills by the Stitch: the marker and the sound carry it                                         |
| Hit stop, light | 45 ms at time scale 0.10: Kickshot kills, Thumper direct kills. Own death: 400 ms at 0.25      |
| Hit stop, heavy | 70 ms at 0.05: Lance kills, or any 400 health enemy; a second kill extends once to 90 ms       |
| Hit marker      | on the frame the hit resolves; 4 ticks at 45 degrees, gap `5 + damage / 20` px, white, 110 ms  |
| Crit, kill      | crit: 1.25x, amber, 140 ms, 1 px ring. Kill: 1.6x, enemy hue, 260 ms, ticks fly out 8 px       |
| Enemy reaction  | white flash 60 ms, flinch 150 ms, knockback along the shot                                     |
| Hit sound       | 35 ms click; pitch `1500 Hz * 0.4^saturate((damage - 10) / 110)`: tink for 10, thock for 120   |
| Hit streak      | +0.5 semitone per hit inside 300 ms, at most +6; 3% random detune; pellets in one tick sum     |
| Crit sound      | the hit sound plus a bell partial at 2.5x its pitch, 90 ms                                     |
| Kill confirm    | separate and lower: 180 Hz thump (12 ms in, 140 ms out) under a 1760 Hz bell, 200 ms           |
| Kill chain      | bell +2 semitones per kill inside 2 s, at most +10; other effects duck 3 dB for 120 ms         |
| Stitch tracer   | every shot; 320 m/s, 4 m streak, from the viewmodel muzzle to the simulated hit point          |
| Other tracers   | Kickshot: every pellet, 220 m/s, 1.5 m, 60 ms fade. Lance: instant, 6 cm x charge, 350 ms fade |
| Thumper shell   | drawn at its simulated position, interpolated; smoke trail lives 600 ms                        |

### 4.4 Camera, field of view, crosshair, health

| Effect           | Value                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| Speed FOV kick   | +14 degrees horizontal x `smoothstep((speed - 9) / 15)`: 0 at run speed, full at 24 m/s        |
| FOV smoothing    | exponential, 180 ms time constant; wind gain and pitch in the audio follow the same curve      |
| Slide, grapple   | slide +4 degrees (150 ms in, 250 out); grapple attached +3 degrees (120 ms in, 300 out)        |
| FOV limits       | effects add to at most +18 degrees; final horizontal at most 140; sensitivity never changes    |
| Wall-run roll    | 12 degrees away from the wall; 140 ms in, 220 ms out (TF2 15: our view is wider, so less)      |
| Strafe lean      | 0.19 degrees per m/s sideways, at most 2.5 (Q3 `cg_runroll`); sliding, up to 4 into the steer  |
| Landing dip      | impact over 4 m/s: `0.04 + 0.26 * saturate((impact - 4) / 16)` m; 90 ms down, 260 ms back      |
| Landing extras   | up to 3 degrees of pitch on the same envelope; viewmodel dips 25%; all halved into a slide     |
| Bob              | ground only, not sliding: 2.2 cm up, 1.2 cm side, 0.35 degrees roll at run speed               |
| Bob cadence      | one cycle per 2.6 m; a footstep on each downbeat; fades out from 11 to 15 m/s                  |
| Viewmodel        | bobs twice the camera, 60 ms behind; lags turns 0.03 degrees per deg/s, at most 4, back in 120 |
| Stitch crosshair | honest: radius is the simulated cone, `tan(cone) / tan(hFov / 2) * width / 2` px, at least 3   |
| Other crosshairs | Kickshot: ring at 3.6 degrees, +10 px pulse for 250 ms. Thumper: +8 px pulse for 300 ms        |
| Lance crosshair  | ring closes from 28 px to 4 px with charge, flashes when full; pips light at 12, 16, 20 m/s    |
| Grapple pip      | lit when a valid surface is within 25 m under the crosshair; its ring drains over the cooldown |
| Low health       | below 35: vignette pulse at 1.4 Hz, full at 15; up to 30% desaturation and a 1.2 kHz low-pass  |
| Damage taken     | view kick `2 + 0.06 * damage` degrees (at most 7) away from the source; 90 ms in, 350 ms out   |
| Damage direction | red arc for 1.0 s, screen tint 400 ms; the kick is 1.5x below 40 health (Q3 scales likewise)   |

## 5. Loop and input defaults

| Item            | Default                                                                                   | Source |
| --------------- | ----------------------------------------------------------------------------------------- | ------ |
| Simulation step | 1/120 s from an accumulator; frame delta clamped to 0.1 s; at most 8 ticks a frame        | LAT    |
| Delta snapping  | refresh period is the median of the first 30 deltas; snap within 0.3 ms of a multiple     | LAT    |
| Interpolation   | positions and eye height by `alpha`; view angles never; `prev = current` on spawn         | LAT    |
| Frame order     | input, ticks, events to systems, camera from live angles, render; `fpsCap` 0 by default   | LAT    |
| Sensitivity     | degrees per mouse count = `sensitivity / 100`; default 2.2 (0.022); slider 0.2 to 12      | API    |
| Turn distance   | the default is 26 cm per 360 at 1600 DPI and 52 cm at 800; show cm per 360 by the slider  | LAT    |
| Mouse to angles | `yaw -= dx * k`, `pitch -= dy * k` (`invertY` flips); no dt, no pixel ratio, no smoothing | Q3     |
| Pitch clamp     | +/-89 degrees; yaw wrapped to (-180, 180]; both through `Math.fround` into the command    | LAT    |
| Pointer lock    | `requestPointerLock({ unadjustedMovement: true })`; plain call on rejection or no promise | LAT    |
| Spike guard     | with raw input off, drop a single mouse event above 500 counts                            | LAT    |
| Button edges    | press and release latched per tick, so a tap shorter than a tick counts; cleared on blur  | LAT    |
| Field of view   | `fovDeg` is horizontal at 16:9; default 105, range 80 to 130                              | API    |
| FOV conversion  | `camera.fov = 2 * atan(tan(fovDeg / 2) * 9 / 16)` in degrees; the same at any aspect      | OURS   |
| Viewmodel       | its camera stays at 58 degrees vertical, whatever the setting or the speed kick           | OURS   |
| Pad deadzone    | scaled radial: look inner `padDeadzone` 0.12, move inner +0.03, outer 0.95                | LAT    |
| Pad curve       | look `magnitude^1.8`; move linear, full from 0.85; triggers press 0.12, release 0.08      | LAT    |
| Pad turn rate   | yaw `padSensitivity` 240 deg/s, pitch 0.625 of it, integrated with frame dt               | LAT    |
| Pad turn boost  | past 0.92 for 0.15 s: +75% yaw over 0.33 s, gone on release; no aim assist for now        | LAT    |
| Keys            | WASD, Space jump, Shift or C slide, mouse 1 fire, mouse 2 or E grapple, 1 to 4, wheel     | LAT    |
| Keys, system    | R restart, Esc pause; use `event.code`, ignore repeats; never Ctrl (Ctrl+W closes a tab)  | LAT    |
| Pad buttons     | A jump, B or right stick slide, RT fire, LT grapple, LB and RB weapon, Start, Back        | OURS   |

FOV conversion, 16:9 horizontal to three's vertical: 80 is 50.5, 90 is 58.7, 100 is 67.7, 105 is 72.5, 110 is 77.6, 120
is 88.5, 130 is 100.7. The default 105 equals Quake's classic 90 at 4:3 (88.7).

## 6. Where the briefs disagree, and what we picked

1. Gravity 20 (Quake), not 15.2 (Titanfall): level metrics assume the Quake arc; walls and the rope supply the float.
2. One Source-style capped air rule, not Quake III strafe-jumping or a CPM split: one rule, and forward gains nothing.
3. Air cap 1.0 m/s between Source 0.76 and Titanfall 1.52, plus the 4.5 m/s low-speed cap so standing jumps travel.
4. Coyote 150 ms between Celeste 100 and Titanfall 200: at 12 m/s, 200 ms is 2.4 m of visible air.
5. Jump buffer plus a lazy hop, not Source's frame-perfect jump or a free auto-hop: holding works, timing pays 10%.
6. Slide boost +3.0 capped at 12.5, not Titanfall's +3.8 capped at 10.2: our run is already Quake fast.
7. Wall attach lift +2.0, not Titanfall's 6.35: our panels are 3.5 to 4 m tall and our gravity is higher.
8. Mantle reach 1.3 m, not Titanfall's 2.03: it keeps the level brief's 2.4 m single-jump band true.
9. Grapple: 0.6 s ramp, passed-anchor release and a 21 m/s ceiling, not 1.5 s and bleed: uncapped, it slung to 28.
10. Hit stop split by weapon (GUN: every kill; the enemy brief: heavy kills only): the automatic must not stutter.
11. View recoil is cosmetic (D6), though the gun brief lets it move aim: the player never fights the camera.
12. Field of view at 16:9 and sensitivity 2.2 as `api.ts` states, not the latency brief's 4:3 and 0.044: one contract.
13. No sub-tick fire angles: the command carries one yaw and pitch, and at 120 Hz the error is under 8.4 ms.
14. Thumper shell 30 m/s, not Quake's 22.9: at 22.9 a Runner at slide speed nearly outruns it.

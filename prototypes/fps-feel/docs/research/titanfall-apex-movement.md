# Research: Titanfall 2 / Apex Legends pilot movement (wall-run, slide, double jump, mantle, grapple, air control, kindness windows, speed tiers), with Quake/Source baselines and notes from Neon White, Ultrakill, Ghostrunner, Celeste. Most numbers below were read tonight from Titanfall 2 player-setting files and an Apex convar dump (with help strings), not recalled. Conversion used everywhere: 1 unit = 1 inch = 0.0254 m.

## Principles

- Titanfall 2 (pilot_mp.set, read): the wall is the fastest surface in the game - wallrun top speed is 420 u/s against a
  260 u/s sprint and is reached in about 0.1 s - so the most acrobatic line is always the fastest line.
- Titanfall 2 / Apex convars (read): a wallrun is a short timed resource (1.75 s limit, gravity ramps from 0 to full
  over 1.0 s, slip starts at 1.5 s) that is meant to be left by jumping, not ridden to the end.
- Titanfall 2 / Apex convars (read): the wall-jump is a fixed outward + upward + input-direction impulse followed by a
  0.2-0.4 s repel and a same-wall lockout, so chains must alternate walls and levels are built from facing wall pairs.
- Titanfall 2 / Apex (read): the slide gives a one-shot speed boost that is capped and gated by a 2 s cooldown, then
  decays slowly, so slide-then-jump keeps ground speed while crouch-spam cannot manufacture it.
- Titanfall 2 / Apex convars (read): kindness is everywhere and invisible - 0.2 s coyote jump, 0.2-0.5 s post-jump
  keyboard redirect, camera roll that starts 0.25 s before attach, automatic up-the-wall push, attach from any approach
  angle, automantle, and a 0.25 s free grapple cancel.
- Quake III / Source lineage (bg_pmove.c, gamemovement.cpp, read): momentum is never taxed in the air - no air friction,
  and steering comes from accelerating toward a small wish-speed cap, which rewards strafing skill without handing out
  free speed.
- Titanfall 2 grapple (pilot_base.set + convars, read): the grapple is a sling, not a winch - it keeps 100% of
  horizontal speed on connect, ramps pull speed over 1.5 s, lowers gravity, bleeds only off-axis velocity, and rewards
  the timing of release.
- Titanfall 2 (read): the camera sells the state but never takes aim away - 15 degree roll on walls, FOV x1.1 on slide
  over 0.25 s, 2 degree sprint tilt - and nothing ever yaws the view for you.
- Titanfall 2 automantle convars (read): a mantle must be cheaper than failing - automatic, as short as 0.35 s for a
  high ledge, cancellable by jump in 0.1 s, and only triggered when you push toward the ledge within 50 degrees.
- Titanfall 2 Gauntlet (recalled): a 30-60 s course with a ghost demonstration, a visible leaderboard and near-zero
  restart cost teaches movement by showing the gap between your time and a possible time, and uses that time to
  recommend difficulty.
- Neon White (recalled, Ben Esposito talks/interviews): short levels, instant restart, medals plus ghost plus a shortcut
  hint after the first clear, and weapons that double as movement verbs when discarded - a direct model for 'weapons
  change how you move'.
- Ultrakill / Ghostrunner / Celeste (recalled): punish standing still rather than risk-taking (heal by close aggression,
  dash with brief invulnerability, slam), and pad every precise input with coyote time, jump buffering and corner
  correction.

## Numbers

- **Walk / sprint / crouch speed (Titanfall 2 MP pilot)**: 173.5 / 260 / 80 u/s = 4.41 / 6.60 / 2.03 m/s (campaign
  pilot: 162.5 / 243 = 4.13 / 6.17 m/s) (Syampuuh/Titanfall2 scripts/players/mp/pilot_mp.set, pilot_solo.set [read])
- **Gravity (Titanfall 2 pilot)**: sv_gravity 750 x gravityscale 0.80 (MP) = 600 u/s^2 = 15.24 m/s^2; campaign 0.75 =
  562.5 u/s^2 = 14.29 m/s^2 (pilot_mp.set / pilot_solo.set [read]; sv_gravity 750 from Apex convar dump [read], assumed
  same in Titanfall 2)
- **Jump height and derived jump velocity**: jumpheight 60 u = 1.52 m; v = sqrt(2*600*60) = 268.3 u/s = 6.82 m/s;
  airtime 0.89 s; double jump uses the same 60 u height with superjumpHorzSpeed 180 u/s = 4.57 m/s of redirect
  (pilot_mp.set [read]; velocity derived by me)
- **Wallrun time limit**: 1.75 s (MP and campaign pilot; base file default 4.0 s; wall-hang limit 4 s) (pilot_mp.set,
  pilot_solo.set, pilot_base.set [read])
- **Wallrun speed gain**: max horizontal 420 u/s = 10.67 m/s (campaign 340 = 8.64 m/s), horizontal accel 1500 u/s^2 =
  38.1 m/s^2 (sprint to cap in ~0.11 s); max vertical 225 u/s = 5.72 m/s, vertical accel 360 u/s^2 = 9.14 m/s^2
  (pilot_mp.set [read])
- **Wallrun attach boost and gravity ramp**: upWallBoost 250 u/s = 6.35 m/s upward at attach; gravity 0 ramping to full
  over 1.0 s; slip starts at 1.5 s, becomes pure gravity over 1.0 s, slip impulse 70 u/s = 1.78 m/s down, 50% velocity
  lost when slipping starts (Apex convar dump (wallrun_upWallBoost, wallrun_gravityRampUpTime, wallrun_slip*) [read])
- **Wall-jump impulse**: outward 205 u/s = 5.21 m/s, up 230 u/s = 5.84 m/s, plus 80 u/s = 2.03 m/s in the input
  direction; leaving a 420 u/s wallrun gives about 467 u/s = 11.9 m/s horizontal (pilot_mp.set [read]; combined speed
  derived by me)
- **Wallrun attach conditions**: feet within 13 u = 0.33 m of wall; attach allowed at any approach angle from a jump
  (minAngle_air 180); retry every 0.07 s while touching a wall in air; falls off if wall normal changes by more than
  acos(0.8) = 37 deg or if you push away for 0.05 s; fall-away speed 70 u/s = 1.78 m/s; forward input auto-adds 0.65
  up-the-wall input; no input = 0.7 slip fraction (Apex convar dump (wallrun_allowed_wall_dist, wallrun_minAngle_air,
  wallrun_retry_interval, wallrun_angleChangeMinCos, wallrun_pushAwayFallOffTime, wallrun_upwardAutoPush,
  wallrun_noInputSlipFrac) [read])
- **Same-wall lockout and repel**: no reattach to a wall with normal dot > 0.9 of the previous one within 100 u = 2.54 m
  at a higher point than you last touched (sameWallHeight 0); after a wall-jump you are repelled from that wall for
  0.2-0.4 s (Apex convar dump (wallrun_sameWallDist/Dot/Height, wallrun_repelTimeMin/Max) [read])
- **Wallrun camera roll**: 15 deg max roll, tilt speed 6.0, tilt begins 0.25 s before the predicted attach; max rotation
  following curved walls 3 rad/s (Apex convar dump (wallrun_maxViewTilt, wallrun_viewTiltSpeed,
  wallrun_viewTiltPredictTime, wallrun_rotateMaxRate) [read])
- **Slide boost**: about +150 u/s = +3.81 m/s, not boosting past about 400 u/s = 10.16 m/s; cooldown 2.0 s between
  boosted slides; cannot start in air (Inferred: pilot_coliseum_male.set has slideSpeedBoost 215 / cap 575 with all
  speeds scaled x1.44 [read]; slide_boost_cooldown 2 and slide_whileInAir 0 from Apex convar dump [read])
- **Slide friction and entry**: slidedecel 50 u/s^2 = 1.27 m/s^2, slidevelocitydecay 0.7 (exact meaning not verified);
  entry only when moving within acos(0.6) = 53 deg of forward while sprinting; each step up costs 10 x step height in
  speed (pilot_base.set; Apex convar dump (slide_max_angle_dot, slide_step_velocity_reduction) [read])
- **Slide camera**: FOV x1.1, lerp in 0.25 s, lerp out 0.25 s; side view tilt up to 15 deg at 400 u/s (10.16 m/s),
  tilting in at 5 deg/s and out at 2.5 deg/s (pilot_mp.set; Apex convar dump (slide_viewTilt*) [read])
- **Coyote time and post-jump keyboard grace**: jump_graceperiod 0.2 s after leaving a ledge; for 0.2-0.5 s after a jump
  a new key direction redirects up to 70% of sprint speed at 0.7 strength (Apex convar dump (jump_graceperiod,
  jump_keyboardgrace*) [read])
- **Jump buffer**: not found in the files read; Celeste uses about 0.1 s coyote and about 0.08-0.1 s buffer - start at
  0.10 s (Celeste (Maddy Thorson forgiveness thread / Player.cs) [recalled])
- **Automantle**: max ledge height 80 u = 2.03 m; ledge search 5 u = 0.13 m ahead; push and view each within 50 deg of
  the wall (45 deg while wallrunning); durations 0.35 s (high), 0.5 s (above), 1.0 s (level), 1.11 s (below); jump-off
  0.1 s; cooldown 0.25 s; gun re-enabled when eye is 33 u = 0.84 m above ledge (Apex convar dump (automantle_*) [read])
- **Air control**: airSpeed about 60 u/s = 1.52 m/s wish-speed cap with airAcceleration about 500 u/s^2 = 12.7 m/s^2
  (campaign file has commented-out 70 / 540); player_extraairaccelleration 2.0; no air friction (Inferred from
  pilot_coliseum_male.set (85 / 720 at x1.44) and pilot_solo.set comments; Apex convar dump [read])
- **Grapple range and hook speed**: Titanfall 2 max length 1100 u = 27.9 m, hook travels 3000 u/s = 76.2 m/s, retracts
  at 6000 u/s on a miss; Apex Pathfinder max 21 m (mp_ability_grapple.txt, Apex convar dump (grapple_shootVel,
  grapple_retractVel) [read]; Apex wiki via web search snippet)
- **Grapple pull**: 0.2 s delay after attach; accel 1000 u/s^2 = 25.4 m/s^2 toward a target speed that ramps 50 -> 800
  u/s (1.27 -> 20.3 m/s) over 1.5 s; off-axis speed bled at 425 u/s^2 = 10.8 m/s^2; connect impulse 350 u/s = 8.89 m/s
  (plus 50 u/s = 1.27 m/s up if grounded); keeps 100% XY and 40% vertical speed on connect; pulled to 25 u = 0.64 m
  above the hook (Apex convar dump (grapple_pullDelay_human, grapple_accel_human, grapple_speedRamp*,
  grapple_decel_human, grapple_initial*, grapple_lift) [read])
- **Grapple gravity and steering while attached**: gravity fraction 0.25-0.7; air accel 650 u/s^2 = 16.5 m/s^2 up to 420
  u/s = 10.67 m/s; looking under the hook while pushing forward doubles gravity contribution (swing) (pilot_base.set
  (grapple_gravityFrac*, grapple_airAccel, grapple_airSpeedMax); Apex convar dump [read])
- **Grapple auto-detach (distance and speed rules, not an angle)**: detach within 33-50 u = 0.84-1.27 m of the hook, or
  when moving away faster than 500 u/s = 12.7 m/s, or when below 250 u/s = 6.35 m/s for 1.5 s (1.2 s on a wall, 0.7 s on
  ground) (pilot_base.set (grapple_detach*) [read])
- **Grapple release momentum**: on detach lose up to 300 u/s = 7.62 m/s but never drop below 430 u/s = 10.9 m/s (460 =
  11.7 m/s in MP); up to +200 u/s = 5.08 m/s vertical boost; on impact up to +300 u/s = 7.62 m/s vertical
  (pilot_base.set, pilot_mp.set [read])
- **Grapple charges and grace**: 2 charges (50 of 100 power each), regen starts after 3 s; cancel within 0.25 s costs no
  charge (mp_ability_grapple.txt, pilot_base.set, Apex convar dump (grapple_gracePeriod) [read])
- **Body dimensions**: hull 32 x 32 x 72 u = 0.81 x 0.81 x 1.83 m, eye 60 u = 1.52 m; crouch 47 u = 1.19 m, eye 38 u =
  0.97 m; step height 18 u = 0.46 m; base FOV 70 (pilot_base.set, pilot_mp.set [read])
- **Landing and sprint camera**: fall view kick scales from 10 u to 70 u of fall (0.25-1.78 m), max scale 12; sprint max
  roll 2 deg; sprint view offset -6 (pilot_base.set (viewkickFallDist*, sprinttiltMaxRoll) [read])
- **Speed tiers to design around (Titanfall 2 MP)**: crouch 2.0 / walk 4.4 / sprint 6.6 / boosted slide 10.2 / wallrun
  10.7 / wall-kick exit about 11.9 / grapple sling up to 20.3 m/s (Derived from the files above)
- **Apex Legends reference speeds**: base walk 3.8 m/s (wiki); holstered sprint about 7.4 m/s (about 299 u/s) is
  recalled, not confirmed tonight (Apex wiki via web search snippet; sprint figure [recalled])
- **Quake III baseline**: g_speed 320 u/s = 8.13 m/s; jump 270 u/s = 6.86 m/s; gravity 800 u/s^2 = 20.3 m/s^2; ground
  accel 10, air accel 1, friction 6, stopspeed 100 u/s = 2.54 m/s; step 18 u = 0.46 m; walkable normal z >= 0.7
  (id-Software/Quake-III-Arena code/game/bg_pmove.c, bg_local.h, bg_public.h [read])
- **Source SDK 2013 baseline**: sv_accelerate 10, sv_airaccelerate 10, sv_friction 4, sv_stopspeed 100, sv_maxspeed 320
  u/s = 8.13 m/s, sv_stepsize 18, jump 268.33 u/s = 6.82 m/s, gravity 800 (600 in one build branch); air wish-speed cap
  30 u/s = 0.76 m/s (ValveSoftware/source-sdk-2013 movevars_shared.cpp, gamemovement.cpp [read]; the 30 u/s cap value is
  recalled (code calls GetAirSpeedCap))
- **Suggested starting set for our build**: gravity 15.2 m/s^2; jump 6.8 m/s; sprint 6.6 m/s; slide +3.8 m/s capped at
  10.2, 2.0 s boost cooldown, 1.3 m/s^2 decel; wallrun 1.75 s, 10.7 m/s cap, 38 m/s^2 accel, 6.35 m/s up-boost, gravity
  ramp 1.0 s; wall-jump 5.2 out + 5.8 up + 2.0 input; coyote 0.2 s; jump buffer 0.1 s; mantle up to 2.0 m in 0.35 s;
  grapple 28 m range, 25 m/s^2 pull ramping to 20 m/s over 1.5 s (My recommendation, copied from the Titanfall 2 MP
  values above)

## Must-haves

- Wallrun as the speed engine: attach from any air approach angle within 0.33 m, instant upward boost (6.35 m/s),
  accelerate along the wall to about 1.6x sprint in about 0.1 s, gravity ramping from zero over 1.0 s, 1.75 s limit with
  slip from 1.5 s.
- Wall-jump with fixed outward (5.2 m/s) + up (5.8 m/s) + input-direction (2.0 m/s) impulse, a 0.2-0.4 s repel from the
  wall just left, and a same-wall lockout (normal dot > 0.9, within 2.5 m, no reattach higher).
- Slide with a one-shot boost (+3.8 m/s, capped near 10.2 m/s) on a 2 s cooldown, very low decel (about 1.3 m/s^2), and
  jump-out that preserves speed (slide-hop); slide must not start in the air.
- Zero air friction plus Quake-style air acceleration toward a small wish-speed cap (about 1.5 m/s cap, about 12.7
  m/s^2), so strafing steers and skilled input holds speed.
- Kindness windows in the fixed-step sim: 0.2 s coyote jump, about 0.1 s jump buffer, 0.2-0.5 s post-jump keyboard
  redirect, wall attach retry every 0.07 s, automatic up-the-wall push when holding forward.
- Automantle up to 2.0 m ledges that triggers only when pushing and looking within 50 degrees of the wall, takes
  0.35-0.5 s, can be jump-cancelled in 0.1 s, and has a 0.25 s cooldown.
- Double jump that resets vertical velocity to full jump speed and allows a horizontal redirect of about 4.6 m/s; reset
  on ground and on wall attach.
- Grapple as a sling: 0.2 s pull delay, keep all horizontal speed on connect, pull speed ramping to about 20 m/s over
  1.5 s, gravity 0.25-0.7 while attached, off-axis bleed about 10.8 m/s^2, auto-detach near the hook or when moving away
  fast, speed floor of about 11 m/s and up to +5 m/s vertical on release, 2 charges, free cancel within 0.25 s.
- Camera language: 15 degree roll on walls starting 0.25 s before attach, FOV x1.1 over 0.25 s in a slide, 2 degree
  sprint tilt, fall-scaled landing kick; never auto-yaw the view.
- A Gauntlet-style time trial: 30-60 s course, instant restart, ghost of your best and of a dev/bot run, visible target
  times, with the fast line running through wall pairs and slide-hops.
- A speed readout in m/s for bots and players, with the tiers 6.6 / 10.2 / 10.7 / 11.9 / 20 as tuning targets for 'speed
  kept through a route'.

## Pitfalls

- Slide boost without a cooldown or cap lets crouch-spam manufacture speed; Apex gates it at 2 s and Titanfall caps it
  near 400 u/s.
- Without the same-wall lockout and post-jump repel, players climb one wall forever or instantly re-stick to the wall
  they just left.
- A wallrun that ends by timeout feels like failure; tune so the natural exit is a jump before slip at 1.5 s, and make
  slip gradual (1.0 s) rather than a drop.
- A grapple that zeroes or replaces velocity feels like a winch; Titanfall keeps 100% horizontal speed on connect and
  only bleeds off-axis speed.
- A mantle that locks control for a second kills flow; the 1.0-1.11 s Titanfall durations are for low/level ledges with
  animation, so use the 0.35-0.5 s end and allow jump-off.
- Ground friction on the landing tick eats slide-hop speed; process a buffered jump before friction on that tick, as
  Quake does.
- Quake-style acceleration is frame-rate dependent if run on a variable step; keep all of it in the fixed-step
  simulation and only interpolate the camera.
- Do not copy slidevelocitydecay 0.7 blindly: its exact meaning was not verified; tune slide decay with bots against a
  target distance instead.
- Slide boost (150 / cap 400) and air values (60 / 500) are inferred from the x1.44-scaled coliseum file, not read
  directly from the standard pilot; treat them as starting values.
- sv_gravity 750 and all wallrun_/grapple_/automantle_/jump_ convars come from an Apex Legends dump; the engine is
  shared but individual Titanfall 2 values may differ.
- Camera roll or FOV changes that are too fast or too large cause sickness; Titanfall stays at 15 degrees and 10% FOV,
  and these should be scalable in options.
- The Gauntlet, Neon White, Ultrakill, Ghostrunner and Celeste points are recalled, not re-read tonight; no designer
  quotes were verified, so none are given.

## Sources

- [read] Titanfall 2 pilot settings:
  https://raw.githubusercontent.com/Syampuuh/Titanfall2/master/scripts/players/mp/pilot_base.set, pilot_mp.set,
  pilot_solo.set, pilot_coliseum_male.set (local copies in /tmp/claude-0/s/341428480023/scratchpad/tf2/)
- [read] Titanfall 2 grapple ability:
  https://raw.githubusercontent.com/Syampuuh/Titanfall2/master/scripts/weapons/mp_ability_grapple.txt
- [read] Apex Legends convar dump with defaults and help strings (wallrun_*, slide_*, grapple_*, automantle_*, jump_*):
  https://raw.githubusercontent.com/240hz/ApexConfigs/master/cvar.txt (local copy
  /tmp/claude-0/s/341428480023/scratchpad/tf2/cvar_master.txt)
- [read] Quake III Arena movement:
  https://raw.githubusercontent.com/id-Software/Quake-III-Arena/master/code/game/bg_pmove.c plus bg_local.h and
  bg_public.h
- [read] Source SDK 2013 movement:
  https://raw.githubusercontent.com/ValveSoftware/source-sdk-2013/master/src/game/shared/gamemovement.cpp and
  movevars_shared.cpp
- [search snippet only] Apex Legends wiki, Pathfinder (21 m grapple, cooldown scaling) and movement (3.8 m/s walk):
  https://apexlegends.wiki.gg/wiki/Pathfinder
- [search snippet only] Titanfall 2 Speedrun Glossary (slide boost needs a minimum speed; wall cling has a set time):
  https://tf2sr.github.io/TF2SR-Wiki/docs/knowledge-base/glossary/
- [search result, not read] Game Developer, 'Designer interview: Getting Titanfall's controls just right':
  https://www.gamedeveloper.com/design/designer-interview-getting-i-titanfall-i-s-controls-just-right
- [recalled] Titanfall 2 campaign Gauntlet (ghost demo, leaderboard, difficulty recommendation)
- [recalled] Maddy Thorson, Celeste forgiveness thread and Celeste Player.cs (coyote time, jump buffer, corner
  correction)
- [recalled] Neon White (Ben Esposito / Angel Matrix) design talks and interviews: short levels, medals, ghosts,
  discard-to-move cards
- [recalled] Ultrakill (dash, slide, slam, heal by aggression) and Ghostrunner (dash, wallrun, fixed grapple points,
  instant restart); Mirror's Edge momentum - no numbers verified

# Research: Quake / Quake III / Source ground and air movement math (accelerate, friction, air strafe, bunny hop, slide/step move, hull sizes), read from the released source code

## Principles

- Quake III PM_Accelerate (bg_pmove.c): the speed limit is applied to the projection of velocity onto the wish direction
  (addspeed = wishspeed - dot(vel, wishdir)), never to speed itself, so steering the wish direction off the velocity
  vector keeps adding speed; id kept this on purpose, the alternative branch is compiled out with the comment "proper
  way (avoids strafe jump maxspeed bug), but feels bad".
- Quake 1 / QuakeWorld / Source AirAccelerate (sv_user.c, pmove.c, gamemovement.cpp): the air wish speed is capped to 30
  u/s but the acceleration amount is still computed from the uncapped wish speed, which gives almost no forward
  authority in the air but very strong turning authority, and that asymmetry is what makes air strafing and surfing
  work.
- Bunny hopping (all three engines): friction is only applied on ticks where you are walking, and the jump check runs
  before friction (Q3 PM_WalkMove calls PM_CheckJump first and falls into PM_AirMove), so a jump on the landing tick
  keeps 100 percent of air-gained speed.
- Quake friction (PM_Friction / SV_UserFriction / CGameMovement::Friction): drop = max(speed, stopspeed) * friction *
  dt, which is exponential decay at speed and constant deceleration below stopspeed, so you glide at speed but stop
  crisply instead of creeping.
- Quake III PM_WalkMove: after clipping velocity to the ground plane it re-normalizes to the pre-clip speed (comment:
  "don't decrease velocity when going up or down a slope"), so slopes redirect momentum instead of eating it.
- Quake III PM_GroundTrace and Source: a surface with normal.z below 0.7 is not ground, so you are airborne on it with
  no friction, and air-accelerating into it while ClipVelocity removes the into-plane component turns gravity into speed
  (surfing).
- Quake III PM_ClipVelocity: collisions remove only the into-plane velocity component, scaled by OVERCLIP 1.001 so the
  result points very slightly away from the surface, and PM_SlideMove repeats this up to 4 times per tick, which is why
  walls deflect you rather than stop you.
- Quake III PM_StepSlideMove: if the plain slide was blocked, retry from STEPSIZE higher then push back down, so 18-unit
  ledges never cost speed, but never step up while still moving upward unless walkable ground is right below.
- Quake III Pmove: the simulation is chopped into bounded sub-steps (max 66 ms, or fixed pmove_msec 8 ms = 125 Hz)
  because per-tick caps in accelerate make gains tick-rate dependent; a fixed step is part of the feel, not just
  netcode.
- Quake III PM_Friction / PM_WalkMove: while PMF_TIME_KNOCKBACK is set, ground friction is skipped and ground accel
  drops to the air value, so weapon knockback (rocket jumps) actually moves you instead of being cancelled by your own
  feet.
- Source CheckJumpButton: 'don't pogo stick' (holding jump does not re-jump) makes bhop a frame-perfect input, whereas
  Quake III lets a jump pressed mid-air fire on the first ground tick; how forgiving the jump buffer is decides whether
  momentum is an expert-only trick or the core verb.
- CPMA air control [recalled, not read tonight]: split air behavior by input so forward-only steers velocity toward the
  view without speed loss, strafe-only uses the Quake 1 style 30-cap with high accel, and forward+strafe keeps Quake III
  strafe-jumping, giving three distinct skills on the same keys.

## Numbers

- **Unit conversion used**: 1 unit = 0.0254 m (1 inch) for every figure below, Quake and Source alike. Caveat
  [recalled]: Valve's map-scale convention is 1 unit = 0.75 in = 0.01905 m, so these player speeds read as fast; keep
  them fast. (Task instruction; Valve Developer Wiki convention recalled)
- **Run speed (g_speed / sv_maxspeed)**: 320 u/s = 8.128 m/s (Q3, Q1, QW and Source SDK default all 320) (Q3 g_main.c
  g_speed "320"; WinQuake sv_user.c sv_maxspeed "320"; Source movevars_shared.cpp sv_maxspeed "320")
- **Gravity**: 800 u/s^2 = 20.32 m/s^2 (Q1, QW, Q3, Source default); HL2 build uses 600 u/s^2 = 15.24 m/s^2 (Q3
  bg_public.h DEFAULT_GRAVITY 800; movevars_shared.cpp DEFAULT_GRAVITY_STRING "800" / "600")
- **Jump velocity**: Q3: sets vz = 270 u/s = 6.858 m/s (apex 45.6 u = 1.157 m, airtime 0.675 s). QW: adds 270 to vz.
  Source: sqrt(2*800*45) = 268.33 u/s = 6.816 m/s (apex 45 u = 1.143 m); HL2: 160 u/s = 4.064 m/s with g 600 (apex about
  21 u = 0.53 m, GAMEMOVEMENT_JUMP_TIME 510 ms). Source adds to vz when standing, sets it when ducking. (Q3 bg_local.h
  JUMP_VELOCITY 270, bg_pmove.c PM_CheckJump; QW pmove.c line 681; gamemovement.cpp CheckJumpButton, gamemovement.h)
- **Ground friction and stopspeed**: Q3 pm_friction 6 /s, pm_stopspeed 100 u/s = 2.54 m/s. Q1/QW/Source sv_friction 4,
  sv_stopspeed 100. drop = max(speed, stopspeed) * friction * dt. Below 1 u/s Q3 zeroes horizontal velocity. Derived: Q3
  stop from 320 u/s takes about 0.36 s (0.19 s exponential + 0.17 s linear at 600 u/s^2 = 15.24 m/s^2); friction 4 takes
  about 0.54 s. (Q3 bg_pmove.c PM_Friction and constants; WinQuake sv_phys.c; Source movevars_shared.cpp; derivation
  mine)
- **Ground acceleration**: pm_accelerate 10 (Q3), sv_accelerate 10 (Q1, QW, Source; 7 under one Source ifdef).
  accelspeed per tick = accel * dt * wishspeed, i.e. 3200 u/s^2 = 81.28 m/s^2 at wishspeed 320, clamped to (wishspeed -
  dot(vel, wishdir)). Derived: rest to 320 u/s in about 0.16 s against friction 6. (Q3 bg_pmove.c PM_Accelerate;
  sv_user.c SV_Accelerate; movevars_shared.cpp; derivation mine)
- **Q3 air acceleration**: pm_airaccelerate 1 with the FULL wishspeed 320 (no 30 cap): 320 u/s^2 = 8.128 m/s^2, which is
  2.56 u/s (0.065 m/s) per 8 ms tick. Same function as ground, only the accel constant differs. (Q3 bg_pmove.c
  pm_airaccelerate = 1.0f, PM_AirMove)
- **Q1 / QW / Source air wishspeed cap**: wishspd clamped to 30 u/s = 0.762 m/s for the addspeed test; accelspeed =
  accel * UNCAPPED wishspeed * dt. Q1 and QW pass sv_accelerate (10) as accel; Source passes sv_airaccelerate (default
  10). Source exposes the cap as virtual GetAirSpeedCap() returning 30.f. (WinQuake sv_user.c SV_AirAccelerate; QW
  pmove.c PM_AirAccelerate (called with movevars.accelerate); gamemovement.cpp AirAccelerate; gamemovement.h line 104)
- **sv_airaccelerate**: Source SDK 2013 default 10; QW cvar default 0.7 exists but PM_AirMove passes movevars.accelerate
  instead. Community surf/bhop servers raise it to roughly 100-1000 and CS:GO default is 12 [both recalled, unverified
  tonight]. (movevars_shared.cpp; QW server sv_phys.c and client pmove.c line 548; recalled for community values)
- **Perfect strafe gain, Q3 style**: Optimal wishdir angle from velocity: theta = acos((w - a*w*dt) / v) with w=320,
  a=1, dt=0.008: 7 deg at 320 u/s, 37.5 deg at 400, 50.6 deg at 500, 58 deg at 600. Speed follows v(t) = sqrt(v0^2 +
  2*a*w^2*t): 2*a*w^2 = 204,800 u^2/s^2 = 132 m^2/s^2 per second of perfect airtime (320 to about 553 u/s = 14.0 m/s in
  1 s; real players get far less). (Derived by me from PM_Accelerate as read)
- **Perfect air-strafe gain, Q1/Source style**: When accel*wishspeed*dt >= 30 (true at defaults), best wishdir is
  exactly perpendicular to velocity and v^2 grows by 30^2 = 900 u^2 (0.58 m^2/s^2) per TICK, so gain scales with tick
  rate: 60,000 u^2/s^2 (38.7 m^2/s^2) per second at 66.7 Hz, 90,000 (58.1) at 100 Hz. Any wishdir with dot(vel,
  wishdir) >= 30 u/s adds nothing, which is why holding forward in the air kills strafing. (Derived by me from
  AirAccelerate as read)
- **Friction cost of one missed hop**: One grounded tick loses friction*dt of speed: 4.8 percent per 8 ms tick in Q3
  (friction 6), 6.1 percent per 15 ms tick in Source (friction 4). (Derived from PM_Friction / Friction as read)
- **Step height**: 18 u = 0.457 m (Q1/QW STEPSIZE 18, Q3 STEPSIZE 18, Source sv_stepsize 18). Q3 fires step events at
  height bands 2-7, 7-11, 11-15, 15+ units for view smoothing. (Q3 bg_local.h, bg_slidemove.c PM_StepSlideMove; QW
  pmove.c; movevars_shared.cpp)
- **Walkable slope limit**: ground normal.z >= 0.7 (about 45.6 degrees max slope); steeper is treated as air (surfable).
  (Q3 bg_local.h MIN_WALK_NORMAL 0.7f; gamemovement.cpp plane.normal[2] >= 0.7 checks)
- **Ground probe and kick-off rule**: Ground trace reaches 0.25 u (6.35 mm) below the hull. Q3 refuses to ground you if
  vz > 0 and dot(velocity, groundNormal) > 10 u/s (0.254 m/s), so ramps launch you. (Q3 bg_pmove.c PM_GroundTrace lines
  1113 and 1133)
- **Clip / slide move**: OVERCLIP 1.001 (into-plane component multiplied when negative, divided when positive); up to 4
  bumps per tick, MAX_CLIP_PLANES 5 (same in Source); near-duplicate plane test dot > 0.99; 'into plane' threshold 0.1;
  gravity integrated trapezoidally: move with (vz_start + vz_end)/2, keep vz_end. (Q3 bg_local.h, bg_pmove.c
  PM_ClipVelocity, bg_slidemove.c PM_SlideMove; gamemovement.cpp TryPlayerMove)
- **Simulation tick**: Q3 sub-steps capped at 66 ms; pmove_fixed uses pmove_msec 8 ms (125 Hz); a single command longer
  than 200 ms is clamped. (Q3 bg_pmove.c Pmove lines 1898, 2049-2055; g_main.c pmove_msec "8")
- **Q3 player hull and eye**: mins (-15,-15,-24) maxs (15,15,32): 30 x 30 x 56 u = 0.762 x 0.762 x 1.422 m box. Eye 26 u
  above origin = 50 u (1.27 m) above feet. Crouch: maxs.z 16, so 40 u (1.016 m) tall, eye 12 above origin = 36 u (0.914
  m) above feet. Crouch speed scale pm_duckScale 0.25 (80 u/s = 2.03 m/s). (Q3 g_client.c playerMins/playerMaxs;
  bg_public.h MINS_Z, DEFAULT_VIEWHEIGHT 26, CROUCH_VIEWHEIGHT 12; bg_pmove.c PM_CheckDuck)
- **QW player hull**: mins (-16,-16,-24) maxs (16,16,32): 32 x 32 x 56 u = 0.813 x 0.813 x 1.422 m; eye at origin + 22
  u, i.e. 46 u (1.168 m) above feet [eye offset recalled from QuakeC; the +22 appears in pmove.c as the head water-check
  height]. (QW client pmove.c player_mins/player_maxs, line 631)
- **Source player hull and eye**: Standing hull 32 x 32 x 72 u = 0.813 x 0.813 x 1.829 m, eye 64 u = 1.626 m. Duck hull
  32 x 32 x 36 u = 0.914 m tall, duck eye 28 u = 0.711 m. Duck and unduck time 0.2 s (0.4 s duck in one ifdef branch).
  (source-sdk-2013 gamerules.cpp view vectors; shareddefs.h TIME_TO_DUCK / TIME_TO_UNDUCK)
- **Other Source limits**: sv_maxvelocity 3500 u/s per axis = 88.9 m/s (Q1: 2000 = 50.8 m/s); sv_backspeed 0.6;
  sv_bounce 0; fall thresholds in two ifdef sets: screen punch at 350 or 303 u/s (8.9 / 7.7 m/s), max safe fall 580 or
  526.5 u/s (14.7 / 13.4 m/s), fatal 1024 or 922.5 u/s (26.0 / 23.4 m/s). (movevars_shared.cpp; shareddefs.h lines
  409-419)
- **Q1 edge friction**: Friction is doubled (edgefriction 2) when a trace 16 u ahead and 34 u down finds no floor, i.e.
  you get sticky near ledges. (WinQuake sv_user.c SV_UserFriction; QW pmove.c PM_Friction)
- **Q3 misc**: g_knockback 1000; swim scale 0.5, wade scale 0.7; jump registers at upmove >= 10; TIMER_LAND 130 ms
  landing animation timer. (Q3 g_main.c; bg_pmove.c; bg_local.h)
- **CPMA-style air control constants [recalled, NOT read tonight, treat as starting guesses]**: ground accel 15,
  friction 8, air accel 1, air-stop accel 2.5 (when wishdir opposes velocity), strafe-only accel 70 with wishspeed cap
  30 u/s (0.762 m/s), air control 150 applied as k = 32 * aircontrol * dot^2 * dt rotating velocity toward wishdir with
  speed preserved (forward/back input only, dot > 0), double-jump bonus +100 u/s (2.54 m/s) within 400 ms of the
  previous jump. (Recalled from CPM pmove code as circulated in open-source CPM-style ports; verify before relying on
  it)
- **Suggested starting set for our build in meters (Q3 base, 0.0254 conversion)**: runSpeed 8.13 m/s; gravity 20.3
  m/s^2; jumpSpeed 6.86 m/s; friction 6 /s; stopSpeed 2.54 m/s; groundAccel 10; airAccel 1; airStrafeAccel 70 with
  airStrafeWishSpeed 0.76 m/s; overclip 1.001; stepHeight 0.46 m; walkable normal.y >= 0.7; ground probe 0.006 m; hull
  half-width 0.38-0.41 m, height 1.42-1.83 m, eye 1.27-1.63 m; sim tick 8 ms (or 1/120 s, then re-derive per-tick
  gains). (Direct conversion of the constants above)

## Must-haves

- One Quake-style Accelerate(wishdir, wishspeed, accel): currentspeed = dot(vel, wishdir); addspeed = wishspeed -
  currentspeed; if addspeed <= 0 return; vel += wishdir * min(accel * dt * wishspeed, addspeed). Never clamp the
  magnitude of horizontal velocity anywhere in the player code.
- Order per tick as in Q3 PM_WalkMove: check jump first; if jumping this tick run the air move (no ground friction);
  otherwise friction, then ground accelerate. Add a jump buffer so a press made shortly before landing fires on the
  first grounded tick with zero friction ticks (Q3 behavior), not Source's frame-perfect no-pogo rule.
- Friction as drop = max(speed, stopSpeed) * friction * dt on horizontal speed only while walking, with a snap to zero
  below about 0.025 m/s.
- Separate air tuning: Q3 full-wishspeed accel 1 for forward+strafe strafe-jumping, plus a 30 u/s (0.76 m/s) wishspeed
  cap with high accel for strafe-only air turning; compute accel from the uncapped wishspeed. Add CPM-style forward-only
  air control on top if time allows.
- Skip friction and use air accel on the ground for a short window after any external impulse (weapon knockback, grapple
  release, explosion), mirroring PMF_TIME_KNOCKBACK, or our weapons will not move the player.
- Slide move: up to 4 bumps and 5 planes per tick, ClipVelocity with overclip 1.001, slide along the crease of two
  planes, stop on three; trapezoidal gravity (move with the average of start and end vertical velocity).
- Step-slide: if the plain slide was blocked, retry from 0.46 m higher and push back down; skip the step-up while
  vertical velocity is positive unless walkable ground is within step height below; smooth the camera over the step so
  the eye does not pop.
- Ground rule: only surfaces with normal.y >= 0.7 are ground; steeper ones leave you airborne and frictionless so ramps
  are surfable; do not ground the player when moving away from the plane faster than about 0.25 m/s (ramp launches).
- On walkable ground, clip velocity to the ground plane and then restore the pre-clip speed so slopes redirect rather
  than drain momentum.
- Normalize diagonal input the PM_CmdScale way so forward+strafe gives the same wishspeed as forward alone.
- Fixed simulation step (8 ms like pmove_fixed, or 1/120 s) with all per-tick gain numbers re-derived for the chosen
  rate, since both strafe gain formulas depend on dt.
- Bot-measurable tuning metrics straight from this math: d(v^2)/dt during air strafe versus the theoretical 2*a*w^2,
  percent speed kept per landing, time 0 to run speed (about 0.16 s), time to stop (about 0.36 s), and a live
  speedometer in the HUD.

## Pitfalls

- Clamping total speed to a max (or normalizing velocity to run speed) silently deletes bunny hopping, strafe-jumping
  and surfing; the cap must be on the projection only.
- Capping both the addspeed test AND the accel term to 30 u/s in the air gives almost no air authority; the engines cap
  only the test and use the uncapped wishspeed for the accel amount.
- Applying friction on the landing tick before the jump check costs 5-6 percent speed per hop and makes momentum feel
  like it leaks.
- Both strafe formulas are tick-rate dependent (Source style gains a fixed 900 u^2 per tick, so twice the tick rate
  doubles the gain); variable dt makes feel differ per machine, and changing the fixed step later retunes everything.
- Source's no-pogo jump needs a frame-perfect press (hence scroll-wheel jump binds); without a buffer most players never
  experience the momentum system.
- Setting versus adding jump velocity changes ramp behavior: Q3 sets vz to 270 (consistent height), QW and standing
  Source add (ramp jumps stack, but downward velocity shrinks the jump).
- HL2's single-player jump adds forward speed from the move input with a clamp that can go negative; that code path
  (seen in CheckJumpButton) is the origin of the accelerated-back-hop exploit, so any speed bonus on jump must be
  clamped along the actual velocity direction.
- Stepping up while still rising launches players off stair lips; Q3 explicitly returns early in that case.
- Without overclip greater than 1 the player sticks to walls through float error; with more planes than the solver
  handles, velocity is zeroed, so keep collision geometry simple at corners.
- Q1 edge friction (doubled friction near drop-offs) and Q3's 0.25 crouch speed scale both feel sticky in a movement
  game; leave edge friction out and replace crouch-walk with a slide.
- The unit conversion matters: at 0.0254 m per unit, base run speed is 8.1 m/s and jump apex 1.16 m; 'correcting' these
  to realistic human values destroys the arena feel.
- The CPMA and Warsow constants in this brief are recalled, not read tonight (I did not fetch their code); Warsow dash
  and wall-jump numbers were not checked at all, so treat that whole variant as a design direction to tune with bots,
  not as reference values.
- The search summary's claims about QuakeWorld physics and Momentum Mod came from search snippets only; the code-level
  statements above were checked against the actual source files instead.

## Sources

- [read] id-Software/Quake-III-Arena code/game/bg_pmove.c (PM_Friction, PM_Accelerate, PM_CmdScale, PM_CheckJump,
  PM_AirMove, PM_WalkMove, PM_GroundTrace, PM_CheckDuck, Pmove)
  https://raw.githubusercontent.com/id-Software/Quake-III-Arena/master/code/game/bg_pmove.c
- [read] id-Software/Quake-III-Arena code/game/bg_local.h (STEPSIZE, JUMP_VELOCITY, OVERCLIP, MIN_WALK_NORMAL)
  https://raw.githubusercontent.com/id-Software/Quake-III-Arena/master/code/game/bg_local.h
- [read] id-Software/Quake-III-Arena code/game/bg_slidemove.c (PM_SlideMove constants via grep, PM_StepSlideMove in
  full) https://raw.githubusercontent.com/id-Software/Quake-III-Arena/master/code/game/bg_slidemove.c
- [read] id-Software/Quake-III-Arena code/game/bg_public.h, g_main.c, g_client.c (gravity, view heights, g_speed,
  pmove_msec, player hull) https://github.com/id-Software/Quake-III-Arena/tree/master/code/game
- [read] id-Software/Quake WinQuake/sv_user.c (SV_UserFriction, SV_Accelerate, SV_AirAccelerate) and WinQuake/sv_phys.c
  cvars https://raw.githubusercontent.com/id-Software/Quake/master/WinQuake/sv_user.c
- [read] id-Software/Quake QW/client/pmove.c (PM_Friction, PM_Accelerate, PM_AirAccelerate, hull, jump) and
  QW/server/sv_phys.c cvars https://raw.githubusercontent.com/id-Software/Quake/master/QW/client/pmove.c
- [read] ValveSoftware/source-sdk-2013 src/game/shared/gamemovement.cpp (Friction, AirAccelerate, AirMove,
  CheckJumpButton; TryPlayerMove and StepMove via grep only)
  https://raw.githubusercontent.com/ValveSoftware/source-sdk-2013/master/src/game/shared/gamemovement.cpp
- [read] ValveSoftware/source-sdk-2013 src/game/shared/gamemovement.h, movevars_shared.cpp, shareddefs.h, gamerules.cpp
  (GetAirSpeedCap 30, sv_* defaults, duck times, fall speeds, hull and view vectors)
  https://github.com/ValveSoftware/source-sdk-2013/tree/master/src/game/shared
- [search snippet only, page not opened] QuakeWorld wiki 'QW physics air' https://quakeworld.nu/wiki/QW_physics_air
- [search snippet only, page not opened] Momentum Mod docs, bhop guide
  https://docs.momentum-mod.org/guide/gamemodes/bhop/
- [search snippet only, page not opened] SourceRuns wiki 'Bunnyhopping' https://wiki.sourceruns.org/Bunnyhopping.html
- [recalled] Adrian Biagioli, 'Bunnyhopping from the Programmer's Perspective' (2015)
  https://flafla2.github.io/2015/02/14/bunnyhop.html
- [recalled] CPMA (Challenge ProMode Arena) air-control pmove constants as circulated in open-source CPM-style ports;
  not fetched tonight
- [recalled] Valve Developer Wiki unit scale convention (1 unit = 0.75 inch for maps)

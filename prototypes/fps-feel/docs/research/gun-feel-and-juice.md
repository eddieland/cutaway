# Research: Gun feel, hit feedback and juice for a first-person movement shooter: a concrete recipe with timings and magnitudes. Values marked [read] were checked in source code this session; [recalled] are from memory of the named talks; [synthesis] are my own starting values, not taken from any source.

## Principles

- Nijman, The Art of Screenshake (Vlambeer) [recalled, list order confirmed via a fan recreation]: feel comes from
  stacking many cheap tweaks on one shot (bigger bullets, muzzle flash, faster bullets, spread, impact effect, hit
  flash, enemy knockback, permanence, camera kick, hit pause, weapon recoil, more bass), not from one big effect.
- Nijman [recalled]: screen shake and camera kick should have direction (kick the camera opposite the shot) and the
  world should keep the evidence (shells, corpses, scorch marks) so the player sees what they did.
- Eiserloh, Juicing Your Cameras With Math (GDC 2016) [secondary sources + recalled]: keep one trauma value in 0..1, add
  to it per event, decay it linearly, and drive shake by trauma squared (or cubed) times a max angle times smooth noise,
  so small hits barely register and big ones hit hard.
- Eiserloh [recalled]: in 3D use rotational shake rather than translational (translation clips into walls and vanishes
  at distance), and sample smooth noise over time rather than random numbers so shake is frame-rate independent and
  survives slow motion.
- Jonasson and Purho, Juice it or lose it [recalled]: juice is maximum output for minimum input (easing, squash and
  stretch, particles, pitch-varied sound, shake), and it amplifies a mechanic that already works rather than replacing
  one.
- Swink, Game Feel [recalled]: feel is real-time control plus simulated space plus polish, and response must start
  inside roughly 100 ms (under about 50 ms reads as instantaneous) or the control stops feeling like an extension of the
  hand.
- id Software, DOOM (2016) GDC talks on push-forward combat and combat chess [recalled]: reward aggression with
  resources (glory kill gives health, chainsaw gives ammo), make enemy projectiles dodgeable by movement, and give every
  enemy one readable role so the fight is solved by moving and switching weapons.
- Griesemer, Design in Detail: Changing the Time Between Shots for the Sniper Rifle from 0.5 to 0.7 Seconds for Halo 3
  (Bungie, GDC 2010) [recalled]: a weapon's role lives in tiny timing numbers, so tune one number at a time and judge by
  the feel of the whole sandbox.
- Quake III Arena source [read]: feedback is short and asymmetric: fast attack, slow release (damage kick 100 ms in and
  400 ms out, landing dip 150 ms down and 300 ms back, muzzle flash 20 ms).
- Quake III Arena source [read]: view feedback scales with stakes, since the damage view kick is scaled down while
  health is above 40 and is full strength below it.
- Respawn, Titanfall weapon scripts [recalled, no values checked]: each weapon splits recoil between the view (which
  moves aim) and the weapon model (cosmetic) with a per-weapon fraction, so guns can look violent without stealing aim.
- Valve, Team Fortress 2 hit feedback [recalled]: a dedicated hit sound whose pitch can vary with damage, a separate
  last-hit sound, and damage numbers batched over a short window give confirmation by ear first and by eye second.

## Numbers

- **Muzzle flash duration**: 20 ms (about 1.2 frames at 60 Hz, 5 frames at 240 Hz); make it time-based, never
  frame-based ([read] Quake III cg_local.h MUZZLE_FLASH_TIME)
- **Muzzle flash dynamic light radius**: 300 to 331 Quake units = 7.6 to 8.4 m, radius jittered per frame ([read] Quake
  III cg_weapons.c (300 + rand&31); 1 unit = 0.0254 m)
- **Damage view kick (taking a hit)**: 5 to 10 degrees, pitch = -kick * front, roll = kick * left (directional); 100 ms
  to peak, 400 ms return; kick = damage * (40/health) when health >= 40, else damage * 1 ([read] Quake III
  cg_playerstate.c CG_DamageFeedback, cg_local.h DAMAGE_DEFLECT_TIME / DAMAGE_RETURN_TIME)
- **Damage screen blend duration**: 500 ms ([read] Quake III cg_local.h DAMAGE_TIME)
- **Landing camera dip**: 0.20 m / 0.41 m / 0.61 m (8 / 16 / 24 units) for short / medium / far falls; 150 ms down, 300
  ms back ([read] Quake III cg_event.c landChange, cg_local.h LAND_DEFLECT_TIME / LAND_RETURN_TIME)
- **Landing weapon dip**: 25 percent of the camera dip, same 150 ms / 300 ms envelope ([read] Quake III cg_weapons.c
  (landChange * 0.25))
- **Source engine view punch spring**: spring constant 65, damping 9 (natural frequency about 1.28 Hz, damping ratio
  about 0.56, so one small overshoot and settled in under 1 s) ([read] source-sdk-2013 gamemovement.cpp
  PUNCH_SPRING_CONSTANT / PUNCH_DAMPING; frequency and ratio are my arithmetic)
- **Source engine fall roll punch**: roll = fall speed * 0.013 degrees (fall speed in units/s; about 7.5 degrees at 580
  units/s = 14.7 m/s) ([read] source-sdk-2013 gamemovement.cpp)
- **View bob while running**: pitch and roll 0.002 degrees per unit/s of speed (0.64 degrees at 320 units/s = 8.1 m/s),
  vertical 0.005 units per unit/s (4 cm at 8.1 m/s); tripled when crouched ([read] Quake III cg_main.c cg_bobpitch /
  cg_bobroll / cg_bobup, cg_view.c)
- **View lean from velocity**: pitch 0.002 degrees per unit/s forward speed, roll 0.005 degrees per unit/s strafe speed
  (1.6 degrees roll at 8.1 m/s strafe) ([read] Quake III cg_main.c cg_runpitch / cg_runroll)
- **Weapon model bob**: yaw 0.01, roll 0.005, pitch 0.005 degrees per unit/s (3.2 / 1.6 / 1.6 degrees at 8.1 m/s)
  ([read] Quake III cg_weapons.c CG_CalculateWeaponPosition)
- **Weapon idle drift**: about 0.4 degrees on all three axes at rest, sine with a 6.3 s period (sin(time_ms * 0.001),
  scale = speed + 40) ([read] Quake III cg_weapons.c)
- **Zoom FOV transition**: 150 ms linear, 90 to 22.5 degrees; base FOV 90, clamped 1 to 160 ([read] Quake III cg_local.h
  ZOOM_TIME, cg_main.c cg_fov / cg_zoomfov, cg_view.c)
- **Stair step smoothing / crouch transition**: 200 ms / 100 ms ([read] Quake III cg_local.h STEP_TIME / DUCK_TIME)
- **Enemy pain twitch**: 200 ms ([read] Quake III cg_local.h PAIN_TWITCH_TIME (about 20 degrees of torso roll is
  [recalled], not checked))
- **Crosshair size and pickup pulse**: 24 px on a 640x480 virtual screen (3.75 percent of width), pulses for 200 ms on
  pickup ([read] Quake III cg_main.c cg_crosshairSize, cg_draw.c ITEM_BLOB_TIME)
- **Tracers**: 40 percent of bullets draw one, streak 2.54 m long (100 units), 2.5 cm wide (1 unit) ([read] Quake III
  cg_main.c cg_tracerchance / cg_tracerlength / cg_tracerwidth)
- **Beam trail lifetime (rail)**: 400 ms fade ([read] Quake III cg_main.c cg_railTrailTime)
- **Shell casing lifetime**: 2500 ms ([read] Quake III cg_main.c cg_brassTime)
- **Projectile speeds**: rocket 22.9 m/s (900 units/s), plasma 50.8 m/s (2000), grenade 17.8 m/s (700), hook 20.3 m/s
  (800) ([read] Quake III g_missile.c)
- **Rocket damage and splash**: 100 direct, 100 splash, radius 3.05 m (120 units); grenade radius 3.81 m (150 units)
  ([read] Quake III g_missile.c)
- **Screen shake formula**: shake = trauma^2; angle = maxAngle * shake * noise(seed, t); trauma in 0..1, added per
  event, linear decay ([secondary + recalled] Eiserloh GDC 2016, via wikidocs.net/461506 and a gamedev.tv
  implementation; talk itself not read)
- **Screen shake starting values**: max pitch/yaw 1.5 degrees, max roll 2.5 degrees, noise about 20 Hz, decay 1.2
  trauma/s; add 0.10 heavy shot, 0.20 hit taken, 0.50 nearby explosion; user scale 0..1 ([synthesis] my starting values,
  not from a source)
- **Recoil starting values (view kick, moves aim)**: auto rifle 0.4 degrees up + 0.15 random yaw per shot, recover in
  200 ms; shotgun 3 degrees, recover in 350 ms; rail 2 degrees, recover in 300 ms ([synthesis] my starting values, not
  from a source)
- **Recoil starting values (weapon kick, cosmetic)**: viewmodel back 4 cm + 3 degrees up for rifle, 12 cm + 8 degrees
  for shotgun; reach peak within 16 ms, settle in 100 to 150 ms on a spring like Source's (65 / 9) ([synthesis] my
  starting values; spring shape from source-sdk-2013)
- **Hit stop on kill**: 40 ms at 0.05 time scale for a normal kill, 80 ms for a heavy-weapon or multi kill, none on
  ordinary hits; mouse look stays live ([synthesis] my starting values; the hit pause idea is Nijman's [recalled], no
  figure of his is quoted)
- **Hit marker timing**: shown on the frame the hit resolves; 4 ticks growing 6 to 12 px, 130 ms; kill marker red, 1.5x
  size, 280 ms; crit marker gold ([synthesis] my starting values, not from a source)
- **Hit and kill sounds**: hit tick 50 ms; pitch +1 semitone per consecutive hit inside 500 ms, capped at +12; kill
  confirm separate, lower, 200 ms; random pitch jitter of 3 percent ([synthesis] my starting values; TF2 exposes
  damage-to-pitch and last-hit sound cvars [recalled])
- **Damage number batching**: 0.2 s window, hits inside it add to one number ([recalled] Team Fortress 2
  hud_combattext_batching_window default, not checked)
- **FOV kick starting values**: plus 0 to 12 degrees mapped from run speed to top speed, smoothed with a 200 ms time
  constant; plus 1.5 degrees for 80 ms on a heavy shot ([synthesis] my starting values; 150 ms zoom lerp in Quake III is
  the nearest read reference)
- **Crosshair bloom starting values**: plus 3 px per shot, capped at plus 18 px, decays to rest in 200 ms; cosmetic
  only, no accuracy penalty in the air ([synthesis] my starting values, not from a source)
- **Low-health feedback starting values**: below 30 percent: red vignette pulsing at 1.4 Hz, audio low-pass near 1 kHz,
  30 percent desaturation; damage kick grows as health falls ([synthesis] my starting values; the kick scaling is [read]
  in Quake III cg_playerstate.c)
- **Enemy hit flash and flinch starting values**: white flash 60 ms, additive flinch 150 ms, knockback impulse along the
  shot direction ([synthesis] my starting values; hit flash and knockback are from Nijman's list [recalled], 200 ms
  twitch from Quake III [read])
- **Tracer speed for hitscan starting value**: 300 m/s visual streak from the viewmodel muzzle to the hit point computed
  from the camera ([synthesis] my starting value; Quake III draws its tracer as a single-frame streak at a random point
  on the path [recalled])
- **Response time budget**: under 50 ms reads as instantaneous, 100 ms is the ceiling before it feels sluggish
  ([recalled] Swink, Game Feel, not checked)

## Must-haves

- Fire feedback starts on the very next rendered frame after the click: muzzle flash, sound and weapon kick are
  triggered render-side from the input, not delayed to the next fixed simulation tick.
- Two separate recoil channels per weapon: view kick (moves the aim, small, recovers by itself to the original aim
  point) and weapon kick (viewmodel only, large and violent), with a per-weapon split.
- All kicks use fast attack and slow release: peak within one frame or at most 100 ms, release over 150 to 400 ms on a
  damped spring (Source's 65 / 9 punch spring is a good shape).
- One trauma-based camera shake system: trauma in 0..1, shake = trauma squared, rotational only, smooth noise, linear
  decay, with a user scale slider down to zero.
- Hit confirmation by ear first: a short hit tick on every hit, a clearly different kill confirm, and a distinct crit
  sound, played when the hit resolves and never dropped at high fire rates.
- Hit marker at the crosshair on every hit, with a larger red kill marker and a gold crit marker, all time-based so they
  look the same at 60 and 240 Hz.
- Enemies react to every hit: white flash, flinch, knockback along the shot direction, then a death that throws the body
  or pieces and leaves something behind.
- Short hit stop on kills only (about 40 ms), slowing the world but never the mouse look.
- Muzzle flash of about 20 ms with random rotation and scale per shot plus a matching dynamic light of about 8 m radius.
- Camera language for movement: landing dip (150 ms down, 300 ms back, scaled by fall speed), velocity lean (roll when
  strafing), speed-driven FOV widening, and weapon sway and bob that lag the camera.
- Directional damage feedback: view kick pitch and roll away from the attacker, a directional indicator, a 500 ms screen
  blend, and stronger feedback at low health.
- Permanence: decals, shell casings and scorch marks stay for many seconds in a fixed-size ring buffer.
- Every screen effect has an option: shake scale, bob on or off, FOV kick on or off, damage numbers on or off (off by
  default).

## Pitfalls

- Shake or recoil that permanently moves the aim point: the player ends up fighting the camera; view kick must recover
  to where the player was aiming and shake must be purely additive on the rendered camera.
- Translational shake in first person clips the camera through nearby walls and is invisible against far geometry; use
  rotation.
- Hit stop that freezes mouse look or input feels like a dropped frame; freeze or slow the world only, and skip it on
  automatic-weapon hits or it turns into stutter.
- Frame-based timings (a flash of 2 frames) change with refresh rate; at 240 Hz a 2-frame flash is 8 ms and nearly
  invisible. Use milliseconds.
- Effects driven from the deterministic simulation's random generator will change bot results; keep all juice on the
  render side with its own generator.
- Viewmodel and camera effects updated at the fixed tick instead of the display rate look juddery at 240 Hz; evaluate
  springs and noise per rendered frame.
- Frame-rate dependent decay (multiplying by a constant per frame, or explicit spring steps at variable dt) makes recoil
  feel different at 60 and 240 Hz; use fixed sub-steps or closed-form exponential decay.
- Muzzle flash, tracers and smoke that cover the target at the moment the player needs to see the hit; keep the flash
  small, short and below the crosshair.
- Crosshair bloom or spread that punishes moving and jumping contradicts a movement shooter; keep airborne accuracy and
  make bloom cosmetic or weapon-specific.
- Hit sounds that stack and clip on fast weapons; cap voices, jitter pitch slightly, and duck other sounds briefly on
  the kill confirm.
- Juice hiding a weak core: Jonasson and Purho and Nijman both start from a working mechanic; tune time to kill and
  movement first with bots, then add feedback.
- Damage numbers and markers cluttering the center of the screen at speed; batch numbers and keep them off by default.
- Speed FOV changes and bob can cause motion sickness; smooth them (about 200 ms) and let the player turn them off.
- Projectile hit confirmation played at fire time instead of impact time breaks the cause-and-effect read; confirm when
  the hit resolves.
- Several figures above are my own starting values, and the DOOM, Bungie, Respawn, Swink and TF2 items are recalled
  rather than read this session; treat them as starting points to tune with bots and critics, not as sourced facts.

## Sources

- [read] Quake III Arena source, id Software: code/cgame/cg_local.h, cg_view.c, cg_weapons.c, cg_playerstate.c,
  cg_main.c, cg_event.c and code/game/g_missile.c, https://github.com/id-Software/Quake-III-Arena (fetched from
  raw.githubusercontent.com; working copies in /tmp/claude-0/s/341428480023/scratchpad/dl)
- [read] Valve source-sdk-2013 gamemovement.cpp (punch spring constants and fall punch), read from a copy already
  present at /tmp/claude-0/s/341428480023/scratchpad/dl/gamemovement.cpp; I did not download it myself, so its exact
  repository path is unconfirmed (https://github.com/ValveSoftware/source-sdk-2013)
- [search result only, talk not read] Squirrel Eiserloh, Math for Game Programmers: Juicing Your Cameras With Math, GDC
  2016, https://gdcvault.com/play/1023146/Math-for-Game-Programmers-Juicing ; trauma-squared detail from secondary
  accounts https://wikidocs.net/461506 and https://community.gamedev.tv/t/enhanced-camera-shake-with-perlin-noise/204230
- [search result only, talk not read] Jan Willem Nijman (Vlambeer), The Art of Screenshake; effect list from a fan
  recreation devlog
  https://dkliao.itch.io/the-art-of-screenshake-recreation/devlog/451576/quick-breakdown-of-all-the-effects and
  https://gamedeveloper.com/design/vlambeer-co-founder-shares-advice-on-building-better-action-games
- [recalled] Martin Jonasson and Petri Purho, Juice it or lose it (2012 talk)
- [recalled] Steve Swink, Game Feel: A Game Designer's Guide to Virtual Sensation (2008 book)
- [recalled] id Software DOOM (2016) GDC talks on push-forward combat and combat chess (Hugo Martin, Marty Stratton and
  the combat design team); exact talk titles not verified
- [recalled] Jaime Griesemer (Bungie), Design in Detail: Changing the Time Between Shots for the Sniper Rifle from 0.5
  to 0.7 Seconds for Halo 3, GDC 2010
- [recalled, general only] Bungie talks on first-person animation for Halo and Destiny; no specific figures used
- [recalled, no values checked] Respawn Titanfall weapon script view kick settings (view versus weapon fraction)
- [recalled] Valve Team Fortress 2 hit sound and combat text settings (damage-to-pitch hit sound, last-hit sound, 0.2 s
  batching window)

# Research: Enemy AI that makes the player move: roster, attack tokens, telegraphs, projectile speeds, flank routing, stagger, deaths, wave director and fairness rules for a single-player movement FPS (player 8-20 m/s)

## Principles

- F.E.A.R. (Orkin, 'Three States and a Plan', GDC 2006) [recalled]: squad tactics are cheap and emergent - a soldier
  ordered to a cover node that is still valid against the player happens to path around him and a flank appears; the AI
  never 'knows' it is flanking, so spend effort on position selection and path cost, not on scripted tactics.
- F.E.A.R. combat dialogue (Orkin; phrase surfaced by WebSearch snippet as 'If the AI didn't say it, it didn't happen')
  : a bark that announces the intent (flank, grenade out, target lost, man down) is what makes the player credit the AI
  with intelligence, so every squad decision needs an audible and visible announcement.
- Halo ('The Illusion of Intelligence', Butcher and Griesemer, GDC 2002) [recalled]: enemies that live longer are rated
  smarter by playtesters, and AI must be predictable and readable so the player can make a plan and feel clever when it
  works - show state changes (alert, flee, berserk) with pose, sound and color.
- Halo 2 (Isla, 'Handling Complexity in the Halo 2 AI', GDC 2005) [recalled]: designers assign squads to areas (orders
  and firing-position zones) and the AI picks spots inside them, with a prioritised behavior tree and interrupting
  impulses - so give our director 'zones to hold' rather than per-enemy scripts.
- Half-Life 1 SDK (squadmonster.h, hgrunt.cpp) [read]: a squad of up to 5 shares 2 'engage' slots and 2 'grenade' slots,
  so only a couple of members attack at once while the rest reposition - the original attack-token system, and the
  repositioning is what reads as tactics.
- DOOM 2016 ('Embracing Push Forward Combat in DOOM', id Software, GDC 2018) [recalled]: player speed is the defense -
  projectiles are slow enough to dodge, attackers are metered by tokens with on-screen enemies favored, and every enemy
  is a distinct 'chess piece' whose silhouette tells you how it moves and attacks.
- DOOM Eternal (Hugo Martin's 'combat puzzle' / 'fun zone' interviews) [recalled]: tier the roster fodder / heavy /
  super-heavy, make fodder a walking resource, and give heavies a weak point that removes their most dangerous attack so
  target priority is a decision made at speed.
- Classic DOOM (info.c) [read]: monster projectiles travel at 0.6x-1.5x the player's run speed (fireball 350 u/s,
  mancubus 700 u/s, arachnotron plasma 875 u/s vs a ~583 u/s run [run speed recalled]) and every attack has a 286-571 ms
  wind-up pose, which is why dodging is a movement skill and not a reaction test.
- Left 4 Dead (Booth, 'The AI Systems of Left 4 Dead', AIIDE 2009) [recalled]: pace by an estimated player-intensity
  value cycling Build-Up, Sustain Peak, Peak Fade, Relax; never hold peak pressure continuously, because the relief is
  what makes the next peak land.
- Ultrakill [recalled]: tie recovery to aggression (health only returns from damage dealt at close range) and make enemy
  projectiles slow, bright and answerable, so the correct response to pressure is to move toward it.
- Devil Daggers [recalled]: with threats arriving from 360 degrees, a unique looping sound per enemy type is the
  player's radar, and a fixed deterministic spawn schedule turns pressure into something that can be learned and
  mastered.
- General fairness consensus (Halo, DOOM 2016, HL) [recalled]: damage the player could not have seen or heard coming
  feels like cheating, so off-screen enemies attack less, slower, and always with a sound cue and a damage-direction
  indicator.

## Numbers

- **Conversions used**: Quake/Half-Life: 1 unit = 0.0254 m. DOOM: 1 map unit ~ 1/32 m = 0.03125 m (common convention,
  player 56 units tall ~ 1.75 m), 35 tics/s, 1 tic = 28.6 ms. (task brief (Quake); convention [recalled] (DOOM))
- **Q3 rocket (player weapon reference)**: 900 u/s = 22.9 m/s; 100 direct, 100 splash, splash radius 120 u = 3.05 m
  (Quake-III-Arena code/game/g_missile.c lines 651-669 [read])
- **Q3 plasma bolt**: 2000 u/s = 50.8 m/s; 20 damage, 15 splash, radius 20 u = 0.51 m (g_missile.c lines 528-546 [read])
- **Q3 grenade**: 700 u/s = 17.8 m/s launch; fuse 2500 ms; 100 damage, splash radius 150 u = 3.81 m (g_missile.c lines
  569-588 [read])
- **Q3 ground movement constants**: pm_accelerate 10, pm_airaccelerate 1, pm_friction 6, pm_stopspeed 100 u/s (2.54
  m/s); g_speed 320 u/s = 8.13 m/s (bg_pmove.c lines 34-44 [read]; g_speed 320 [recalled])
- **DOOM imp / cacodemon fireball speed**: 10 u/tic = 350 u/s ~ 10.9 m/s (about 0.6x player run) (DOOM
  linuxdoom-1.10/info.c MT_TROOPSHOT, MT_HEADSHOT [read]; player run ~16.7 u/tic = 583 u/s ~ 18.2 m/s [recalled])
- **DOOM mancubus shot / rocket speed**: 20 u/tic = 700 u/s ~ 21.9 m/s (about 1.2x player run) (info.c MT_FATSHOT,
  MT_ROCKET [read])
- **DOOM arachnotron plasma speed**: 25 u/tic = 875 u/s ~ 27.3 m/s (about 1.5x player run) (info.c MT_ARACHPLAZ [read])
- **DOOM revenant homing tracer speed**: 10 u/tic = 350 u/s ~ 10.9 m/s (slow because it homes) (info.c MT_TRACER [read])
- **DOOM attack wind-up (telegraph) times**: imp fireball 16 tics = 457 ms then 6 tics (171 ms) recovery; pinky bite 16
  tics = 457 ms; cacodemon 10 tics = 286 ms; revenant missile 10 tics = 286 ms; mancubus 20 tics = 571 ms raise, then 3
  volleys 20 tics (571 ms) apart (info.c state table S_TROO_ATK*, S_SARG_ATK*, S_HEAD_ATK*, S_SKEL_MISS*, S_FATT_ATK*
  [read])
- **DOOM pain (flinch) chance per damage event and health**: imp 200/256 = 78%, 60 hp; cacodemon 128/256 = 50%, 400 hp;
  lost soul 256/256 = 100%, 100 hp; revenant 100/256 = 39%, 300 hp (info.c mobjinfo painchance / spawnhealth [read])
- **Half-Life grunt squad slots (attack tokens)**: max squad 5; 2 engage (shoot) slots; 2 grenade slots; alien grunt 2
  hornet slots + 1 chase slot; houndeye 3 attack slots (ValveSoftware/halflife dlls/squadmonster.h lines 26-51 [read])
- **Half-Life grunt grenade timing**: hand grenade fuse 3.5 s; 6 s lockout before considering another throw; launcher
  re-check random 2-5 s; grenade bark 'HG_GREN' on throw; pain bark at most once per 1 s (ValveSoftware/halflife
  dlls/hgrunt.cpp lines 885-902, 1197, 2021 [read])
- **L4D director phases**: Build-Up until intensity peaks; Sustain Peak 3-5 s; Peak Fade until intensity drops; Relax
  30-45 s (or until survivors travel far enough) (Booth, 'The AI Systems of Left 4 Dead' slides [recalled - durations
  from memory, treat as approximate])
- **PROPOSED attack tokens (our game)**: ranged tokens 2 (3 on hard), melee tokens 2, area-denial token 1, aerial dive
  token 1; token held from wind-up start to recovery end; 0.5 s cooldown before a freed ranged token can be re-issued;
  priority = on-screen and in front first, then nearest; an enemy the player staggers drops its token (derived from HL1
  slots [read] and DOOM 2016 token idea [recalled]; starting values to tune with bots)
- **PROPOSED roster 1 - Rusher/Flanker (fodder)**: hp = 1 shotgun blast or ~4 rifle hits; run 10 m/s (faster than player
  jog 8, slower than slide/wall-run 12+); leap from 6 m at 16 m/s after 400 ms crouch telegraph, 600 ms recovery if it
  misses; melee 20% of player hp; paths via flank cost (below); flinches on every hit (proposed; telegraph anchored to
  DOOM 457 ms wind-ups [read])
- **PROPOSED roster 2 - Shooter (mid-range projectile)**: hp ~2x rusher; holds 12-25 m ring with line of sight; 450 ms
  charge glow + rising tone, then one bolt at 18 m/s (burst of 3 at 150 ms spacing on later waves); aims at current
  position on easy waves, leads 60% of player velocity later; strafes 4 m/s between shots; 1.2-1.8 s between attacks
  (proposed; speed band = DOOM 0.6-1.5x player run [read] applied to a 8-20 m/s player)
- **PROPOSED roster 3 - Flusher (area denial, heavy)**: hp ~6x rusher; needs no line of sight; lobs at the player's
  position of ~1 s ago (i.e. where campers sit); 700 ms wind-up with a distinct 'thunk'; ballistic launch 14-18 m/s;
  ground ring telegraph visible on landing for 1.0 s then 4 m radius burst, lingering denial 3 s; 6 s lockout per HL
  grunt; weak point (back canister) destroys the launcher (proposed; lockout and fuse pattern from hgrunt.cpp [read],
  weak point from DOOM Eternal [recalled])
- **PROPOSED roster 4 - Aerial harasser**: hp ~1.5x rusher; orbits 10-18 m away, 6-10 m up, at 7 m/s; prefers the
  player's flank/overhead; 500 ms whine + light telegraph, then dive at 22 m/s along a line locked 150 ms before launch
  (so a late strafe or grapple dodges it), or 3 bolts at 24 m/s; dies in one precise hit to reward aim while moving
  (proposed; modeled on DOOM lost soul charge and 100% pain chance [read])
- **PROPOSED dodge budget**: telegraph + projectile flight time >= 450 ms at the shortest allowed firing range; ranged
  enemies do not start a ranged attack closer than 5 m (switch to melee/backstep); unled shots miss any player moving
  laterally faster than ~1 m/s beyond 2 m, so base-tier shots only punish standing still (derived: player half-width
  ~0.4 m + bolt radius 0.15 m vs flight time; human reaction ~250 ms [recalled])
- **PROPOSED flank path cost on waypoint graph**: A* edge cost = length x (1 + 4.0 if destination node is visible from
  player's node + 2.0 more if inside 30 deg of player's view direction + 1.5 if node reserved by an ally + 1.0 if within
  6 m of last ally death); goal = node maximising: line of sight to player (shooter) or bearing >= 90 deg off player's
  facing (rusher), >= 45 deg separation from other attackers as seen from player, distance in role ring; replan every
  0.75 s, one agent per sim tick round-robin; aim at player's position predicted 0.5-1.0 s ahead (proposed;
  visibility-penalised pathing per F.E.A.R. emergent flanking and Killzone tactical position evaluation (Straatman et
  al., GDC 2005) [recalled])
- **PROPOSED stagger/flinch rules**: fodder: flinch 120 ms on every hit, cancels a wind-up that is < 60% complete;
  heavy: stagger 600 ms when it takes >= 25% max hp inside 1.0 s, then 2.5 s stagger immunity; shotgun point-blank and
  rocket direct hit always stagger; airborne enemies are knocked back 3-6 m/s along the hit direction; a staggered enemy
  releases its attack token (proposed; anchored to DOOM pain chances 39-100% [read] and DOOM Eternal falter [recalled])
- **PROPOSED death feedback timings**: lethal hit to visible death response <= 1 frame; death impulse = hit direction x
  6-12 m/s (x1.5 for shotgun/explosive); burst into 12-24 shards living 0.8-1.5 s; kill-confirm tone within 16 ms, pitch
  +1 semitone per chained kill inside 2 s; hit-stop only on heavy kills, 40-60 ms, never on fodder; pickups magnetise
  within 5 m (proposed; pattern from DOOM 2016 / Ultrakill / Devil Daggers [recalled])
- **PROPOSED wave director (arena, scaled down from L4D)**: intensity 0..1: +0.25 per hit taken, +0.05 per near miss,
  +0.03 per kill within 10 m, decays 0.1/s only when no enemy holds a token; Build-Up: spawn until alive budget reached
  or intensity > 0.8; Sustain Peak 4 s; Fade: no spawns until intensity < 0.4; Relax 6-10 s with at most 2 fodder alive;
  alive cap starts 6, +1 per wave to 14; spawn telegraph 900 ms (beam + sound), never within 8 m of player, at most 1 of
  3 spawns behind the player (proposed; phase structure from Booth L4D [recalled])
- **PROPOSED fairness constants**: no hitscan at all on base roster; any beam attack shows a 800 ms aim line that stops
  tracking 200 ms before firing; enemy outside the camera frustum: attack rate x0.5 and mandatory 3D audio telegraph;
  500 ms reaction delay after first acquiring line of sight; max 6 hostile projectiles alive aimed at player; when
  player hp < 25% ranged tokens drop to 1 for 2 s; damage direction indicator shown 1.0 s (proposed; consensus of Halo /
  DOOM 2016 / HL practice [recalled])

## Must-haves

- A deterministic token manager: every attack (ranged, melee, area denial, dive) must acquire a token before its
  wind-up; start with 2 ranged, 2 melee, 1 area denial, 1 dive. Enemies without a token must visibly do something else
  (reposition, flank, strafe, taunt) - idle waiting kills the illusion.
- Every attack is wind-up, release, recovery with a pose/glow and a unique synthesised sound on the wind-up: 400-500 ms
  for fodder, 700 ms+ for area denial, and projectiles in the 14-24 m/s band so a player at 8-20 m/s dodges by moving,
  not by reacting.
- Four silhouettes with four jobs: Rusher (closes and flanks, punishes standing still), Shooter (mid-range bolts,
  punishes straight lines), Flusher (lobs area denial at where you were about 1 s ago, punishes camping and hiding),
  Aerial harasser (attacks from above, punishes ignoring the vertical and rewards flick aim). Each must be identifiable
  by shape and sound at 30 m.
- Flank routing by visibility-penalised A* on the waypoint graph with a precomputed node-to-node visibility bitset:
  nodes the player can see cost about 5x, nodes in the view cone about 7x, ally-reserved nodes extra, and attackers pick
  goals with at least 45 degrees of angular separation as seen from the player.
- Tonal 'barks' and world-space glyphs that announce intent before the action resolves: flank call, lob-out call,
  target-lost, ally-down panic. Per the F.E.A.R. lesson, a tactic the player did not hear announced does not register as
  intelligence.
- Stagger rules that reward aggression: fodder flinches on every hit and loses its wind-up; heavies stagger on burst
  damage (25% hp in 1 s) with a short immunity afterwards; staggering frees the enemy's token; the Flusher has a
  shootable weak point that removes its launcher.
- Deaths that resolve within one frame of the lethal hit: directional impulse, shard burst, pitched kill-confirm tone
  that climbs on chains, magnetised pickups. Corpses never block shots or movement.
- A wave director running Build-Up, Sustain Peak (about 4 s), Fade, Relax (6-10 s) off a measured intensity value, with
  spawn telegraphs (about 900 ms beam and sound) and a spawn rule of never within 8 m and rarely behind the player.
- Fairness layer: no hitscan on the base roster, half attack rate plus mandatory audio cue for off-screen enemies, 500
  ms reaction delay on first sight, damage-direction indicator, cap of about 6 live hostile projectiles, brief token
  reduction at low health.
- Recovery tied to offense (health or armor shards from close-range or stagger kills) so the answer to pressure is to
  push forward, as in DOOM 2016 and Ultrakill.
- All AI runs in the fixed-step headless sim on the seeded RNG with round-robin replanning (one agent per tick), so bots
  can measure time to kill, damage taken per minute, percent of damage from off-screen, and tokens-in-use histograms per
  wave.

## Pitfalls

- Projectiles aimed with perfect lead at a fast player feel like hitscan; cap lead at about 60% of player velocity and
  never lead through a grapple or wall-run direction change (aim uses velocity sampled at wind-up start, not at
  release).
- Projectiles faster than about 1.5x the player's base run speed at close range remove the dodge; DOOM's monster shots
  sit at 0.6x-1.5x player run speed, Quake's 2.8x-6x values are player weapons, not enemy ones.
- Enemies slower than the player's base run never apply pressure in a movement shooter; the rusher must be slightly
  faster than a jog (10 vs 8 m/s) but slower than skilled movement (12-20 m/s), otherwise speed stops being the defense.
- Tokens without visible non-attacking behavior make enemies look frozen; tokens without on-screen priority make the
  player get shot in the back while the enemy in front of him idles.
- Fodder that dies too fast never gets to show a behavior (the Halo finding that longer-lived enemies are judged
  smarter); give at least one wind-up's worth of survival to shooters at range, while keeping rushers one-shot at close
  range.
- Flusher lobs aimed at the player's current position punish movement instead of camping; aim them at the position from
  about 1 s ago or at the cover node the player has occupied longest.
- Replanning all agents on the same tick causes hitches and synchronised 'hive' movement; stagger replans and reserve
  goal nodes so two enemies never choose the same spot.
- Visibility-penalised paths can make every enemy vanish behind cover for a long time; cap the detour at about 2.5x the
  direct path length and always keep at least one enemy visibly engaging (holding a ranged token) while others flank.
- Long stagger or death animations that absorb shots or block the lane break flow; hit-stop on every kill at 240 Hz
  reads as stutter - reserve 40-60 ms hit-stop for heavy kills only.
- A director that never relaxes, or that spawns behind the player without a telegraph, produces fatigue and 'cheap'
  deaths; equally, intensity that decays during combat lets the director pile on - decay only when no enemy holds a
  token.
- Using Math.random or wall-clock time in AI choice breaks bot replays and ghosts; use the sim's seeded generator and
  tick count only.
- Numbers labelled PROPOSED are starting points derived from the read constants, not values taken from any shipped game;
  the L4D phase durations and the DOOM 2016 / Eternal / Halo material are from memory and were not re-verified tonight
  (the one web search returned only F.E.A.R. results).

## Sources

- [read] id Software, Quake III Arena source, code/game/g_missile.c -
  https://raw.githubusercontent.com/id-Software/Quake-III-Arena/master/code/game/g_missile.c (projectile speeds, damage,
  splash radii, grenade fuse)
- [read] id Software, Quake III Arena source, code/game/bg_pmove.c -
  https://raw.githubusercontent.com/id-Software/Quake-III-Arena/master/code/game/bg_pmove.c (pm_accelerate,
  pm_airaccelerate, pm_friction, pm_stopspeed)
- [read] id Software, DOOM source, linuxdoom-1.10/info.c -
  https://raw.githubusercontent.com/id-Software/DOOM/master/linuxdoom-1.10/info.c (monster health, pain chance,
  projectile speeds, attack state tic durations)
- [read, grep only] id Software, DOOM source, linuxdoom-1.10/p_enemy.c -
  https://raw.githubusercontent.com/id-Software/DOOM/master/linuxdoom-1.10/p_enemy.c (reaction time / movecount
  handling; skimmed)
- [read] Valve, Half-Life SDK, dlls/squadmonster.h -
  https://raw.githubusercontent.com/ValveSoftware/halflife/master/dlls/squadmonster.h (squad slots: 2 engage, 2 grenade,
  max squad 5)
- [read] Valve, Half-Life SDK, dlls/hgrunt.cpp -
  https://raw.githubusercontent.com/ValveSoftware/halflife/master/dlls/hgrunt.cpp (grenade fuse 3.5 s, 6 s grenade
  lockout, bark sentences, pain bark cooldown)
- [recalled; WebSearch snippet confirmed the three states Goto / Animate / UseSmartObject and A* action planning; PDF
  not opened] Jeff Orkin, 'Three States and a Plan: The A.I. of F.E.A.R.', GDC 2006 -
  https://pages.cs.wisc.edu/~dyer/cs540/handouts/gdc2006_orkin_jeff_fear.pdf
- [recalled; phrase 'If the AI didn't say it, it didn't happen' came from a WebSearch snippet, source chapter not
  opened] Jeff Orkin, 'Combat Dialogue in FEAR: The Illusion of Communication', Game AI Pro 2 -
  https://www.oreilly.com/library/view/game-ai-pro/9781482254792/K23980_C002.xhtml
- [recalled] Chris Butcher and Jaime Griesemer, 'The Illusion of Intelligence: The Integration of AI and Level Design in
  Halo', GDC 2002
- [recalled] Damian Isla, 'Handling Complexity in the Halo 2 AI', GDC 2005
- [recalled] Kurt Loudy and Jake Campbell (id Software), 'Embracing Push Forward Combat in DOOM', GDC 2018 (token
  system, on-screen priority, 'combat chess'); no token counts recalled reliably, so none are quoted
- [recalled] Hugo Martin (id Software) interviews and streams on DOOM Eternal's 'combat puzzle' / 'fun zone', fodder /
  heavy / super-heavy tiers, weak points and falter
- [recalled] Michael Booth (Valve), 'The AI Systems of Left 4 Dead', AIIDE 2009 (adaptive dramatic pacing; phase
  durations from memory)
- [recalled] Remco Straatman, William van der Sterren, Arjen Beij, 'Killzone's AI: Dynamic Procedural Combat Tactics',
  GDC 2005 (position evaluation with visibility and threat terms)
- [recalled] Ultrakill (Arsi 'Hakita' Patala, New Blood) and Devil Daggers (Sorath) - design as played:
  blood-for-health, parryable slow projectiles, per-enemy audio signatures, fixed spawn schedule
- WebSearch was run once (F.E.A.R. + DOOM 2016 query); it returned only F.E.A.R. results and nothing on the DOOM GDC
  talk, so it was not retried

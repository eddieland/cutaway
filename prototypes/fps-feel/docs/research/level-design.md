# Research: Level design for movement shooters, arena shooters and time trials: route tiers, wall-run/grapple/mantle metrics in meters, arena structure, silhouette and color language, ghosts and medals

## Principles

- Titanfall 2 Gauntlet [recalled]: one short course with a shared start and finish, braided route tiers (floor line /
  wall-run chain / speed-tech line) that stay in sight of each other, plus a developer ghost and leaderboard that
  demonstrate the faster line, so the same course is tutorial, skill test and replay hook.
- Respawn 'action blocks' (Chris Dionne, GDC 2018) [search summary only]: prototype small self-contained blocks that
  each explore one mechanic idea quickly, keep the best, then assemble levels from them rather than designing a whole
  level top-down.
- Respawn on wall-running [search summary + recalled]: players do not trust a wall-run until the geometry invites it, so
  force an early wall-run and mark runnable surfaces with big flat panels (billboards, hanging slabs) parallel to the
  direction of travel.
- Neon White (Ben Esposito interviews) [search summary only]: levels are assembled from isolated encounters, each has a
  hand-built shortcut that ideally is not seen on the first run, and the layout itself keeps the player on track without
  making them think.
- Neon White medals and Insight [search summary + recalled]: show the player an attainable next target (next medal,
  own-best ghost, then a shortcut hint) before showing global times, because impossible-looking times shown too early
  discourage replay.
- Mirror's Edge 'runner vision' [recalled]: reserve one saturated color exclusively for traversal affordances against a
  bright, low-saturation world so the route reads at speed with no UI.
- Quake III / Quake duel maps [recalled; item timers read from source]: build loops, not trees: every room has 2-3
  exits, no dead ends, floors are joined vertically by pads, drops and teleports, and the major items sit in a triangle
  so holding one concedes another.
- Halo '30 seconds of fun' (Jaime Griesemer) [recalled, paraphrase]: nail one short core combat loop, then keep it fresh
  by varying terrain, enemy mix and weapon each time it repeats, so every arena is a remix of the same loop.
- Disney 'weenie' (Walt Disney's term; Scott Rogers, 'Everything I Learned About Level Design I Learned from
  Disneyland', GDC 2009) [recalled]: a tall, unique landmark visible from almost everywhere pulls the player forward and
  orients them, so show the goal early and often.
- DOOM 2016 push-forward combat (id Software GDC 2018 talk; arenas described as 'skate parks') [recalled]: arenas need
  circular flow, height layers and no dead ends so that moving is the defense and standing still is the mistake.
- Team Fortress 2 'Illustrative Rendering' (Mitchell, Francke, Eng, 2007) [recalled]: silhouette and value contrast
  carry identification first, color carries gameplay meaning second, and the world stays less saturated than the things
  you interact with.
- Racing-game ghosts / Trackmania / Neon White [recalled]: instant restart and per-checkpoint split deltas against a
  ghost make each attempt cheap and informative, which is what turns a 50-second course into an hour of play.

## Numbers

- **Conversion used**: 1 Quake unit = 0.0254 m (1 inch); all Quake values below use this (task convention)
- **Q3 run speed (g_speed)**: 320 u/s = 8.13 m/s (matches our 8 m/s run) ([read] Quake-III-Arena code/game/g_main.c)
- **Q3 gravity**: 800 u/s^2 = 20.3 m/s^2 ([read] bg_public.h DEFAULT_GRAVITY, g_main.c g_gravity)
- **Q3 jump velocity, apex, airtime**: 270 u/s = 6.86 m/s; apex 45.6 u = 1.16 m; airtime 0.675 s; flat jump at run speed
  216 u = 5.5 m ([recalled] bg_local.h JUMP_VELOCITY (file not fetched); apex/airtime derived)
- **Q3 ground movement constants**: pm_friction 6, pm_accelerate 10, pm_airaccelerate 1, pm_stopspeed 100 u/s (2.54
  m/s), duck scale 0.25 ([read] bg_pmove.c)
- **Q3 player hull and eye**: 30 x 30 x 56 u = 0.76 x 0.76 x 1.42 m; eye 50 u = 1.27 m above feet (MINS_Z -24,
  viewheight 26) ([read] bg_public.h, bg_pmove.c (maxs z 32 recalled))
- **Q3 auto step height / walkable slope**: STEPSIZE 18 u = 0.46 m; MIN_WALK_NORMAL 0.7 = max walkable slope about 45
  degrees ([recalled] bg_local.h (not fetched))
- **Q3 item respawn timers**: armor 25 s, health 35 s, mega health 35 s (was 120), ammo 40 s, holdable 60 s, powerup 120
  s ([read] g_items.c RESPAWN_* defines)
- **Flat gap reach by speed (our player, assuming Q3-like jump: 0.675 s airtime)**: 8 m/s: 5.4 m max; 12 m/s: 8.1 m; 16
  m/s: 10.8 m (derived from Q3 jump arc)
- **Design gap widths per tier (about 75% of max reach)**: safe 3-4 m; fast 6-7 m (needs 12 m/s); expert 9-10 m (needs
  14+ m/s); grapple-only 18-30 m (beyond any jump, so unambiguous) (derived; starting values)
- **Gap with a drop**: landing 2 m lower adds about 0.24 s airtime: 7.3 m at 8 m/s, 14.6 m at 16 m/s (derived (g 20
  m/s^2, vy 6.9 m/s))
- **Ledge height bands**: auto-step <= 0.45 m; jump-onto 0.5-1.0 m; mantle 1.2-2.4 m; wall-kick or wall-run needed 2.7-5
  m; grapple or pad needed > 5 m. Never build 1.05-1.2 m or 2.4-2.7 m (ambiguous) (derived from 1.16 m apex + 2.4 m
  mantle reach)
- **Vertical tier spacing**: floors at 0 / +4 / +8 m (4 m steps: above mantle reach, inside one wall-kick + mantle);
  ramps 4 m rise over 7-8 m run (about 27-30 degrees) (derived; starting value)
- **Clearances**: slide-under gap 1.0-1.1 m; low cover 1.0-1.1 m; full cover >= 2.0 m; doorway >= 2.4 m high x 2.5 m
  wide; hop-able corridor ceiling >= 3.6 m; wall-run corridor >= 6 m tall (derived (1.8 m player + 1.16 m jump apex +
  margin))
- **Corridor widths**: absolute minimum 3 m; connectors 4-6 m; main high-speed route 6-8 m; wall-run corridor 6-8 m with
  both walls usable (derived; task hint (parallel walls 6-12 m))
- **Speed-keeping bend radius**: center-line radius >= 8-10 m at 14 m/s (air-strafe turn about 90-120 deg/s gives r =
  v/w = 6.7-8.9 m); tighter turns must offer a curved wall-run, grapple anchor or bank (derived)
- **Wall-run wall length**: minimum 5 m (0.4 s to read and attach); standard beat 8-12 m (0.7-1.0 s at 12 m/s); maximum
  16-20 m (cap wall-run at about 1.6-1.8 s) (derived; Titanfall 2 wall-run cap of roughly 1.75 s is [recalled, low
  confidence])
- **Wall-run wall height and run line**: panel >= 3.5-4 m tall; bottom edge 0.5-1.5 m above approach floor or over a
  pit; panel tilt 0-10 degrees max (derived)
- **Parallel wall spacing for wall-kick chains**: safe 5-6 m; standard 7-8 m; expert 10-12 m (needs entry speed 14+ m/s
  or a grapple assist); next panel starts 6-10 m downstream with 2-3 m overlap (derived (wall-jump lateral about 6-7 m/s
  x 0.8 s) + task hint 6-12 m)
- **Grapple anchor placement (25 m range)**: anchor 12-20 m from take-off (50-80% of range), 6-10 m above the path;
  chain anchors 25-35 m apart; rope swing radius 12-16 m; clearance below arc >= 2 m (derived; starting values)
- **Look-ahead rule**: every traversal object visible >= 1.5 s before commit: 12 m at 8 m/s, 18 m at 12 m/s, 24 m at 16
  m/s; grapple anchors visible from about 45 m (derived)
- **Slide ramps**: downhill 15-25 degrees, 12-20 m long, placed just before a gap or wall-run: worth roughly +3-6 m/s
  (derived (g sin(theta) minus friction))
- **Time-trial route length**: safe line 500-550 m (about 70 s at 7.5-8 m/s average); fast line 450-500 m at 9-10 m/s
  (about 50-55 s); expert line 400-430 m at 11-13 m/s average... target times 70 / 55 / 45 s (derived from 45-70 s
  target and given speeds)
- **Checkpoint / split gate spacing**: 7-8 gates, 60-80 m apart (one every 6-9 s); gate 6-8 m wide x 5 m tall so all
  tiers pass through it; one headline move per sector (derived)
- **Tier braid interval**: tiers diverge and remerge every 8-12 s (80-120 m); failing a fast/expert move drops you onto
  the tier below at a cost of 2-4 s, not a reset (derived from Gauntlet structure [recalled])
- **Tier time savings**: fast saves 15-20% vs safe (10-14 s); expert saves a further 10-18% (6-10 s); each individual
  shortcut worth 1.5-4 s (derived; starting values)
- **Medal thresholds from bot runs**: Dev = best bot time; Ace = expert-route bot x 1.06; Gold = fast-route bot x 1.08;
  Silver = safe-route bot x 1.10; Bronze = safe-route bot x 1.40 (Bronze about 2x Ace) (derived; Neon White medal ladder
  (bronze/silver/gold/ace + hidden dev time) [recalled])
- **Titanfall 2 Gauntlet time spread**: first runs about 60-90 s, top dev leaderboard time about 33-34 s, world records
  about 11-12 s: novice to dev ratio about 2-3x ([recalled, approximate])
- **Neon White level length**: most levels 15-60 s, many under 30 s; restart is one key and effectively instant (target
  < 0.5 s for us) ([recalled])
- **Arena footprint for 6-12 enemies**: 55-70 m across (about 3000-4500 m^2, 300-500 m^2 per active enemy); crossing
  time 7-8 s running, 4-5 s slide-hopping; central atrium 30-40 m wide and 12-16 m tall (derived; starting values)
- **Arena loop and exits**: perimeter loop 180-220 m (15-25 s lap); every room >= 3 exits on >= 2 heights; at least 2
  routes at different heights between any two zones; zero dead ends (derived from Quake duel map structure [recalled])
- **Arena cover and sightlines**: cover clusters 8-12 m apart (about 1 s of running); longest sightline 50-60 m, broken
  every 25-30 m; enemy spawn points >= 20 m from the player and out of line of sight (derived; starting values)
- **Pickup triangle**: 3 major pickups 25-35 m apart (3-4 s travel), on different height tiers, not mutually visible;
  respawn 25-35 s (Q3 timers [read]; spacing derived)
- **Skyline silhouette ratios**: one primary landmark 2.5-3x taller than the next mass (e.g. 90-120 m spire vs 30-40 m
  structures); 2-3 secondary landmarks, one per quadrant; asymmetrical top; visible from >= 80% of playable space; gaps
  between masses at least as wide as the masses (derived from Disney weenie / big-medium-small composition [recalled])
- **Color budget**: 3 value bands (ground mid-dark, walls light, sky brightest at horizon); <= 10% of screen saturated;
  1 hue per affordance (wall-run panel, grapple anchor, mantle edge, hazard) and 1 hue reserved for enemies only
  (derived from Mirror's Edge runner vision + TF2 illustrative rendering [recalled])

## Must-haves

- Fixed traversal metric sheet enforced by the level builder: step 0.45 m, hop 1.0 m, mantle 1.2-2.4 m, wall-kick 2.7-5
  m, grapple > 5 m; gaps 4 / 7 / 10 m for safe / fast / expert; no geometry in the ambiguous bands.
- One braided time-trial course of 450-550 m with three tiers that share start, finish and every checkpoint gate,
  diverging and remerging every 8-12 s, where a failed fast or expert move drops you to the tier below instead of
  killing the run.
- The safe line must be completable with run + jump + mantle only and be visible at all times; the fast line needs
  wall-run and slide chains; the expert line needs grapple slingshots or speed-gated gaps (14+ m/s) and should not be
  obvious on the first run.
- Wall-run surfaces are large flat panels 8-12 m long and >= 3.5 m tall, parallel to travel, in a single reserved color;
  grapple anchors are emissive in a second reserved color; mantle edges have a light edge strip. Nothing else in the
  world uses those colors.
- Instant restart (one key, < 0.5 s), ghost of personal best, per-gate split delta (+/- seconds, green/red), and a medal
  ladder (Bronze, Silver, Gold, Ace, hidden Dev time) with thresholds computed from bot runs on each tier.
- Ghost and hint gating: first show the next medal and own-best ghost; after Gold show a dev/bot ghost on the fast line;
  after Ace reveal the expert-line ghost. Never open with an unreachable time.
- Arena built as a loop-of-loops: central atrium 30-40 m wide with floors at 0 / +4 / +8 m, perimeter loop of about 200
  m, every room with >= 3 exits on >= 2 heights, no dead ends, jump pads or grapple anchors for every vertical change,
  plus ramps for the safe option.
- Enemy flank support in geometry: at least two routes at different heights between any two zones, cover every 8-12 m,
  spawn ports >= 20 m from the player and out of sight, sightlines capped at 50-60 m.
- Three major pickups in a triangle 25-35 m apart on different tiers so the arena keeps pulling the player around the
  loop (movement as defense).
- A single dominant landmark (the weenie) 2.5-3x taller than everything else, asymmetric so it gives heading, visible
  from >= 80% of the map, with the time-trial finish at or under it; 2-3 distinct secondary landmarks, one per quadrant.
- Look-ahead guarantee: any object the player must react to is visible >= 1.5 s ahead at the speed of the tier that uses
  it (24 m at 16 m/s); bends on speed lines have >= 8-10 m radius or an assist surface.
- Slide ramps (15-25 degrees, 12-20 m) placed before the key gaps and wall-runs so that carrying speed is taught by the
  terrain, and so a bot can measure 'speed kept through the route' per sector.
- Build the level out of tested action blocks (one mechanic idea each, validated by a bot that must clear it at the
  intended speed), then assemble; keep the block tests as regression checks on the metrics.

## Pitfalls

- Heights and gaps in ambiguous bands (1.05-1.2 m, 2.4-2.7 m, a 5.5 m gap at run speed): the player cannot tell whether
  a move works, which reads as unfair rather than hard.
- Route tiers that fork far apart and never remerge: a failed expert attempt becomes a full restart, and the player
  never sees the faster line being run by the ghost.
- Shortcuts that save under about 1.5 s or cost more than about 4 s on failure: not worth learning; each skip should be
  worth 1.5-4 s.
- Corridors under 3 m wide, ceilings under 3.6 m or 90-degree corners with no assist surface on a speed line: they kill
  slide-hop momentum and make the game feel sticky.
- Wall-run panels shorter than 5 m, angled against travel, or textured like ordinary walls: players will not trust or
  even notice them (Respawn's own early finding).
- Using the traversal accent colors for decoration, or using the enemy hue anywhere in the environment: destroys the
  color language in one stroke.
- A skyline of many equal-height towers or a symmetric landmark: no orientation; you cannot tell which way you are
  facing after a grapple swing.
- Dead ends and single-exit rooms in the arena: enemies cannot flank, the player gets cornered, and movement stops being
  the answer.
- Flat arenas: without 4 m tiers and vertical connectors the wall-run, mantle and grapple have nothing to do in combat.
- Medal times set by hand or by the designer's own best: they end up too easy or impossible (Neon White's team reported
  this problem); derive them from bot runs per tier.
- Showing global-best or dev-best ghosts before the player has a clean run: discouraging; gate them.
- Slow restart, unskippable countdowns or a results screen between attempts: every extra second per retry multiplies
  across hundreds of retries.
- Grapple anchors placed at max range or directly overhead: at-range anchors miss by a hair, overhead anchors give no
  forward swing; keep them at 50-80% of range and ahead-and-above.
- Copying Mirror's Edge red-on-white or the Gauntlet layout literally: the brief requires an original world; borrow the
  rule (one reserved hue, braided tiers), not the look.
- Numbers marked 'derived' here assume a Q3-like jump (6.9 m/s up, 20 m/s^2 gravity, 0.675 s airtime); if the movement
  team picks different jump or gravity values, recompute gap and ledge metrics from the actual arc before blocking out.

## Sources

- [read] id-Software/Quake-III-Arena code/game/bg_pmove.c (pm_friction, pm_accelerate, pm_airaccelerate, pm_stopspeed,
  duck scale) https://raw.githubusercontent.com/id-Software/Quake-III-Arena/master/code/game/bg_pmove.c
- [read] id-Software/Quake-III-Arena code/game/bg_public.h (DEFAULT_GRAVITY 800, MINS_Z -24, DEFAULT_VIEWHEIGHT 26)
  https://raw.githubusercontent.com/id-Software/Quake-III-Arena/master/code/game/bg_public.h
- [read] id-Software/Quake-III-Arena code/game/g_items.c (RESPAWN_* timers) and g_main.c (g_speed 320, g_gravity 800,
  g_knockback 1000)
- [recalled] Quake III bg_local.h: JUMP_VELOCITY 270, STEPSIZE 18, MIN_WALK_NORMAL 0.7 (file not fetched in this
  session)
- [read: search-result summary only] Christopher Dionne (Respawn), 'Designing Unforgettable Titanfall Single Player
  Levels with Action Blocks', GDC 2018; coverage at
  https://80.lv/articles/gdc18-designing-titanfall-levels-with-action-blocks and
  https://gamedeveloper.com/design/understanding-i-titanfall-2-i-s-action-block-level-prototyping-process
- [read: search-result summary only] Game Developer, 'Designer interview: getting Titanfall's controls just right'
  https://www.gamedeveloper.com/design/designer-interview-getting-i-titanfall-i-s-controls-just-right (wall-run trust
  solved through level design)
- [read: search-result summary only] Game Developer, 'Neon White and designing for player creativity'
  https://www.gamedeveloper.com/business/-neon-white-and-designing-for-player-creativity
- [read: search-result summary only] Game Informer, 'How a Neon White level is made'
  https://gameinformer.com/feature/2022/11/25/how-a-neon-white-level-is-made (shortcut ideally unseen on first run;
  levels assembled from encounters)
- [read: search-result summary only] TheGamer, Neon White devs on fair medal times
  https://www.thegamer.com/neon-white-devs-fair-medal-times/ and Vice, 'Neon White's developers being too good at their
  own game caused real problems'
  https://www.vice.com/en/article/neon-whites-developers-being-too-good-at-their-own-game-caused-real-problems
- [recalled] Titanfall 2 'The Pilot's Gauntlet': dev leaderboard, ghost demonstration run, top-3 achievement, route
  tiers; time figures approximate
- [recalled] Neon White medal ladder (Bronze/Silver/Gold/Ace + hidden dev times) and Insight unlocks (own ghost,
  shortcut hint, global leaderboard)
- [recalled] Mirror's Edge (DICE) 'runner vision' color language
- [recalled] Quake III / QuakeWorld duel map conventions (Aerowalk, Blood Run, q3dm6 style: loops, item triangle,
  atrium + corridors)
- [recalled] Jaime Griesemer (Bungie), Halo '30 seconds of fun' and his later clarification about varying the context
- [recalled] Scott Rogers, 'Everything I Learned About Level Design I Learned from Disneyland', GDC 2009 (Walt Disney's
  'weenie')
- [recalled] id Software, 'Embracing Push Forward Combat in DOOM', GDC 2018, and id's description of arenas as skate
  parks
- [recalled] Mitchell, Francke, Eng (Valve), 'Illustrative Rendering in Team Fortress 2', NPAR 2007
- Note: all values labeled 'derived' are this brief's own arithmetic from the stated player speeds and a Q3-like jump
  arc, not figures published by any studio; no Titanfall wall-run geometry metrics were found in any source.

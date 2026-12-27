# Surfing and skiing: what makes them work

Two ways to go fast in a shooter without running. **Surfing** (Counter-Strike) rides ramps too steep to stand on.
**Skiing** (the Tribes games) turns hills into speed and uses a jetpack to buy the height back. This note says how each
works, what players argue about, why beginners quit, and what a game could be built from.

How far to trust a line:

- **[S]** read in the source itself. That is four places: Valve's SDK, ReGameDLL, Momentum Mod's documentation, and
  RNGFix's technical notes.
- **[Q]** seen only as an excerpt in search results. This machine could not open the page, so open the link before you
  lean on it. **All of the Tribes section and all the beginners' guides are this.**
- **[D]** worked out here from the rules, and checked by a test where one is named.
- **[T]** tuned here by hand or with the bot. No source.

The published engine code was read for its rules and constants. The prototype's code is written from this note.

## 1. Surfing

### The five rules

Units are engine units. A player is 72 tall and runs at 250 a second.

1. **In the air you can only push 30 units a second, and only along the way you push.** Every tick the engine asks how
   fast you already move _along your keys' direction_. If that is under 30, it adds speed up to 30, no more than
   `air acceleration × run speed × tick length`. It never asks how fast you move in total. **[S]** [Source SDK 2013
   `gamemovement.cpp`][sdk], [ReGameDLL `pm_shared.cpp`][regame]; also **[Q]** [QuakeWorld air physics][qw]
2. **So speed is free if you push sideways.** Push at a right angle to your path and the check reads 0, every tick, at
   any speed. The most one tick can give is 30² = 900 on the _square_ of your speed, so 128 ticks a second give up to
   twice what 64 do. **[D]** To gain at all, the push must be more than `acos(30 / speed)` away from your path: 83° at
   250, over 88° at 1,000. **[S]** [Momentum Mod: bunny hopping][mm-bhop]
3. **W stops you surfing.** Forward points along your path, where you already move faster than 30, so it adds nothing.
   Worse, W with A turns the push from sideways to diagonal, and the push into the ramp is lost. **[D]** (test:
   "forward")
4. **A slope over about 45.6° is not ground.** The engine stands you only on surfaces whose normal points up by 0.7 or
   more. On anything steeper there is no friction, and you slide. **[S]** [Momentum Mod: surf][mm-surf]
5. **Hitting a ramp costs only the speed that went into it.** The part of your velocity into the face is removed, the
   part along it stays. Gravity pulls you down the face, your sideways push holds you up on it, and what gravity adds
   along a ramp that descends is yours. **[S]** [sdk], [mm-surf]

What the player does: hold the key toward the ridge (A if the ramp is on your left), look along the ramp, never touch W.
Turn the view a little toward the ridge to climb and pay in speed; turn away to dive and gain. **[S]** [mm-surf]

### What really differs between the games

| Game       | What a player feels                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------- |
| **1.6**    | Physics runs once per drawn frame, so your frame rate is part of your skill                       |
| **Source** | A fixed tick (66 a second), the same for everyone, and seams that sometimes stop you dead         |
| **CS:GO**  | 64 ticks, or 128 on community servers. The stock air setting cannot hold a ramp: servers raise it |
| **CS2**    | 64 ticks with inputs timed between them. Ramp bugs went from rare to common, then were patched    |

#### Counter-Strike 1.6

- Each frame's length is cut to a whole number of milliseconds. 100 frames a second is exactly 10 ms. 144 is 6.94 ms,
  cut to 6, so the game runs at 86% speed. **[S]** for the cut ([regame] steps by `msec × 0.001`), **[Q]** for the frame
  rates ([halflife issue 37][hl37], [SourceRuns: FPS effects][fps]), **[D]** for 86%
- The old cap was 100 frames a second, 72 before that. **[Q]** [`fps_max`][fpsmax]
- Hopping above 1.2 × run speed cuts you to 0.8 of that, 300 to 240. After a jump you walk slower and jump lower for 1.3
  s. Neither touches you on a ramp. **[S]** [regame], [Momentum Mod: climb][mm-climb]
- Surf servers commonly ran air acceleration 100. The stock value is 10. **[Q]** [forum][16forum]
- No source found describes a ramp bug in 1.6, so its preset leaves that switch off.

#### Source, CS:GO and CS2

- Stock air acceleration is 10, or 12 in CS:GO. 150 is the usual surf value, and 400 to 1,000 on casual servers. **[S]**
  [`movevars_shared.cpp`][movevars] for 10, **[Q]** for the rest ([server guide][srv])
- Speed is capped at 3,500 **per axis**, so a diagonal can go faster than a straight line. **[S]** [movevars]
- **The quarter push.** While you rise through the air slowly enough, Source divides your air push by four. 1.6 does
  not. **[S]** [sdk], and **[Q]** [zer0k-z's note][z-friction], which works out a gain of 11.7 in place of 30 at 64
  ticks and 12. The core here gives the same 11.7. Looking along a level ramp at the stock setting for 2 s, you climb 14
  units with it and 35 without. Raising the setting to 150 hides it: a quarter of a lot is still over the 30 limit.
  **[D]** (tests: "quarter push")
- **Ramp bug.** At a seam between two ramp pieces the collision test can answer with a wall that is not there, and you
  stop. Rare in Source and CS:GO, common in CS2 until patches on 29 July and 4 November 2025. **[Q]** [zer0k-z][z-ramp],
  [July patch][cs2jul], [November patch][cs2nov], [community fix][cs2fix]
- **Landing luck.** The engine calls you grounded within 2 units of the floor. If a tick ends there before you touch a
  downhill slope, your fall is thrown away in place of becoming speed. Higher tick rates make it more likely. **[S]**
  [RNGFix, technical notes][rngfix]
- **Edge bug.** Clip the last sliver of a ledge and slide off within the same tick: you never landed, so there is no
  damage and your fall is zeroed. **[Q]** [SourceRuns][edgebug]

### What the community built around it

- **Tiers.** Maps are graded by difficulty, commonly 1 to 6 or more. Momentum Mod uses ten. **[S]** [mm-surf], **[Q]**
  [wiki][surfwiki]
- **Staged or linear.** A staged map puts you back at the start of the stage when you fall. A linear one is a single run
  with checkpoints that only compare times. Each stage has its own leaderboard. **[S]** [Momentum Mod: zones][mm-zones]
- **Bonuses** are short extra routes on the same map with their own times. **[S]** [mm-zones]
- **Timers start when you leave the start zone.** Records keep their replays, and you can race one as a ghost, a habit
  inherited from Quake 3's DeFRaG. **[S]** [mm-bhop], **[Q]** [Momentum Mod releases][mm-rel]
- Charles "Mariowned" Joyce is credited with the first surf map. **[Q]** [Wikipedia][wiki]

### Why beginners quit

Every guide lists the same three mistakes: **holding W, jerking the mouse, and looking at the ramp instead of along
it**. They then ask for hours of falling. **[Q]** [Dignitas][g1], [Prima][g2], [PC Gamer][g3], [csdb.gg][g4]

Three things make those hours worse than they need to be **[D]**:

- The rule is backward. W is the key for "go" in every other game, and here it is the one that fails.
- A fall says nothing. You see the void, not which of the three mistakes it was.
- The reset is long. A fall on the first ramp of a server map costs a teleport and a run-up for one second of practice.

Existing games mostly teach by easy maps, not by feedback. Guides send people to tier 1 maps, and [SurfsUp][surfsup], a
free standalone surf game, is well reviewed. **I found no description of a tutorial in either Momentum Mod or SurfsUp**,
which is not proof that there is none. **[Q]**

What the prototype does about it: a pad shows the keys you hold, W in the air says "Let go of W", and the first course
says "too high", "too low" or "hold A" while you make the mistake, and again when you fall. Arrowheads lie on the line a
good run takes, each ramp adds one idea, and a fall puts you back on the same ramp already moving.

## 2. Skiing: Tribes: Ascend and its family

### The rules

1. **Hold a key and friction goes away.** You keep all your speed on contact, so a downhill turns height into speed and
   an uphill turns it back. **[Q]** [Tribes wiki: skiing][t-ski], [Giant Bomb][t-gb]
2. **The jetpack buys height with energy, which refills while it is off.** The rhythm is ski down, jet up the far side,
   let go over the crest, and coast. **[Q]** [beginner's guide][t-guide], [StrategyWiki][t-strat]
3. **Where you land matters most.** Come down on a slope that falls away and the fall becomes speed. Come down on one
   that faces you and the hill takes it. **[Q]** [t-ski], [PC Gamer review][t-review]. It is rule 5 of surfing again: a
   surface removes only what goes into it.
4. **You steer weakly on the ground,** well at low speed and hardly at all at high speed, so a line is chosen a hill
   ahead. **[Q]** [t-ski]
5. **Momentum goes into everything.** A jump keeps it. A disc inherits some of the thrower's, and a disc at your own
   feet throws you, at a price in health. **[Q]** [disc launcher][t-disc]. How much is inherited is given as half in a
   forum post only.

### How the older games differ

| Game                    | Skiing                                                                         |
| ----------------------- | ------------------------------------------------------------------------------ |
| Starsiege: Tribes, 1998 | A bug players found: jump at every touch of the ground. Scripts did it for you |
| Tribes 2, 2001          | Hold jump. The base game keeps some friction, and the Classic mod removes it   |
| Vengeance, 2004         | Skiing gets its own key                                                        |
| Ascend, 2012            | One key skis, one jets. Classes differ in speed and energy                     |

**[Q]** [history of skiing][t-hist], [Tribes 2 wiki][t2], [t-ski], [PC Gamer on learning it][t-learn]

### Why it is hard to learn

- Two resources (speed and energy) and a line two hills ahead, all at once.
- The mistake and its cost are seconds apart. A bad landing is felt on the next climb.
- PC Gamer's review asked for a tutorial with moment-to-moment feedback. **[Q]** [t-review] The studio's claim that
  people get the hang of it in minutes is a studio's claim. **[Q]** [GamesRadar][t-hands]

### What the land has to look like

Long smooth slopes with no flat floors and no steps; crests far enough apart that one tank of energy reaches the next; a
far side as gentle as the near one, so that there is somewhere to land. Tribes 2 smoothed its terrain for this. **[Q]**
for the smoothing ([t-hist]), **[D]** for the rest. Our hills are 2,700 units crest to crest and about 580 deep **[T]**.

No source gave numbers for Ascend's top speed, energy or thrust that I would trust. **Every ski number here is tuned.**

## 3. Which is the better base for a game?

|                     | Surf                                                    | Ski                                                        |
| ------------------- | ------------------------------------------------------- | ---------------------------------------------------------- |
| What it asks        | A steady hand, every tick. Fine control                 | A plan. Two timings a hill                                 |
| A mistake costs     | The run                                                 | Some speed                                                 |
| First minute        | Falling, unless helped                                  | Moving, badly                                              |
| Ceiling             | Very high and proven: 20 years of maps                  | High in routes, lower in the hand                          |
| How to teach it     | One ramp, instant retry, say which mistake it was       | Color the slopes to land on; show the coast's arc          |
| Difficulty settings | Ramp width, gravity, slope, assist, checkpoints         | Energy, hill size, gate width, landing forgiveness         |
| Bots                | Must steer as finely as a person                        | One late question a hill. Easy to write and to vary        |
| Phone               | Hard: a thumb must do what a mouse does                 | Fair: steer with one thumb, one button each to ski and jet |
| Combat              | Poor: your view is your steering                        | Good: your view is mostly free, and discs fit              |
| Building courses    | Every ramp placed by hand, or from a drawn line as here | Any smooth terrain, generated too                          |

**Could one game hold both? Yes, and cheaply.** They share the clip, the air push, the clock, the replay, the ghost and
the bot's limits; here skiing is 200 lines on the same core. The honest difficulty is not code but teaching: in surf the
view steers and W is wrong, in ski the view is free. A game that mixes them should do it in **space, not in buttons**:
hills that end in ramps, with one key that means "no friction". Ski is the way in and surf is the ceiling.

## 4. What the bot says about the numbers

The bot sends only a view angle and keys, late and with error (its limits are in `src/core/bot.ts`, all **[T]**). It
ranks settings against each other. It is not a forecast for people. The tables are in the [README](../README.md); these
are the results that say something about the research. Falls per run on Long Water, regular bot, 200 runs each:

| Change                                       | Falls per run |
| -------------------------------------------- | ------------- |
| Source preset as it is (air 150, 66.7 ticks) | 5.4           |
| No quarter push, air still 150               | 5.1           |
| Air 1,000                                    | 5.3           |
| Air 50                                       | 5.1           |
| Air 25                                       | 7.4           |
| Air 10                                       | 12.1          |
| Air 12 at 64 ticks (stock CS:GO)             | 12.1          |
| The same without the quarter push            | 7.8           |

- **Air acceleration is a switch, not a dial.** Above about 50 it makes no difference to the bot, because the 30-unit
  limit is reached anyway. Arguments over 150 against 1,000 are about feel at the edges.
- **The quarter push is most of why stock CS:GO surfs so badly.** Taking it out closes about two thirds of the gap to a
  surf server. At surf settings it barely matters.
- **The frame rate in 1.6 changes how it feels more than whether you finish.** From 60 to 250 frames a second the
  regular bot falls 5.6 to 6.5 times a run, in no order.
- **Ramp bugs, edge bugs and landing luck cost little here,** but the odds of a ramp bug are mine (section 5).

## 5. Every number, and where it came from

| Number                                    | 1.6    | Source     | Easy       | From                                      |
| ----------------------------------------- | ------ | ---------- | ---------- | ----------------------------------------- |
| Air speed limit                           | 30     | 30         | 30         | **[S]** [sdk], [regame]                   |
| Air acceleration                          | 100    | 150        | 400        | **[Q]** servers; easy **[T]**             |
| Gravity                                   | 800    | 800        | 640        | **[S]** [movevars]; easy **[T]**          |
| Steps a second                            | 100    | 66.7       | 128        | **[Q]**; easy **[T]**                     |
| Steepest ground, as normal's upward part  | 0.7    | 0.7        | 0.7        | **[S]** [mm-surf], [regame]               |
| Friction                                  | 4      | 4          | 4          | **[S]** [movevars]                        |
| Jump                                      | 268.3  | 268.3      | 268.3      | **[S]** [sdk], [regame] (45 units high)   |
| Not on the ground when rising faster than | 180    | 140        | 140        | **[S]** [regame], [rngfix]                |
| Speed cap per axis                        | 2,000  | 3,500      | 3,500      | Source **[S]** [movevars]; 1.6 unverified |
| Run speed                                 | 250    | 250        | 250        | Common value with a knife, unverified     |
| Ground acceleration, stop speed           | 5, 75  | 5, 75      | 5, 75      | Recalled, unverified. Off the ramps only  |
| Hop cut, jump fatigue                     | yes    | no         | no         | **[S]** [regame]                          |
| Ramp width, slope                         | ×1, 0° | ×1, 0°     | ×1.35, −3° | **[T]**                                   |
| Strafe assist                             | 0      | 0          | 0.6        | **[T]**, my own invention                 |
| Ramp bug, chance per tick at a seam       | off    | 1 in 1,500 | off        | **[T]**                                   |
| Everything about skis and the jetpack     |        |            |            | **[T]**                                   |

Three simplifications to know about:

- **The ramp bug is acted, not grown.** In the real engines it falls out of rounding in the collision code. Here a
  seeded die at each seam does the same thing to you. The symptom is right and the frequency is a guess.
- **The player is an upright cylinder,** 32 wide and 72 tall, where the engines use a box. A box touches a ramp turned
  45° to the world a little earlier. Nobody has to learn which way the map faces.
- **No crouching**, so no tricks that need it.

## 6. What could not be read

`docs.momentum-mod.org`, `kz-rush.ru`, `gist.githubusercontent.com` and `www.jwchong.com` are closed to this machine.
Momentum Mod's pages were read from [their repository][mm-repo] instead. The other game sites and magazines were outside
this machine's network as well, seen only in search results, and are marked **[Q]**.

[sdk]: https://github.com/ValveSoftware/source-sdk-2013/blob/master/src/game/shared/gamemovement.cpp
[movevars]: https://github.com/ValveSoftware/source-sdk-2013/blob/master/src/game/shared/movevars_shared.cpp
[regame]: https://github.com/rehlds/ReGameDLL_CS/blob/master/regamedll/pm_shared/pm_shared.cpp
[qw]: https://quakeworld.nu/wiki/QW_physics_air
[mm-surf]: https://docs.momentum-mod.org/guide/gamemodes/surf/
[mm-bhop]: https://docs.momentum-mod.org/guide/gamemodes/bhop/
[mm-climb]: https://docs.momentum-mod.org/guide/gamemodes/climb/
[mm-zones]: https://docs.momentum-mod.org/guide/map_submission/map_zoning/
[mm-rel]: https://github.com/momentum-mod/game/releases
[mm-repo]: https://github.com/momentum-mod/docs
[hl37]: https://github.com/ValveSoftware/halflife/issues/37
[fps]: https://wiki.sourceruns.org/FPS-Effects.html
[fpsmax]: https://developer.valvesoftware.com/wiki/Fps_max
[16forum]: https://steamcommunity.com/app/10/discussions/0/3780246026247751010
[srv]: https://help.freakhosting.com/games/counter-strike-source/setting-up-a-surf-server
[z-friction]: https://gist.github.com/zer0k-z/808bc8bfc494e0bbb5a423c2b1ca6685
[z-ramp]: https://gist.github.com/zer0k-z/2eb0c230c8f2c62b5c46d36353cf8d8d
[cs2jul]: https://www.pcgamesn.com/counter-strike-2/surf-fix
[cs2nov]: https://www.hotspawn.com/counter-strike/news/new-cs2-update-fixes-surf-and-adds-trueview-demo-playback
[cs2fix]: https://github.com/rcnoob/CS2Fixes-RampbugFix
[rngfix]: https://github.com/jason-e/rngfix/blob/master/tech.md
[edgebug]: https://wiki.sourceruns.org/Edgebug.html
[surfwiki]: https://counterstrikewiki.com/Surfing
[wiki]: https://en.wikipedia.org/wiki/Counter-Strike_surfing
[g1]: https://dignitas.gg/articles/cs2-ultimate-surfing-guide-for-beginners
[g2]: https://primagames.com/tips/how-to-surf-in-cs2
[g3]: https://www.pcgamer.com/how-to-surf-csgo-maps-servers/
[g4]: https://csdb.gg/guides/how-to-surf-cs2/
[surfsup]: https://store.steampowered.com/app/3454830/
[t-ski]: https://tribes.fandom.com/wiki/Skiing
[t-gb]: https://www.giantbomb.com/skiing/92-17/
[t-guide]: https://tribes.fandom.com/wiki/Beginner%27s_Guide
[t-strat]: https://strategywiki.org/wiki/Tribes:_Ascend/Gameplay
[t-review]: https://www.pcgamer.com/tribes-ascend-review-2/
[t-learn]: https://www.pcgamer.com/great-moments-in-pc-gaming-learning-to-ski-in-tribes
[t-disc]: https://tribes.fandom.com/wiki/Spinfusor
[t-hist]: http://tribespapers.blogspot.com/2013/09/movement-skiing.html
[t2]: https://wiki.tribesdepot.com/wiki/Tribes_2/Ski
[t-hands]: https://www.gamesradar.com/tribes-ascend-hands-on-preview/

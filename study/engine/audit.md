# What got written again

Seven games have a frame driver, input, their own camera, sound, persistence of some sort and a way to trade detail for
time. The interesting duplicates are much smaller than those nouns. All seven need audio to survive the first gesture. A
wave normal, a shooting sight and a camera that keeps a pet above a dialog have little in common.

## Sources checked on December 27, 2026

GitHub selection allows only eddieland/cutaway. No direct clones of the seven game repositories. All seven **current
sources were read** from the owner's [snapshot][sources] in Cutaway, extracted separately with git archive. This
supersedes the prototype comparison in dbfb734. Nothing merged. IDs below are from [HEADS][heads], with the eighth row
pinned to the fetched base. Follow the links to read by line. Paths below omit .ts (.js in Tidewall). Tools, scripts and
docs start at project root. Numbers are line locations, not totals for whole files.

[sources]: https://github.com/eddieland/cutaway/tree/448d3902f38c4c388823168f7e502ecbeb70e4c9
[heads]: https://github.com/eddieland/cutaway/blob/448d3902f38c4c388823168f7e502ecbeb70e4c9/HEADS

| Game         | Revision                                                                                            | Base for citations                       |
| ------------ | --------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| breaker      | [ee1300ff](https://github.com/eddieland/breaker/tree/ee1300ff0b84fbb38ca881c53a6e5737ed5a18ba)      | src                                      |
| airstrafe    | [95a72d7e](https://github.com/eddieland/airstrafe/tree/95a72d7ed23a7c535af380b4256333cbad37516a)    | src                                      |
| ferrowind    | [42752ea0](https://github.com/eddieland/ferrowind/tree/42752ea029b2b6542fffb95704d1e1d1ee3f51bb)    | src/game                                 |
| tidewall     | [16d67686](https://github.com/eddieland/tidewall/tree/16d67686f481e00af41b41ae828d277f1cbd7797)     | src                                      |
| realgameplay | [34d1435e](https://github.com/eddieland/realgameplay/tree/34d1435e9827324a582ed7c0cc0f1e44537cf935) | src                                      |
| onomancy     | [c0f49f07](https://github.com/eddieland/onomancy/tree/c0f49f072afa730f28d9dfd6b8cff5bd9655a592)     | src                                      |
| brasswake    | [b6087050](https://github.com/eddieland/brasswake/tree/b60870504173cf3b021a57cb22b9baed77cdd1a8)    | src                                      |
| cutaway      | [3bac82fd](https://github.com/eddieland/cutaway/tree/3bac82fd7fe520be61f3d400ed5724dfd1c4e3f2)      | packages (omit /src/ after package name) |

## Riders and shooters

In Breaker and Airstrafe, bare names refer to app/. These share more than a control scheme. Compare the duplicated clock
debt with the very different ways a phone returns to play.

| Part               | Breaker                                                                                  | Airstrafe                                                            | Ferrowind                                                                  | Tidewall                                                           |
| ------------------ | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Loop and clock     | main 218–249,509–522, core/rider 23, 120 Hz with 100 ms cap                              | main 703–727,1613–1624 debt + interpolation                          | main 330–379,383–454 fixed ticks, hit stop, refresh snapping               | main 258–281 real and scaled time, fixed capture                   |
| Pause              | main 182–188,469–489 lock and blur, phone 178–182 hidden                                 | main 925–944,1037–1043,1474–1485,1602–1606 interruption and count-in | main 203–226,498–501 clear, release, rebase                                | ui/hud 928–946 owns time scale                                     |
| Touch, mouse, keys | main 197–208,317–332,461–489, phone 48–111 taps, motion 67–105 sensor. No touch steering | touch 64–126 thumb IDs, main 949–952,1519–1600 mouse and key edges   | input 116–145,201–259,378–462,608,697 raw mouse, keys, pad. No touch stick | core/input 38,172–220 mouse/keys, ui/touch 301–324 cancel and hide |
| Camera             | main 304–315,383–424 tilt window and wall normal                                         | scene 407–411, body 99–122 lean and landing                          | render/camera 41–108,573–610 analytical springs                            | game/player 538–544 eye, roll, FOV                                 |
| Sound              | sound 9–22,97–186 filtered noise and impacts                                             | sound 62–79,120–148 wind, panner, suspend                            | audio/audio 96–130,310–363 gesture and envelopes                           | audio/audio 156–187 fallback context and resume                    |
| Save               | main 28–30,57–70,342–349 separate ghost by controls                                      | store 5–38,68–93,167–184 tapes, touch and leaderboard                | settings 55–107 sanitize, read, write                                      | ui/touch-settings 16–40 prefs, core/report 35–44 crash memory      |
| Weak devices       | main 112,452–458,515–516 light mesh and governor                                         | pace 16–52, scene 373–376,395–401 compare resolutions                | render/renderer 292–323,425–458 formats, samples, ratio                    | core/tiers 230,337 onward adapter + dynamic scale                  |
| Loading            | begin 20–39,43–128 blank retry, textures 62–106 generated water                          | main 84,1004–1013 renderer and asynchronous rivals                   | main 96–140,516–529 boot error reaches tool                                | main 65–95,164–184 staged prepare, core/resume 23–59 stalled boot  |
| Menus and panels   | hud 19–93, phone 48–111                                                                  | pause 17–47 focus and countdown, main 1053                           | hud/menu 26,549 DOM and focus                                              | ui/hud 319,928, ui/touch-settings 28–40                            |
| Collision          | core/rider 150–184,296–311 vs core/wave 388 nearest segment                              | core/world 63 swept hull                                             | ../sim/collide 369, ../sim/sweep 132–147 swept box and ray                 | world/colliders 19–49,114,207 grid, ray and overlap                |
| Animation          | scene 240–273,320–335 spray and deck                                                     | body 113–122 landing and lean                                        | render/viewmodel 1367, render/camera 431–448 weapon and landing            | game/enemies 1012–1047,1224 drone parts hold pose                  |
| Seeds              | scene 126, textures 63 isolated streams                                                  | core/math 71, sound 129 noise, store 184 ladder                      | ../sim/math 160–174, ../sim/world.test 41–58 per world                     | core/rng 4–29 string, numeric, spatial                             |
| Test pictures      | main 491–508 advance, tools/along 83, tools/ride 182                                     | tools/phone 112, tools/pause 372, tools/shots 79                     | main 456–484 tick hook, tools/capture 226 PNG                              | tools/capture.mjs 198–216 two variance tests                       |

## Games with very different clocks, plus the lab

Realgameplay examples follow Gates through its shared shell. Onomancy's ranch shows a discrete action simulation.
Brasswake examples follow Bellwick except where labeled.

| Part               | Realgameplay                                                                 | Onomancy                                                                                                  | Brasswake                                                       | Cutaway                                                                |
| ------------------ | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Loop and clock     | kit/stage 231–260, games/gates/game 181–190 fixed inside story time          | stage/look/stage 70–75,97–115 visual dt capped at 50 ms                                                   | clock 1–22, main 307–319 capped game time                       | core/clock 5–58, kit/mount 475–535 bounded steps                       |
| Pause              | shell/play 21–29,72–92 independent reasons, games/gates/game 233–241         | ranch/panel 103–117 awaits answers, stage/look/stage 97–114 keeps drawing, no global gameplay pause found | main 92–95,307–314 hidden, combat/play 411–418 guide            | kit/mount 377–382,527–535,784–793 single step, tab reset               |
| Touch, mouse, keys | games/gates/game 118–155 captured drag or arrows/AD                          | ranch/place 929–974 pat, orbit, pinch, ranch/panel 135–140 keyboard focus                                 | input 94–116,123–239 tap, hold, pinch, wheel, keys              | shell/input 66–168,187–237,264–305 pointer IDs, keys, stick            |
| Camera             | kit/camera 19–37 shot presets and rig                                        | ranch/place 811–831 jolt and UI offset                                                                    | main 115–142,335 orbit with clearance                           | gfx/rigs 16,101 orbit and walk                                         |
| Sound              | games/sfx 43–97 named voices and repeat guard                                | stage/audio/audio 207–259,297 unlock and reconnect                                                        | sound/output 64–101,119–140 worklet, queue, captions            | No sound in mount                                                      |
| Save               | shell/saved 8–36 slug store, checked progress                                | ranch/storage 37–76 quota, recovery and cross-tab, portal/save 121–175 schema                             | sound/output 13–25,104–110 levels                               | apps/lab/src/pass 183–193 device report only                           |
| Weak devices       | kit/quality 12–66 DPR and shadows, restores if no benefit                    | stage/look/stage 59,99–114 sustained cost, skips stalls                                                   | quality 1–42 late-frame share and manual                        | core/governor 8–68 backoff, kit/mount 233–240                          |
| Loading            | shell/play 151–170 import, ready, retry                                      | ranch/main 19–35,64–65 content, fallback and stage readiness                                              | main 43–65 synchronous world and uploads                        | gfx/kit-assets 53–65,103–159 checked, abortable load                   |
| Menus and panels   | shell/play 66–94, shell/endcard 76–92                                        | ranch/panel 92–140 live region and focus                                                                  | hud 66–95,348,430 map and drawer                                | shell/panel 65–85,139–266 typed controls                               |
| Collision          | games/gates/sim 267–292 lane hits                                            | ranch/place 465–486 radius detours, no rigid bodies                                                       | land 56,108,164–181 blocked grid                                | sim/siege 337–408 cell hits                                            |
| Animation          | kit/pose 51–61, kit/actor 39 pose mixing                                     | stage/creature/acting 56–118, touch 14 pat layer                                                          | motion 73–86, main 217–244 rigs                                 | gfx/crowd 39,118, gfx/crowd.tsl 67 baked poses                         |
| Seeds              | games/rng 5–16 shuffle                                                       | sim/rng 13–24 explicit state, ranch/storage 136                                                           | mesh 5, life 135 seeded residents                               | core/rng 16–27 named forks                                             |
| Test pictures      | games/gates/game 217–227 step, scripts/capture 194, scripts/kit 158 fallback | tools/shot 81, stage/look/stage 89–97 still mode                                                          | docs/RESULTS.md 41 records sizes, no capture runner in snapshot | tools/capture/src/capture 254–262,472–514 warnings, counters, contrast |

## Which to borrow

| Part      | Best fit here                         | Why                                                                                                                      |
| --------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Clock     | Cutaway                               | A caller supplies elapsed time. Bounded work and single steps can be tested without a browser.                           |
| Pause     | Realgameplay                          | Closing help cannot release a hidden tab. Pair with Ferrowind’s reset of input and time.                                 |
| Input     | Cutaway for touch, Ferrowind for lock | Abortable listeners, independent stick and look. Raw mouse refusal needs its own fallback.                               |
| Camera    | Ferrowind                             | A damped response defined in seconds survives a change in refresh rate. Leave the wave normal in Breaker.                |
| Sound     | Brasswake                             | Both synchronous and asynchronous failure leave a playable game, including a visible cue.                                |
| Save      | Onomancy                              | Preserves unreadable data and avoids stale writes across tabs. For a single score use Realgameplay’s finite range check. |
| Quality   | Realgameplay                          | Restores detail when dropping pixels bought no time, particularly valuable on a 30 Hz power cap.                         |
| Loading   | Breaker                               | Notices even a successful initialization that drew nothing, offers a retry and a reason.                                 |
| Panels    | Cutaway                               | Reusable controls bind to a store and collapse into a sheet. Game menus still need their own focus rules.                |
| Collision | Ferrowind for solids                  | Sweeps against brushes with a randomized harness (../sim/collide.test 737–777). Keep curved water and town cells local.  |
| Animation | Brasswake for characters              | Its hit phase drives both pose and action. A baked crowd wins only when variety of action is small.                      |
| Seeds     | Ferrowind                             | Interleaves a second world in the test to catch accidental global state.                                                 |
| Pictures  | Cutaway                               | An apparently good picture can still fail a count or console check. Add the Ferrowind tick hook.                         |

## Rechecking the four findings

Code paths at the revisions above, with a way to exercise each. No inference about which project fixed a bug first.

1. **Still present.** Hold R. Airstrafe app/main 1551–1578 separates held movement from one-shot commands. Breaker
   app/main 477–482 sends every repeat through 197–207. Its D hint still counts 138 render frames at 328–330, about 4.6
   s at 30 Hz and 1.15 s at 120 Hz. Airstrafe app/body 122 takes elapsed time.
2. **Still present.** Deny AudioContext construction. Brasswake sound/output 83–101 handles construction and rejected
   resume. Breaker app/sound 141–144 can throw before app/main 169–179 enters play. Airstrafe app/sound 62,121–126
   likewise runs before showStage in app/main 1024–1030. Realgameplay games/sfx 88–90 catches resume only.
3. **Withdrawn.** ~~Brasswake catches up after a hidden tab and feeds 500 ms to quality.~~ Bellwick main 92–95,307–314
   now stops on hide. Clock 12–20 clears the timestamp, so after five seconds away the first frame contributes zero to
   both time and quality. Cutaway kit/mount 784–793 has the same protection.
4. **Still present under a new key.** A negative time with an empty trail in `breaker-2` or `breaker-tilt-2` passes
   app/main 57–70 and beats every valid finish at 343. The old `breaker-1` repro no longer applies. Compare Realgameplay
   shell/saved 34–36 and Ferrowind settings 55–85 for checks beyond parsing.

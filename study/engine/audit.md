# What got written again

The most portable parts are small. Four games defend against denied storage, three shooters or riders negotiate pointer
lock, and even the game without three measures late frames. A collision with the curling lip of a wave has almost
nothing in common with a ray through a flood station or a blocked street.

## What the evidence covers

Read on 2026-12-27. GitHub selection here includes only eddieland/cutaway. No independent checkout of **breaker,
airstrafe, ferrowind, tidewall, realgameplay, onomancy or brasswake** was allowed. No access change requested. Fetched
the following source trees from Cutaway. Dates are commit dates. These are prototypes and a move snapshot. None
establishes what is in a separate repository today. Three names have no identifiable source here.

| Game                   | Read here, with the root for the line numbers below                                                                        | Date   |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------ |
| Breaker                | [1eb2256](https://github.com/eddieland/cutaway/tree/1eb22567a0c01f96eed2b558ae530d85914f4077/apps/lab/src/breaker)         | Dec 24 |
| Airstrafe              | Unknown across all rows. Surf is a plausible relative, identity unconfirmed.                                               | —      |
| Ferrowind              | [e834813](https://github.com/eddieland/cutaway/tree/e83481392c4f3ce7e931ac7d5f8e36e6cc719b37/prototypes/fps-feel/src/game) | Dec 23 |
| Tidewall               | [3d73c6a](https://github.com/eddieland/cutaway/tree/3d73c6a2415261ad58d53022efb97539fa0d1474/prototypes/fps-showpiece/src) | Dec 23 |
| Realgameplay           | Unknown across all rows                                                                                                    | —      |
| Onomancy               | Unknown across all rows                                                                                                    | —      |
| Brasswake              | [29ad9a1](https://github.com/eddieland/cutaway/tree/29ad9a19f2b7cee72eb037a80ec7044381de11c7/brasswake/src)                | Dec 26 |
| Cutaway                | [3bac82f](https://github.com/eddieland/cutaway/tree/3bac82fd7fe520be61f3d400ed5724dfd1c4e3f2/packages)                     | Dec 25 |
| Surf, extra comparison | [8c913ac](https://github.com/eddieland/cutaway/tree/8c913ac4c01d5a4ed8d444eb8a17874697e3163e/prototypes/surf/src/app)      | Dec 23 |

## Inventory

Numbers locate implementations, not whole-file estimates. Omit .ts (.js for Tidewall), and /src/ after each Cutaway
package name. Tools paths start at the project root. A dash means no such facility found on the path examined.
Brasswake's main path is Bellwick. Its other pages sometimes have their own implementations.

| Part                | Breaker                                                                    | Ferrowind                                                                   | Tidewall                                                                    | Brasswake                                                 | Cutaway                                                                | Surf                                              |
| ------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------- |
| Frame and clock     | main 159–178,453–465, rider 11, 120 Hz capped at 100 ms                    | main 330–379,383–454, fixed ticks, hit stop, refresh snapping               | main 163–186, scaled delta, fixed in capture                                | main 181–193,229, wall time and capped delta              | core/clock 5–58, kit/mount 475–535, capped steps                       | main 203–216,354–360, debt and interpolation      |
| Pause               | main 123–128,411–431 blur or lock                                          | main 203–226,498–501 release and rebase                                     | ui/hud 715–758,831–849 owns time scale                                      | main 186–193 keeps playing, combat/play 411–418 stops     | kit/mount 377–382,527–535,784–793 single step and tab reset            | main 265–272,293–297,343–345 lock or Escape       |
| Touch, mouse, keys  | main 234–248,355–371,399–431, desktop mouse + WASD, steady 23 bot on phone | input 116–145,201–259,378–462,608,697 mouse lock, keys, pad, no touch stick | core/input 41–118 mouse, wheel, keys                                        | input 94–116,123–238 tap, hold, pinch, drag, wheel, keys  | shell/input 66–168,187–237,264–305 pointer IDs, keys, virtual stick    | main 293–345 mouse, key bits, no touch            |
| Camera              | main 300–330 lean, dip, keep out                                           | render/camera 41–108,573–610 analytical springs                             | game/player 523–529 eye, roll, FOV                                          | main 90–112,194–216 clearance, orbit                      | gfx/rigs 16,101 orbit and walk                                         | main 211–228, scene 373–378 interpolated lean     |
| Sound               | sound 9–22,97–186 noise, wind and impact                                   | audio/audio 96–130,310–363 gesture, tones, noise                            | audio/audio 149–180,423 resume and fallback                                 | sound/output 64–99,119–140 worklet, queue, captions       | — in mount                                                             | sound 39–42 context on demand                     |
| Save                | main 38–51,259–266 time and trail                                          | settings 55–107 sanitize, read, write                                       | — local save, ui/hud 798 tier URL                                           | sound/output 12–25,101–109 levels                         | apps/lab/src/pass 183–193 report only                                  | store 5–38 per-course input tape                  |
| Weak devices        | main 81,391–398,458, light geometry plus Cutaway governor                  | render/renderer 292–323,425–458 formats, samples, ratio                     | core/tiers 35–105,135–166,273 onward presets and adaptive scaler            | quality 1–42 slow-frame share, hud 257 manual             | core/governor 8–68 ratio backoff, kit/mount 233–240                    | scene 358 DPR cap only                            |
| Startup and loading | begin 20–39,43–128 blank retry, textures 63–106 generated water            | main 96–140,516–529 boot error reaches tool                                 | main 44–94 layout, shots, features, core/features 149–219 isolates failures | main 27–48 synchronous build and upload                   | gfx/kit-assets 53–65,103–159 checked, abortable load and warmup        | main 44, scene 169 await renderer                 |
| Menus and panels    | hud 20–137, main 355–371 invite                                            | hud/menu 25,524 DOM and focus                                               | ui/hud 282,390–439,478 live panel                                           | hud 66–95,268–344 map, drawer, keyboard                   | shell/panel 65–85,139–266 typed controls                               | menu 53, main 291,351–353                         |
| Collision           | rider 128–200,263–278 vs wave 212–260 nearest segment                      | ../sim/collide 392,632–648 swept box and ray                                | world/colliders 19–49,114,207 grid, ray and overlap                         | land 48–69,122–138 blocked cells, life 458,544 occupancy  | sim/siege 337–408 cell hits                                            | ../core/move 76–87,114–119 plane clip and stepper |
| Animation           | scene 215–235 spray, main 223–232 swing                                    | render/viewmodel 1367, render/camera 431–448 landing                        | game/weapon 712–719,1028–1048 spring, flash and reload                      | motion 69–81, main 130–180 rigs and garments              | gfx/crowd 39,118, gfx/crowd.tsl 67 baked poses                         | scene 200–213,330–336 ghost and trail             |
| Seeds               | scene 124–128, textures 64–65 reuse core                                   | ../sim/math 160–174, ../sim/world.test 41–58 per world                      | core/rng 4–29 strings, numbers and spatial hash                             | mesh 5, life 127–128 seeded residents                     | core/rng 16–27 hash and stream                                         | ../core/math 70–79, main 75–77 rival search       |
| Test pictures       | main 436–451 manual advance, begin 9–14 blank check                        | main 456–484 tick hook, tools/capture 226 PNG                               | main 185–187 pinned view, tools/capture.mjs 195–213 variance                | docs/RESULTS.md 41 records sizes, no capture runner found | tools/capture/src/capture 254–262,472–514 warnings, counters, contrast | main 348 onward bot time, tools/shots 43 JPEG     |

## Which to borrow

| Part      | Best fit here                         | Why                                                                                                                         |
| --------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Clock     | Cutaway                               | A caller supplies elapsed time. Bounded work and single steps can be tested without a browser.                              |
| Pause     | Ferrowind                             | Clears input, releases lock, resets the timestamp and distinguishes unattended tests.                                       |
| Input     | Cutaway for touch, Ferrowind for lock | Abortable listeners, independent stick and look. Raw mouse refusal needs its own fallback.                                  |
| Camera    | Ferrowind                             | A damped response defined in seconds survives a change in refresh rate. Leave the wave normal in Breaker.                   |
| Sound     | Brasswake                             | Both synchronous and asynchronous failure leave a playable game, including a visible cue.                                   |
| Save      | Ferrowind                             | Rejects invalid fields separately and tells the caller a write failed. Surf adds a good key for ghosts.                     |
| Quality   | Cutaway                               | Tiny, reversible, waits longer after failed raises. Tidewall wins if GPU timing and several expensive passes already exist. |
| Loading   | Breaker                               | Notices even a successful initialization that drew nothing, offers a retry and a reason.                                    |
| Panels    | Cutaway                               | Reusable controls bind to a store and collapse into a sheet. Game menus still need their own focus rules.                   |
| Collision | Ferrowind for solids                  | Sweeps against brushes with a randomized harness (../sim/collide.test 737–777). Keep curved water and town cells local.     |
| Animation | Brasswake for characters              | Its hit phase drives both pose and action. A baked crowd wins only when variety of action is small.                         |
| Seeds     | Ferrowind                             | Interleaves a second world in the test to catch accidental global state.                                                    |
| Pictures  | Cutaway                               | An apparently good picture can still fail a count or console check. Add the Ferrowind tick hook.                            |

## Fixes that did not travel

Source comparisons, not claims about production or the order the games were written. Try these on the pinned builds.

- Hold R. Surf main 308 ignores repeat and Ferrowind input 453–462 separates edges. Breaker main 419–424 feeds every
  repeat to 144–147 and keeps restarting. Also, holding D hides its hint in 138 **frames** (245–247), about 4.6 s at 30
  Hz and 1.15 s at 120 Hz. Surf main 220 uses elapsed milliseconds for easing.
- Refuse audio context creation. Brasswake sound/output 83–99 guards both construction and resume. Breaker sound 141–144
  can throw before main 111–120 enters play. Surf sound 39–42 has the same unguarded calls.
- Hide a tab for five seconds, then return. Cutaway kit/mount 784–793 and even Brasswake combat/play 411–418 discard the
  gap. Brasswake main 185–193 advances absolute time by five seconds, simulates 250 ms, and submits a **500 ms** quality
  sample on return. That defeats quality 20's rejection of intervals at least one second long.
- Store a negative best time with an empty trail under `breaker-1`. Breaker main 45–47 accepts it and 260 can never
  replace it with a valid positive finish. Ferrowind settings 55–85 clamps numeric settings. Borrow its range checks
  alongside the storage try/catch.

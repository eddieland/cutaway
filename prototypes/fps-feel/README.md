# FERROWIND

FERROWIND is an original single-player movement FPS prototype: three.js for the picture, a headless deterministic
simulation at 120 Hz underneath, synthesized sound, and no multiplayer. It lives in `prototypes/fps-feel/` of a borrowed
repository only to keep the code safe; it is its own package, it changes nothing outside this folder, and its pull
request is never merged. Current state: **Phase 1 of 4, the grey room**, a 90 x 50 m gym with a lap of movement
apparatus (a straight, mantle steps, a slide ramp, a wall-run trench, a surf pair, grapple trusses) and three practice
targets at 8, 20 and 45 m. Not built yet, and planned in `NOTES.md`: the real level (the Anvil Spire) with its art and
lighting, enemies, bots and the bot API, the time trial with ghosts, the endless arena, the bot arena and the tournament
runner (`npm run tournament` is declared, but its tool does not exist yet).

## How to play

```sh
npm install
npm run build
```

Then open `dist/ferrowind.html` in a desktop browser. It is one self-contained file: it opens from `file://` and makes
no network request. Chrome or Edge is recommended, because they grant raw (unaccelerated) mouse input with the pointer
lock. Click anywhere to lock the pointer and run. Esc pauses and frees the pointer; click, or press Enter on the focused
button, to go back in. Node 22.18 or newer is needed to build.

## Controls

Keys are read by physical position, so the layout is the same on any keyboard. Control is never bound: Ctrl+W closes the
tab.

| Action            | Keyboard and mouse                           |
| ----------------- | -------------------------------------------- |
| Move              | W A S D, or the arrow keys                   |
| Look              | Mouse                                        |
| Jump, double jump | Space (hold to keep hopping)                 |
| Slide, crouch     | Left Shift, Right Shift or C                 |
| Fire              | Mouse 1 (hold; the Lance fires on release)   |
| Grapple           | Mouse 2 or E (hold)                          |
| Choose a weapon   | 1 Stitch, 2 Kickshot, 3 Thumper, 4 Lance     |
| Next, previous    | Mouse wheel down, up (skips an empty weapon) |
| Last weapon       | Q                                            |
| Restart           | R                                            |
| Pause             | Esc                                          |

| Action            | Gamepad (standard mapping)                      |
| ----------------- | ----------------------------------------------- |
| Move              | Left stick                                      |
| Look              | Right stick                                     |
| Jump, double jump | A                                               |
| Slide, crouch     | B, or right stick click                         |
| Fire              | Right trigger                                   |
| Grapple           | Left trigger                                    |
| Choose a weapon   | D-pad up, right, down, left: weapons 1, 2, 3, 4 |
| Next, previous    | Right bumper, left bumper                       |
| Last weapon       | Y                                               |
| Restart           | Back                                            |
| Pause, resume     | Start                                           |

Mantling and wall-running have no button. The gamepad has no aim assist; a right stick held at the rim turns up to 75%
faster after 0.15 s.

## Movement

Run speed is 8.5 m/s. Nothing caps horizontal speed; above 24 m/s it decays gently. Every number is in `docs/FEEL.md`
and `src/sim/tuning.ts`.

- **Slide.** Press crouch on the ground at 6 m/s or faster, or hold it in the air to slide on landing. Entry adds up to
  3 m/s (to at most 12.5), once every 2 s. A slide loses 3 m/s each second, gains speed downhill, and steers at 70
  degrees a second. Below 4 m/s it becomes a crouch.
- **Slide-hop.** Jump out of a slide and the speed is kept. A press up to 100 ms before landing hops on the landing tick
  and keeps all of it; simply holding jump also hops, but costs 10% a landing (never below run speed).
- **Air strafe.** Forward alone adds nothing in the air above 4.5 m/s. Hold a strafe key and turn the view smoothly the
  same way: one perfect hop takes 8.5 m/s to 10.4. Holding back stops you. One double jump per airtime redirects up to
  4.5 m/s toward the held direction.
- **Wall-run.** In the air at 5 m/s or faster, pass within 0.35 m of a near-vertical wall at a glancing angle (not
  within 26 degrees of head-on) and you attach by yourself. Forward accelerates to 11 m/s; the run lasts up to 1.75 s,
  and the wall gives the double jump back. Crouch lets go. The same wall will not take you twice until you land or touch
  another.
- **Wall-kick.** Jump on the wall: 6.5 m/s away, 6.9 m/s up, and up to 2 m/s more along it with forward held. A chain of
  panels settles at about 14.5 m/s in the air.
- **Mantle.** In the air, move and look at a ledge whose top is 0.46 to 1.3 m above your feet and you climb it in 0.18
  to 0.30 s, keeping 85% of the arrival speed (at least 5 m/s). A jump pressed during the climb fires at the top.
- **Grapple.** The hook flies at 80 m/s and reaches 25 m. Attached, it pulls toward the anchor up to a closing speed
  that ramps from 10 to 20 m/s over 0.6 s, never raises total speed above 21 m/s, and cuts gravity to 35%. It lets go
  when you release the button, jump, pass the anchor, come within 2 m, or after 2.5 s. Cooldown 1.25 s, or 0.3 s after a
  miss or a short cancel.
- **Sling.** Release early and keep the speed, with a 3 m/s upward hop added: a 0.25 s tug from a run leaves at 15.5 m/s
  and 0.5 s at 20. Strafing while attached bends the line.

## Weapons

No reloads, and no accuracy penalty in the air, on a wall, in a slide or on the rope. Recoil is cosmetic: the camera
kicks and recovers, and aim is never moved.

| Weapon     | What it is                                                        | How it changes movement      |
| ---------- | ----------------------------------------------------------------- | ---------------------------- |
| 1 Stitch   | Carbine: hitscan, 10 damage, 13.3 shots a second, crits x1.5      | Tightens with speed          |
| 2 Kickshot | Shotgun: 10 pellets of 12, every 0.75 s, full damage to 8 m       | Throws the shooter backward  |
| 3 Thumper  | Launcher: 30 m/s shell, 100 direct, 80 splash over 3.5 m, 0.8 s   | Its blast is the rocket jump |
| 4 Lance    | Rail: hold 0.6 s to charge, release to fire, 40 to 110, pierces 4 | Damage grows with your speed |

- **Stitch.** The cone is 0.6 to 3.6 degrees standing and 0.15 to 0.75 at 14 m/s or faster. The crosshair draws the real
  cone.
- **Kickshot.** Each shot pushes you along the opposite of your view: 3 m/s on the ground, 7 m/s in the air or from the
  ground aimed more than 45 degrees down (the shotgun jump), 4.2 m/s for further blasts in the same airtime. Fired
  backward it is a boost, forward an air brake.
- **Thumper.** Your own blast gives up to 12 m/s for a quarter of the splash damage (at most 20): a jump with a shell at
  your feet reaches about 6 m for about 14 health. A direct hit pops the target into the air.
- **Lance.** Damage is multiplied by 1.0 at 8 m/s or slower, 1.375 at 14 m/s and 1.75 at 20 m/s, read on the tick it
  fires. Charging costs no movement, and a tap still fires at 20% charge.

## Settings

Open Settings from the title or pause menu. Changes apply live and are kept in `localStorage` where the browser allows
it.

| Setting            | Default | Range                                | Note                                           |
| ------------------ | ------- | ------------------------------------ | ---------------------------------------------- |
| Field of view      | 105     | 80 to 130                            | Horizontal at 16:9                             |
| Screen shake       | 1       | 0 to 1                               | Scales view kick and shake                     |
| View bob           | 1       | 0 to 1                               |                                                |
| Speedometer        | On      | Off, On                              |                                                |
| Mouse sensitivity  | 2.2     | 0.2 to 12                            | 0.022 degrees a count; 52 cm a turn at 800 DPI |
| Invert Y           | Off     | Off, On                              |                                                |
| Gamepad turn speed | 240     | 60 to 540                            | Degrees a second                               |
| Gamepad deadzone   | 0.12    | 0 to 0.5                             |                                                |
| Master volume      | 0.8     | 0 to 1                               |                                                |
| Effects volume     | 1       | 0 to 1                               |                                                |
| Music volume       | 0.5     | 0 to 1                               |                                                |
| Frame cap          | Display | Display, 60, 120, 144, 165, 240, 360 | Display means uncapped                         |
| Quality            | High    | Low, High                            |                                                |

## Commands

Run these in `prototypes/fps-feel/`.

| Command             | What it does                                                                                  |
| ------------------- | --------------------------------------------------------------------------------------------- |
| `npm test`          | Headless simulation tests (`src/**/*.test.ts`, node:test)                                     |
| `npm run typecheck` | `tsc --noEmit`                                                                                |
| `npm run check`     | Type check, then tests                                                                        |
| `npm run build`     | Writes the single file `dist/ferrowind.html`; `-- --dev` keeps it readable, with a source map |
| `npm run verify`    | Check, then build                                                                             |
| `npm run dev`       | Rebuilds on change and serves `http://localhost:5173` with reload; `-- --port N`              |
| `npm run capture`   | Plays scripted shots in headless Chromium and saves frames to `.captures/`                    |
| `npm run metrics`   | Plays scripted runs headless: speeds, time to kill, the FEEL checks, ticks a second           |
| `npm run latency`   | Input to photon in rendered frames, measured in the running page; `-- --trials N`             |

- Capture flags: `--list`, `--only NAME`, `--seq NAME` (a frame every 6 ticks; `--every`, `--from`, `--to`),
  `--size WxH`, `--seed N`, `--no-build`. It fails on a console error, a blank canvas or a replay that diverges.
- Metrics flags: `--strict` (exit 1 when a check is outside its band), `--json`, `--seed N`.
- Capture and latency import Playwright, which this package does not install: they use the repository root's copy, so
  run `npm install` at the root first.
- URL parameters for tools: `?auto=1` (skip the menu, no pointer lock needed), `?seed=N`, `?quiet=1` (no audio).

## Layout

```text
src/sim/     the simulation: headless, deterministic, no three, no DOM (collide, player, weapons, enemies, world)
src/bots/    scripted input sequences that drive the simulation for tests, metrics and capture
src/game/    the browser: main loop, input, settings, render/ (three), audio/ (WebAudio), hud/ (DOM)
tools/       build.ts, capture.ts and its shots.ts, metrics.ts, latency.ts
docs/        the documents below
dist/        the build output (ignored by git)
```

| Document         | What it holds                                                                  |
| ---------------- | ------------------------------------------------------------------------------ |
| `NOTES.md`       | The job, the phases, status, architecture, contracts and decisions: read first |
| `docs/FEEL.md`   | The feel specification: every movement, weapon and feedback number             |
| `docs/ART.md`    | The art bible for Phase 2                                                      |
| `docs/LEVEL.md`  | The Anvil Spire level brief for Phase 2                                        |
| `docs/research/` | Briefs on movement, gun feel, latency, level design and enemy AI               |

## Known limits

- The metrics and tests prove the numbers, not the feel. A person with a real mouse still has to judge the movement and
  the guns at a real refresh rate (144 or 240 Hz), and whether raw input is granted in their browser.
- The audio mix has never been heard: it was written by agents that cannot listen, and needs a person with ears.
- The gamepad path has not been held: deadzone, curve, turn speed and trigger thresholds are starting values.
- Captures and the latency tool run on software GL. They prove what is drawn and in which frame, never how fast.
- Phase 1 only: one grey room, practice targets that do not fight back, generous ammo and no pickups.

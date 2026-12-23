# Surf: a prototype

A surfing game in the browser: ride ramps too steep to stand on, steer with the mouse and two keys, and race your own
ghost. A second movement model, skis and a jetpack, runs on the same core. **Not for merging.** The research behind it
is in [docs/RESEARCH.md](docs/RESEARCH.md), which also says where every number comes from.

![Racing a ghost down the first ramp](shots/ghost.jpg)

## Run it

From the repository root, once:

```sh
npm install
```

Then:

```sh
cd prototypes/surf
npm run dev
```

Open <http://localhost:5173> on a computer with a mouse. Start with First Light on Easy.

| Key                    | Does                                                    |
| ---------------------- | ------------------------------------------------------- |
| Mouse, A, D            | Surf: hold the key toward the ramp and look along it    |
| W                      | Walk off the start. Never in the air                    |
| Space                  | Hop. On Open Hills, hold it to ski                      |
| Shift, or right button | Jetpack, on Open Hills                                  |
| R, T                   | Restart; back to the checkpoint, which counts as a fall |
| M, Esc                 | Mute; menu and settings                                 |

The address takes `?course=long-water&preset=source`, and `&bot=expert&seed=3&at=17` holds a picture of the bot at 17
seconds. `&gl=1` forces WebGL 2.

```sh
npm run check
npm run measure -- --runs 200
npm run measure -- --course none --sliders
npm run measure -- --course none --faults
npm run shots
```

## What is in it

- `src/core`: the movement, the courses, the clock, the replay and the bot. No rendering, no clock of its own, no
  `Math.random`. The same inputs give the same run to the last bit, so a ghost is a list of inputs (23 KB for a run of
  First Light).
- Three surf presets as plain data (`settings.ts`): **1.6** with its faults, **Source** with its own, and **Easy** with
  none. Each of the eight faults is a switch and each difficulty is a slider, in the menu.
- `src/app`: the picture, the sound, the menu, the timer, the ghost.
- **First Light**: four ramps, one idea each, about 20 seconds when it goes well.
- **Long Water**: eleven ramps with curves, side changes, a climb and long gaps, about 40 seconds when it goes well.
- **Open Hills**: nine gates over rolling hills, on skis.

## What the bot measured

The bot sends what a hand sends: a view angle and keys. It sees the world 180 to 290 ms late, its aim wobbles, its mouse
has a top speed, it presses keys late, and it misjudges each line. Its limits are set by hand, not measured from people,
so read the tables as a ranking of settings and not as a forecast for players. 200 runs a row.

**Clean** is the share of runs that finish without a fall. **Finished** allows falls, from checkpoints, within 4
minutes.

| Course      | Preset | Beginner: clean, finished | Regular    | Expert     | Median time, expert |
| ----------- | ------ | ------------------------- | ---------- | ---------- | ------------------- |
| First Light | Easy   | 76%, 100%                 | 100%, 100% | 100%, 100% | 20.0 s              |
| First Light | 1.6    | 32%, 96%                  | 82%, 100%  | 100%, 100% | 17.8 s              |
| First Light | Source | 34%, 96%                  | 74%, 99%   | 98%, 100%  | 18.1 s              |
| Long Water  | Easy   | 0%, 95%                   | 73%, 100%  | 100%, 100% | 42.5 s              |
| Long Water  | 1.6    | 0%, 87%                   | 9%, 97%    | 85%, 100%  | 38.2 s              |
| Long Water  | Source | 0%, 89%                   | 9%, 98%    | 78%, 100%  | 38.1 s              |
| Open Hills  | Ski    | 64%, 100%                 | 89%, 100%  | 88%, 100%  | 33.0 s              |

Every course can be finished on every preset. One slider at a time, regular bot, Long Water, Source preset:

| Change              | Clean | Falls per run | Change             | Clean | Falls per run |
| ------------------- | ----- | ------------- | ------------------ | ----- | ------------- |
| As it is            | 9%    | 5.4           | 5° flatter         | 16%   | 3.9           |
| Ramps 1.5 × as wide | 26%   | 3.1           | 5° steeper         | 5%    | 7.8           |
| Ramps 0.7 × as wide | 1%    | 16.6          | Air 10             | 0%    | 12.1          |
| Gravity 600         | 25%   | 3.3           | Air 1,000          | 10%   | 5.3           |
| Gravity 1,000       | 10%   | 8.2           | 33 ticks a second  | 0%    | 8.6           |
| Half strafe assist  | 7%    | 3.8           | Full strafe assist | 0%    | 9.7           |

- **Width and gravity are the real difficulty sliders.** Air acceleration above about 50 changes nothing, and neither
  does going from 66 to 128 ticks a second (5.7 falls).
- **The strafe assist teaches; it does not carry.** On First Light it takes the beginner bot from about 43% clean (60
  runs) to 76%. On the long course half of it helps, and all of it hurts, because it costs speed and the gaps want
  speed.

### The test that mattered most

The bot corrects itself, so it hid a flaw: **a person who did exactly what the hints said fell on every preset.** Hold
the right key, look straight along the ramp, and you float over the top; look a degree or two away and you sink off the
bottom. Surfing is never holding still, and the hint did not say so. So:

- the assist now nudges you toward the line while you hold the right key, and gives the wrong key no help;
- First Light says the mistake while you make it ("Too high. Turn a little away from the ramp.") and again after the
  fall ("You fell. Hold A.");
- a test plays that obedient first player, looking anywhere from 1° into the ramp to 8° away, and it must finish clean
  on Easy.

### Skis

On skis the expert is no better than the regular. The course has one hard moment, the sixth gate, and it is hard for
both. That is a flaw of the course.

## What a phone would need

- **Steering is the whole problem.** One thumb has to do what a mouse does. My guess at the best scheme: drag anywhere
  to turn, pick the strafe key automatically from the side the ramp is on, and keep the assist on. That leaves one thumb
  and no buttons. The core already takes a view angle and keys, so it does not change.
- Skis suit a phone better: drag to steer, one button to ski, one to jet.
- Fog, fill and the field of view need checking on a real device. The scene is a few merged meshes, but nothing here has
  run on a phone or on a real GPU.
- Sound and full screen need a tap to start, and iPhone Safari has no pointer lock.

## Three directions

1. **Pure surf, taught properly.** Ten short courses, daily ghosts, medals. The gap nobody fills is the first hour: say
   _which_ mistake made you fall, show where you will land, and put you back within a second. Smallest and clearest. Its
   risk is that the skill stays narrow however well it is taught.
2. **Hills into ramps.** One game, one key that means "no friction". Skiing brings people in, and the ramps wait at the
   ends of the hills for those who want them. Courses are partly generated, so there can be many. Its risk is the
   camera: in surf the view steers, on skis it is free.
3. **Skis and discs.** A small arena shooter for a few players and bots, where speed is the weapon and the shield. Best
   fit for combat and for bots, and by far the most work: networking, balance, and players to play against.

I would take the first. Its next piece is a helper that shows where you will land, before any new course.

## Choices made without asking

- **"Trials, especially Ascend" is read as Tribes: Ascend,** following your later message, so skiing is a second model
  and not a surf mode.
- **It lives in its own folder with no new dependency.** Three and Vite come from the repository root, and nothing
  outside `prototypes/surf` changed. The gallery does not build it, so the preview deployment does not show it.
- **The 1.6 preset uses the surf server's air acceleration, 100,** not the stock 10.
- **The ramp bug is acted out by a seeded die,** at odds I picked, because this collision code does not have the fault.
  It is off in the 1.6 preset, for want of a source.
- **The player is an upright cylinder** and cannot crouch.
- **A best run counts only for the exact settings it was made with.** Before you have one, the ghost is the bot.

## Not checked by anyone yet

- How it **feels** with a real mouse. Everything was tuned with the bot and by reasoning.
- Speed on a real GPU. The pictures come from a software renderer.
- The sound. It has never been heard.
- A person finishing a run. A script did, through keyboard and mouse events in the browser: 20.06 seconds, no falls,
  saved as the best, and raced as the ghost after a restart and a reload.

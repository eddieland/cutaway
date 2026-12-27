# Airstrafe

A surfing game in the browser: ride ramps too steep to stand on, steer with the mouse and two keys, and race your own
ghost. A second movement model, skis and a jetpack, runs on the same core. It is a prototype. The research behind it
is in [docs/RESEARCH.md](docs/RESEARCH.md), which also says where every number comes from.

![Racing a ghost down the first ramp](shots/ghost.jpg)

## Run it

```sh
npm install
npm run dev
```

Open <http://localhost:5173> and press Play. A mouse, a controller or a phone's screen will do.

| Key                    | Does                                                    |
| ---------------------- | ------------------------------------------------------- |
| Mouse, A, D            | Surf: hold the key toward the ramp and look along it    |
| W                      | Walk off the start. Never in the air                    |
| Space                  | Hop. On Open Hills, hold it to ski                      |
| Shift, or right button | Jetpack, on Open Hills                                  |
| R, T                   | Restart; back to the checkpoint, which counts as a fall |
| M, Esc                 | Mute; pause                                             |
| Arrows, Enter          | On the first screen: another place, and Play            |

The address takes `?course=long-water&preset=source`, and `&bot=expert&seed=3&at=17` holds a picture of the bot at 17
seconds. `&sparks=guide`, `dare` or `flow` puts lights on the course to collect. `&gl=1` forces WebGL 2.

```sh
npm run check
npm run measure -- --runs 200
npm run measure -- --course none --sliders
npm run measure -- --course none --faults
npm run measure -- --touch --course first-light --preset easy
npm run shots
npm run phone -- --shots /tmp/phone
npm run home -- --shots /tmp/home
npm run ladder -- --course first-light
npm run teach
npm run alien -- --course first-light --preset cs16 --minutes 5
npm run frames -- watching
npm run film -- /tmp/film "course=long-water&preset=easy" --watch Alien --desk --size 1280x720 --to 35
```

## On a phone

![First Light on a phone held sideways, a thumb on LEFT](shots/phone.jpg)

| Button                | Does                                                                   |
| --------------------- | ---------------------------------------------------------------------- |
| Drag, anywhere else   | Turn the view                                                          |
| LEFT, RIGHT           | Surf: hold the side the ramp is on. The first press walks off the edge |
| JUMP                  | Hop                                                                    |
| SKI, JET              | On Open Hills. Slide the thumb from one to the other                   |
| RESTART, PAUSE        | In the top corners                                                     |

- **One thumb** is how a phone starts: you only turn the view, and the game holds the side the ramp is on. Two thumbs
  are in the settings, and whoever had played before one thumb became the default kept them.
- **A controller** takes the buttons away until it disconnects. Left stick surfs, right stick looks, bottom button or
  bumpers hop, left trigger skis, right trigger jets, top button restarts, Start pauses.
- Drag speed, button size and opacity are under Settings.
- When frames come slowly the picture loses pixels, down to about a quarter of them, and gets them back later.

## The first screen, and how it grows

![The first screen on a phone](shots/home.jpg)

The place you play in is the menu. It moves behind the words, a swipe goes to the next one, and **Play** starts what
you played last. The first time that is First Light on Easy. **Watch**, beside it, shows somebody else's run, and until
somebody new has watched or played one, the line over Play offers that. **The first screen never gets another row.**
What is new goes on the end of a list, and the list is behind one of the doors that are there:

| New                      | Goes in                            | Where a player meets it                            |
| ------------------------ | ---------------------------------- | -------------------------------------------------- |
| Course                   | `PLACES` in `src/app/lists.ts`     | One more place to swipe to, one more dot           |
| Mode                     | `MODES` in `src/app/lists.ts`      | One more card, sideways, behind the line over Play |
| Rival                    | `PEOPLE` in `src/ladder/people.ts` | One more row behind Watch and behind that line        |
| Physics                  | `PHYSICS` in `src/app/lists.ts`    | One more choice in the settings                    |
| Control or other setting | `src/app/settings-sheet.ts`        | In the settings, with a default nobody must touch  |
| News                     | A pull request's title             | The message of the day                             |

- `npm run home` pretends that two courses, two modes and ten rivals more are there, and demands that nothing on the
  first screen has moved by a pixel, on eight screens from a small iPhone on its side to a desktop.
- **A name says what it does to somebody new.** Source is called Modern in the game and 1.6 Classic, with the old names
  in the line under them. The code, the address and the tables here keep the old ones.
- What is chosen is kept in the browser, a preset by its name: a better Easy reaches everybody who plays Easy.
- What fits none of these lists is a reason to think the screen through again, not to add to it.

## Watching

![Watching the bot on First Light, on a phone, with its hands and what to notice](shots/watching.jpg)

Two presses from the first screen, on any course: **Watch**, then a name. The fastest is first and has the focus.
Everybody who has a run has **Watch** and **Race** beside their name, you too.

- While you watch, the bar says who it is, on which course and with what time. An arrow changes the surfer, another the
  course, and **Play this course** starts it. A run that is over starts again after 4 seconds.
- **You see their hands,** as yours would be: thumbs on the real button layout, keys and a mouse, or two sticks. With one
  thumb the sides are dashed, because the game holds them. The thumb slides as far as the view turns.
- **Two or three notes a course say why it works,** when it happens: what holds you up on the first ramp, where to look
  before the first gap, how fast to turn in the first real bend. On skis it is the glide and the jet.
- **The hand in the corner takes all of it away,** and it stays away until it is pressed again.
- **Take over here** hands you the run in the middle, after a count of three. They go on as the ghost, and Restart comes
  back to the same moment. Before the start line and after the finish it plays the whole course.
- **On another course it is the same surfer,** or the fastest there if they have no run on it yet.
- **Leave, or Esc, goes back to where you were.** A course that was only watched, or taken over in, is not chosen. One
  that you go on to play is.
- **What is offered to somebody new is the bot and not the fastest.** Alien's run is the better show, but no hand can do
  it (see below). The bot surfs at a speed a hand can follow, and it is the ghost that goes ahead of them when they press
  Play. Alien is one arrow away.
- The mouse stays free, and no button plays: what is on the screen while you watch only changes what you watch, until you
  take over.

What a later session needs to know:

- `src/app/lesson.ts` reads the hands and picks the notes, without a screen, and `src/app/words.ts` says them.
  `src/app/shown-hands.ts` draws. A new course gets the same notes from its line and needs nothing of its own.
- **Alien's hands are not shown.** Its keys change 27 to 93 times a second, against one change in 2 or 3 seconds for the
  bot. A key counts as held once it has stayed so for 90 ms, which takes the flicker out of the others.
- **A run that was taken over is kept nowhere:** no best time, no practice for the people on the ladder, no ghost.
  `session.from` in `src/app/main.ts` marks it. A copied run goes on to the last bit as the first would have
  (`src/app/moment.ts`, with a test on a run of Alien's).
- **What it costs:** nothing that can be told from the noise. With the processor slowed four times, a frame of
  watching took the page 7.4 to 8.8 ms of script after it and 7.1 to 9.0 ms before (`npm run frames`).

**Not built, in the order I would try it:**

1. **Half speed, and a step back of 3 seconds.** Cheap: the picture behind the first screen already runs at half speed.
   It helps with Alien and with gaps, less with ramps, where the rhythm is what there is to learn. Taking over was built
   first because it teaches the hands and not the eyes.
2. **Your own last run beside theirs**, from the same start, to see where you left the line.

## The finish

![The end of a run on First Light, on a phone](shots/finish.jpg)

Over the line the run glides to rest, and the screen says how it went. Like the first screen it has a fixed number of
parts, and **it never gets another row**:

- **Your time, against your best and against whoever you raced.** Without a race it is against whoever is just ahead of
  you on the board. With lights to collect it is how many you got.
- **The one spot that cost you the most,** on a map of the course, and who took it better. A press shows them there and
  nowhere else, from just before it to just after it, again and again, with their hands and **Take over here**. Leave
  comes back to your finish. When nobody was faster, the spot is not there.
- **Again**, the largest thing on the screen. So do Enter, R, and the bottom or top button of a controller.
- **Ramp by ramp** (or Gate by gate) is the door to everything else: each time, each fall, who was faster by how much,
  and **Watch** at each. What a later session has to say about a run goes in there. **Leave** is the way home.

What a later session needs to know:

- `src/app/arrival.ts` works out what the screen says, without a screen, and `src/app/finish.ts` shows it. `arrive` in
  `src/app/main.ts` keeps the best and picks who to compare with: the rival you raced, then whoever is just ahead, then
  your own best. The first of them who was faster over the whole course is the one to watch.
- **A press, a key or a stick in the first 0.6 s does nothing.** It is the hand that was still surfing.
- **The bot to race, to be compared with and to watch is one run:** its first clean one (`botRun`). Some of its others
  fall, on Source at the very ramp where it should show how it is done.
- Watching one ramp plays the run up to it at once and unseen (`rewind`), because a ghost is a list of inputs.
- A run that was taken over has a finish too, and says that it is not kept.
- `npm run finish` plays it on six screens, with a thumb, a mouse and a controller. The page's own bot surfs in the
  player's place, nine times as fast (`tools/pilot.ts`).
- **What it costs:** nothing that can be told from the noise. With the processor slowed four times, a frame of the
  finish took the page 4.8 to 6.1 ms of script after it and 5.3 to 6.7 ms before (`npm run frames -- finish`).

## Pausing

The run stands still when you pause it, turn the phone, go to another app, tab or window, get a notification that covers
the page, or lose the mouse or the controller. **Resume** puts you back exactly where you were and counts 3, 2, 1 first,
saying what to hold. Restart and Leave are beside it, and Leave ends the run. The settings and the message of the day
stay in the corners, so nobody has to leave to look for them. Esc pauses and does not resume: a browser takes the mouse
back only after a moment, and refuses it to a key it uses itself. `npm run pause` plays all of it, on a phone and on a
desktop.

## Lights to collect

![A dare on the first ramps](shots/sparks-dare.jpg)

An experiment, off by default. There are two modes beside the race, each with records of its own:

- **Dare**: a few lights high on a ramp or across a gap. They cost time, and sometimes a fall.
- **Flow**: a trail on the good line, as a chain that climbs in pitch and brightens until you miss one.

A third, **Guide**, is the same trail with less to it. It is out of the menu, and `&sparks=guide` still starts it.

They change no physics. [docs/SPARKS.md](docs/SPARKS.md) says what was measured, what was dropped and what to try next.
`node tools/film.ts` films any of it, frame by frame.

## What is in it

- `src/core`: the movement, the courses, the clock, the replay and the bot. No rendering, no clock of its own, no
  `Math.random`. The same inputs give the same run to the last bit, so a ghost is a list of inputs (23 KB for a run of
  First Light).
- Three surf presets as plain data (`settings.ts`): **1.6** with its faults, **Source** with its own, and **Easy** with
  none. Each of the eight faults is a switch and each difficulty is a slider, under Fine tuning in the settings.
- `src/input`: thumbs and controllers, turned into the view angle and keys the core takes, and a bot that plays with
  thumbs on the real button layout. No DOM.
- `src/ladder`: seven people who surf, how they practice, and Alien's runs as lists of steps. Same rules as the core.
- `src/app`: the picture, the sound, the first screen and its sheets, the timer, the ghost.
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
- First Light says the mistake while you make it ("Too high. Turn a little away from the ramp.") and, after a
  fall, what made it (below);
- a test plays that obedient first player, looking anywhere from 1° into the ramp to 8° away, and it must finish clean
  on Easy.

### The ring, and a hand that knows nothing

A ring of light on the ramp shows where you are going. In the air it is where you will come down, and on the blunt front
of the next ramp it is red with a bar. On a ramp it is half a second ahead, **only while you are leaving the line**: who
surfs well sees a bare ramp. It lies in the world, not on the screen, and it is part of the help: with the strafe assist
at 0, as on 1.6 and Modern, there is none.

The bots cannot say what it is worth, because they know the line by heart. `npm run teach` sends somebody who does not:
they hold the key the hint names, look along the ramp a few degrees off, and turn when a word or the ring says so, 0.3 to
0.65 seconds late. Easy, 100 runs a row, 25 on Long Water:

| Course      | Strafe assist | Without the ring: clean, falls a run | With it    |
| ----------- | ------------- | ------------------------------------ | ---------- |
| First Light | 0.6, as Easy  | 82%, 0.22                            | 98%, 0.02  |
| First Light | 0.3           | 11%, 2.74                            | 66%, 0.42  |
| Long Water  | 0.6, as Easy  | 0%, 17.88                            | 8%, 2.60   |

- **Showing only the landing was worth nothing.** The flights of First Light last half a second, and what decides them is
  how high you leave the ramp before. The gain is all in the light on the ramp.
- **One better number was thrown away.** With the ring at every small hop the falls went down too, but most of those
  marks were under the player's feet, where the screen has ended and only a bot can look.
- **Nearly every fall is the same one:** too low at the end of a ramp, then into the front of the next. Without the
  assist a beginner who leaves more than 45 units below the line lands about one time in ten, and above it nearly always.
  So with the ring there, the coach no longer says "Too high" in the last 0.7 seconds of a ramp. "Too low" stays.
- **It sees only what is on the screen:** a ring outside an upright phone's picture, looking straight ahead, is not there.
- **What this hand cannot say:** whether a person sees the ring, understands it, or finds it in the way. It obeys at once
  and never looks at anything else. Its limits are set by hand.

The forecast plays the run on, unseen, in coarse steps (`src/core/flight.ts`): 0.01 to 0.08 ms a time on this machine.

### What made you fall

After a fall the game says the one mistake that made it, in place of "You fell. Go again.": the wrong key or none, W,
off the bottom, over the top, too low at the end, too slow, or past the first ramp. It comes from the run itself
(`src/core/why.ts`). For "too low" and "too slow" the last flight is played again: as it was it must not land,
and higher or faster it must. When nothing stands out it still says "You fell. Go again.": for the beginner bot a third
of the falls on 1.6 and Modern, and half on Easy, most of them lost in the air after a good jump. After "too low" or "too
slow" a short reminder comes at the end of that ramp, where it matters.

The same hand, First Light, 100 runs a row, with no ring. It turns 3 degrees for every reason it was told at a ramp:

| Settings                      | Falls a run without the reasons | With them |
| ----------------------------- | ------------------------------- | --------- |
| Easy, half the strafe assist  | 2.74                            | 2.04      |
| 1.6, where there is no ring   | 6.07                            | 4.71      |

- **It is worth much less than the ring:** about a quarter fewer falls, and no more clean runs. A word after the fall is
  late. It is here because a player asks what happened, and because 1.6 and Modern have little other help.
- **A planted mistake gets its own name:** a test makes an expert hold the wrong key or none on each ramp, or W, and turn
  too far either way. **A wrong reason is worse than none:** what a player touches after running into the front of a ramp
  counts for nothing, and neither does going back by hand.
- **What it cannot say:** whether a person agrees with the reason, or reads it while the ramp starts.

### Back on a ramp within a second

A fall used to be called only far below the course: about a second of dark after the front of a ramp. Now the game knows
that a run is lost when nothing the hands do could bring it back (`src/core/lost.ts`: below every ramp it could reach
before the fall is called, and too far from the end, with the most that the air and the assist can give). A quarter of a
second later it presses the key for the last checkpoint itself. That press is in the recording like any other, so the
core, old bests, the ladder and Alien's runs are as they were. A fall that would still slide past the next checkpoint
goes on until it has it.

`npm run falls`: the beginner bot in the player's place, with the time from the hit to the next ramp, in seconds (half of
the falls, and nine in ten). The hit is the step that takes 40 of 100 of the speed, or the last touch of a ramp.

| Course and settings | Before     | Now        |
| ------------------- | ---------- | ---------- |
| First Light, Easy   | 1.86, 2.13 | 1.01, 1.19 |
| First Light, Modern | 1.63, 1.83 | 0.93, 1.08 |
| Long Water, Easy    | 1.49, 2.54 | 0.89, 1.85 |
| Long Water, Modern  | 1.18, 1.93 | 0.70, 1.66 |

- **A fall on the first ramp still takes 2.5 seconds or more,** because the run starts again from the platform and with
  the clock at zero. A shorter platform would change every course and every stored run.
- **On Long Water without help the beginner bot is not home sooner:** 132 seconds against 124 on 1.6 and 130 against 129
  on Modern, 60 runs each. Some falls slid into the next checkpoint only because the hands steered on in the dark. The
  game asks only where the hands lead as they are.
- **The people on the ladder wait as before.** A player who falls on First Light now loses about 0.7 s less than they do.

### What the ramp looks like at speed

On film, a run at 435 units a second and one at 1215 looked the same, and the ramp was a flat brown wall. No number and no
sign was added for it. The ramp itself changed (`src/app/look.tsl.ts`):

- **Polished dark stone.** Seen from along its face it holds the light of the sky ahead, so the way you go is bright and
  what is under you is dark. Around the arrows it shines less, or they drown where they are far away. In
  `shots/first-ramp.jpg` they are 10, 7 and 4 times as bright as the stone around them, near to far, and were 9, 5 and 3.
- **Fine marks along it and thinner ribs, near the eye only.** They stream past, and that is what tells slow from fast.
  The thin ribs lie 128 units apart: at 64 they would seem to stand still at 30 pictures a second. The lines of wind are
  brighter, and longer with the speed.
- **On a desk the words moved up,** as they were on a phone. They lay over the place where the next ramp comes from.
- **Lines have no dots any more.** The width of a line came from a distance that jumps halfway to the next one.

The software renderer takes 3 to 4 of 100 longer over a frame than before, by turns on one machine. What a real GPU makes of
it nobody has measured.

The line about the ring now comes on the first ramp where there is time to read it, and not only on ramp one. Sixty
beginner runs on Easy were all told, with 3.2 seconds or more to go. Before, it could come half a second before the end and
hide which key is next.

### What a landing feels and sounds like

Nothing on the screen says it. The body and the ears do (`src/app/body.ts`, `src/app/sound.ts`):

- **A clean transfer** is one that costs less than 4 of a hundred of the speed. On First Light the expert bot lands all of
  them clean, the regular 83 to 88 of a hundred, the beginner half. Air rushes and a struck bar sounds. Every clean one in a
  row is a note higher, and a rough one or a fall starts again at the bottom. The picture opens by up to three and a half
  degrees, less for a rougher one, also on an upright phone at full speed. The ding at every checkpoint is gone on ramps,
  because everybody got it.
- **The knees give** by a few units, more for a harder landing, and are up again in a third of a second. The lean into the
  ramp is five degrees and no longer three, and begins in the air, toward the next ramp.
- **The ramp sings,** on the side it is on, and higher the faster you go: nearly an octave over First Light. In the air it
  stops and the wind opens, so the quiet between two ramps can be heard. A tremble of less than a tenth of a second is not
  the air: there are about fifty of those in a run of First Light. The front of a ramp is a thud.
- **Dare and Flow** have the notes of their lights and no note for a landing.
- **Who asks their device for less motion** gets the old lean and none of the other movement.

`npm run listen` renders the game's own sound over a bot's run, writes it to a file and says how loud each part of it is
on a ramp and in the air. Below 600 Hz it falls by 10 to 13 dB in the air. That shows that it is there, and never that it
is beautiful: nobody has heard it.

### Skis

On skis the expert is no better than the regular. The course has one hard moment, the sixth gate, and it is hard for
both. That is a flaw of the course.

### Thumbs

The same player with a phone instead of a mouse. It puts thumbs down, slides and lifts them. It turns slower, runs out
of glass, lands beside buttons, presses later, and lets small errors be. Clean runs of First Light on Easy, 200 each:

| Hand       | Beginner | Regular | Expert |
| ---------- | -------- | ------- | ------ |
| Mouse      | 76%      | 100%    | 100%   |
| Two thumbs | 84%      | 99%     | 100%   |
| One thumb  | 97%      | 100%    | 100%   |

- **The first try gave 35% and 51%,** and a stronger strafe assist did not help: a thumb wobbles, and in the air the
  path follows the view. What helped two thumbs was a steadier view. Near the line ahead a drag turns less, the same to
  both sides. It follows the strafe assist slider, so 1.6 and Source have none.
- **What helped one thumb was the key held across a gap:** the side the next ramp is on, not the side it will want.
- **Two better numbers were thrown away.** Turning the view toward the line, or only turning it more easily that way,
  let a thumb that aimed at nothing finish. A test now wiggles a thumb and demands that it never gets a clean run.
- **On Open Hills thumbs are still far behind** for a beginner: 28% with two and 36% with one, against 64%.

## The ladder

![The board of First Light](shots/board.jpg)

Seven surfers have a board for every course and preset, behind Watch and behind the line over Play. It names the one
just ahead of you.

- **Each is a person:** reaction, aim, turning speed, key timing, choice of line, how far they look ahead, how soon they
  are over a mistake, and how calm they stay near a record. Each also has a style and a mistake of their own. Pip holds
  forward and stares at the ramp, Dozer turns too far, Vex takes the greedy line and shakes when it goes well.
- **They practice when you do:** a little every day since your first visit, and a little for every run you make. It
  sticks slowly, with plateaus and bad days, and part of it carries over to the other courses.
- **Talent is a ceiling** that practice approaches and never passes, which a test checks over random people, seeds and
  amounts. Pip and Dozer soon stop getting better. Moss starts as badly, Juno not much better, and both end near Sable.
- **It is all worked out in your browser** from one random number, the date and your count of runs, and kept there. No
  server. The same number, days and runs give the same board.

Clean share and median time in seconds, on the first day and at the ceiling (as if after endless practice). 100 runs
each (40 on Long Water), every one with another seed. The median counts all runs, falls included; "gives up" means that
more than half did not finish in 150 seconds.

<!-- ladder -->

| Course      | Preset | When      | Pip          | Dozer        | Moss         | Juno         | Vex        | Sable      |
| ----------- | ------ | --------- | ------------ | ------------ | ------------ | ------------ | ---------- | ---------- |
| First Light | Easy   | First day | 0%, gives up | 0%, 90.9     | 0%, 131.9    | 26%, 40.4    | 100%, 18.7 | 100%, 17.1 |
| First Light | Easy   | Ceiling   | 20%, 44.8    | 57%, 21.6    | 100%, 16.5   | 100%, 16.8   | 100%, 17.1 | 100%, 16.7 |
| First Light | Source | First day | 0%, gives up | 0%, 130.4    | 0%, gives up | 12%, 52.4    | 61%, 17.8  | 93%, 16.9  |
| First Light | Source | Ceiling   | 3%, 60.7     | 32%, 19.8    | 97%, 17.6    | 100%, 17.6   | 85%, 16.3  | 93%, 16.5  |
| First Light | 1.6    | First day | 0%, gives up | 0%, 121.0    | 0%, gives up | 9%, 46.4     | 70%, 16.9  | 94%, 16.5  |
| First Light | 1.6    | Ceiling   | 2%, 52.1     | 31%, 19.5    | 100%, 17.3   | 100%, 17.0   | 88%, 16.0  | 100%, 16.2 |
| Long Water  | Easy   | First day | 0%, gives up | 0%, gives up | 0%, gives up | 0%, 135.7    | 55%, 45.7  | 100%, 39.3 |
| Long Water  | Easy   | Ceiling   | 0%, 130.1    | 5%, 62.8     | 100%, 41.7   | 100%, 39.9   | 100%, 38.7 | 100%, 39.1 |
| Long Water  | Source | First day | 0%, gives up | 0%, gives up | 0%, gives up | 0%, gives up | 28%, 48.4  | 73%, 36.3  |
| Long Water  | Source | Ceiling   | 0%, gives up | 0%, 64.5     | 85%, 39.0    | 78%, 37.8    | 63%, 34.6  | 85%, 35.2  |
| Long Water  | 1.6    | First day | 0%, gives up | 0%, gives up | 0%, gives up | 0%, gives up | 30%, 46.0  | 93%, 36.5  |
| Long Water  | 1.6    | Ceiling   | 0%, gives up | 3%, 60.2     | 95%, 38.3    | 98%, 37.5    | 83%, 35.6  | 98%, 36.1  |
| Open Hills  | Ski    | First day | 56%, 53.8    | 72%, 41.2    | 58%, 49.7    | 67%, 38.5    | 79%, 36.7  | 90%, 34.9  |
| Open Hills  | Ski    | Ceiling   | 78%, 39.6    | 82%, 36.0    | 90%, 32.7    | 94%, 33.6    | 93%, 33.6  | 98%, 32.5  |

<!-- /ladder -->

### Alien

Alien does not react. It plans: it plays the same simulation forward from thousands of moments at once, keeps the most
promising, and goes on until one is over the line. It gets no other physics and no other input than a player, one view
angle and one set of keys a step, and never uses the checkpoint key. The runs it found are lists of steps in
`src/ladder/plans`, and a test replays every one and checks its time to the millisecond and that it never falls. In
the game it starts with its first idea and gets to the best as you play.

<!-- alien -->

| Course      | Preset | Expert bot | Alien   | Ahead by | Not under | In the air |
| ----------- | ------ | ---------- | ------- | -------- | --------- | ---------- |
| First Light | Easy   | 20.00 s    | 12.91 s | 35%      | -         | 77%        |
| First Light | Source | 18.18 s    | 13.12 s | 28%      | 8.3 s     | 49%        |
| First Light | 1.6    | 17.81 s    | 13.51 s | 24%      | 8.5 s     | 61%        |
| Long Water  | Easy   | 42.45 s    | 26.30 s | 38%      | -         | 81%        |
| Long Water  | Source | 37.95 s    | 27.00 s | 29%      | 13.8 s    | 53%        |
| Long Water  | 1.6    | 38.12 s    | 32.59 s | 15%      | 14.0 s    | 68%        |
| Open Hills  | Ski    | 32.04 s    | 16.66 s | 48%      | -         | 85%        |

<!-- /alien -->

- **"Not under"** is a bound for a run that comes over the start line where Alien does and as fast. It is not a time
  anybody could reach. It takes the shortest path past the checkpoint lines, a perfect strafe at every step, and all the
  height of the course turned into speed at once, and it forgets that only a ramp can do that. A test checks that Alien
  never has more speed or a shorter way than this allows. Somebody who starts faster could be under it.
- **Easy has none.** The strafe assist pushes too, and with it the sum says nothing of use. Open Hills has the jet.
- **Alien's runs are the best found,** not the best there are. How much is left between them and the bound is not known.
- **It skips no ramp.** It may, and the search tried: a run that flew past the last ramp of Long Water was once the best
  and is not any more. What wins is speed. On Long Water, Easy, it reaches 3,446 units a second, and only touches each
  ramp to turn: four fifths of the run are in the air.
- **No hand could play them.** Alien turns its view by any angle from one step to the next, which the rules allow and a
  wrist does not. Watching it, the camera looks where it goes instead.
- **It uses the time before the clock.** The clock starts at the platform's edge, so what comes before is free, for you
  as well. On Easy and Source it circles on the platform and hops up to speed. On 1.6, where hopping is punished, it
  jumps off the side and falls beside the platform first: it crosses the line 210 to 260 units down and falling fast.
- **On Open Hills** the jet gives more the faster you already rise. Alien leaves the ground 7 seconds before the finish,
  climbs 7,800 units and comes down behind the line.

## Where it goes: pure surf, taught properly

Eddie was shown three directions on 2026-12-25 and said: "I lean 1 for purity". Number 1 was pure surf, taught properly.
What follows is a session's reading of that, not his words: **the ramp, the speed and the line are the game, and nothing
goes in that takes attention away from them.** Every choice is held against that sentence. He can change it with one
word.

**The first hour of somebody new**, as it should be:

1. **The first minute: you surf.** One press, a ramp under you, one key or one thumb. Nothing to read but the one
   line that says what to do now.
2. **The first ten minutes: you know why you fell.** You see where you will land before you get there. A fall says in a
   few plain words what did it, and within a second you are surfing again, on the ramp you fell from.
3. **The first half hour: you stop looking at the words.** First Light without a fall, then without the help. What is
   left is how it feels: the lean, the wind, and the quiet between two ramps.
4. **The hour: you want one more.** Your own ghost is half a second ahead, and you know where you lost it.

**In this order.** Each only when the one before it is good:

1. **The first hour on the courses that are there:** the landing, the reason for a fall, and the way back. Built, and
   measured with bots only.
2. **The surfing itself, with nothing added to the screen:** speed, wind, the sound of the ramp, the camera, and the
   moment a transfer lands clean. Built, and felt and heard by nobody yet.
3. **Short courses, daily ghosts and medals:** the plan is `docs/SHORT.md`. Not built: it waits for somebody who is not a
   bot to say that the first two are good.

What is listed under "Watching" as not built waits behind these.

**Left out:**

- A trick, a score, a combo, a pickup or a boost in the timed game. Speed comes from the line or not at all.
- Anything more on the screen while you surf. A word or a mark comes when it helps, stands in the world where it can,
  and goes away again.
- Help that plays. Help shows and steadies; the player surfs.
- **Hills into ramps** and **skis and discs**, the other two directions. The first splits the camera, which steers in
  surf and is free on skis. The second needs networking, balance and players before it is any fun.

**Open Hills, Dare and Flow stay as they are.** Purity argues against Open Hills and Dare, so this is a proposal, and
his to decide:

- **Open Hills:** move it behind every new surf course in `PLACES`, so that it stays last, and build no more on skis. It
  is a different game on the same core.
- **Dare and Flow:** take Dare out of the menu, as Guide is, and keep the address. It asks you off the line. Flow is the
  line, lit, and could stay as a way to learn it.

## Choices made without asking

- **"Trials, especially Ascend" is read as Tribes: Ascend,** following your later message, so skiing is a second model
  and not a surf mode.
- **The 1.6 preset uses the surf server's air acceleration, 100,** not the stock 10.
- **The ramp bug is acted out by a seeded die,** at odds I picked, because this collision code does not have the fault.
  It is off in the 1.6 preset, for want of a source.
- **The player is an upright cylinder** and cannot crouch.
- **A best run counts only for the exact settings it was made with,** and so does a board. Before you have a run, the
  ghost is the bot.

## Not checked by anyone yet

- How it **feels** with a real mouse or a real thumb. Everything was tuned with bots and by reasoning.
- **A real phone.** The touch controls were played in Chrome with emulated phones and real multi-touch events. Safari's
  own habits, the notch, the heat and the frame rate are untested.
- **A real controller.** Only a made-up one.
- The people on the ladder. Their limits are set by hand to be believable, not measured from players.
- Speed on a real GPU. The pictures come from a software renderer.
- The sound. It has never been heard.
- A person finishing a run. A script did, through keyboard and mouse events in the browser: 20.06 seconds, no falls,
  saved as the best, and raced as the ghost after a restart and a reload.

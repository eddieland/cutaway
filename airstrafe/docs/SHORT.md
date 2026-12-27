# Short courses, daily ghosts and medals: a plan, not built

A session's proposal of 2026-12-25, for Eddie to change or throw away. It waits until somebody who is not a bot says that
the first hour and the feel of the surfing are good. Nothing here is in the game.

The sentence it is held against is a session's reading of his "purity" (README, "Where it goes"): the ramp, the speed and
the line are the game, and nothing goes in that takes attention away from them. So all of it happens before a run or after
it, and nothing of it is on the screen while you surf.

## Why

- **The step from First Light to Long Water is too high.** On Easy the beginner bot falls 0.5 times in a run of First
  Light and 5.5 times on Long Water (`npm run falls`).
- **There is one course to master in twenty seconds.** After that, what is left is the same twenty seconds.

## 1. Three short courses between the two (first)

Made by hand, 12 to 20 seconds each, three or four ramps, and **each about one thing**, named by the place and not by the
lesson (the names here are only for this plan):

| Course       | The one thing                          | Made of                                               |
| ------------ | -------------------------------------- | ----------------------------------------------------- |
| The bend     | Turning your view with a curved ramp   | Three ramps that turn 45, 60 and 75 degrees           |
| The long air | Aiming across a gap                    | Straight ramps, gaps of 600, 900 and 1200 units       |
| The thin one | Holding a line on a steep, narrow face | Ramps 260, 230 and 200 wide, at 54, 55 and 57 degrees |

- **Where:** `PLACES` in `src/app/lists.ts`, between First Light and Long Water. That is the middle of a list where new
  things go at the end: on purpose, because they are steps between the two. Three more dots, no new row.
- **The home check** (`tools/home.ts`) pretends two courses more and expects Long Water one swipe after First Light. Both
  have to change. Above seven places the dots become a number (`MOST_DOTS` in `src/app/home.ts`), which may have another
  height: give `.marks` a fixed one first.
- **Done when:** the hand of `npm run teach`, which does only what the screen says, falls more often **per ramp** than on
  First Light and less often than on Long Water. On Easy, with the lights, that is 0.005 and 0.24 today. The courses go
  into `ROWS` in `tools/teach.ts`, and need a `startHint`, or the coach says nothing.
- **What no bot can tell:** whether a course teaches, because a bot does not learn, and whether it is fun a tenth time.

## 2. The course of the day (second)

One course for everybody, drawn from the date and gone tomorrow. No server: the date is the seed.

**Tried once, in a script that was not kept:** forty courses of three ramps, each 3200 to 4600 units long, with bends of
up to 60 degrees and gaps of 260 to 620. Eight beginner runs and four of each other bot on every one:

| Preset | Beginner clean | Regular clean | Expert clean | Expert's time  |
| ------ | -------------- | ------------- | ------------ | -------------- |
| Easy   | 76%            | 98%           | 100%         | 14.1 to 16.6 s |
| Modern | 49%            | 77%           | 96%          | 12.5 to 15.3 s |

So courses can be drawn that can be ridden. Whether they differ enough to be worth coming back for, a bot cannot say.

- **The core gets a number, never a clock.** The app reads the date, in UTC so that a day is the same day everywhere. A
  new kind of draw gets a new version number, or yesterday's ghosts break.
- **A course is tried before it is shown,** on every preset, because a preset changes the ramps, with several runs each and
  a least share for the beginner on Easy. One clean run of the expert is too little: on Modern it fell in one of four on six
  of the forty, and the beginner's share of clean runs went down to 38% on Easy and 13% on Modern.
- **The numbers that passed are committed as a file,** for a year ahead, and no build works them out again. Or a change to
  the bot would swap the course of today under a best that somebody has. A best is kept under the drawn number and its
  version, not only under the day.
- **The ghosts of the day** are the bot, your own best, and the people on the ladder. Not Alien, whose runs are worked out
  beforehand, unless somebody does that for every day too.
- **A friend's ghost, as a link** (only if the day itself is good): a run is a list of inputs. Packed, and as text, a bot's
  run of 19 to 25 seconds is 1.9 to 4.5 kB, which is long for a chat. It would work without a server, and only between two
  games of the same version.
- **Where:** one more place, "Today", at the end of the surf courses.
- **Not in it:** a streak, a reminder, or a count of days missed. Those pull at a player from outside the ramp.

## 3. Medals (last, and maybe never)

- **What they are:** bronze is home without a fall, silver is the regular bot's time, gold the expert's, on the exact
  settings. Each is the median over a fixed set of seeds: single runs of the two overlap. On the forty courses above silver
  and gold are about a second apart on average, and on one of them not at all.
- **Where:** in words that are there already, in the line under the time ("A first time to beat"). No new row, no picture
  over the ramp, and nothing in the air.
- **Why last:** the ladder already gives you somebody just ahead of you, with a ghost to follow. A medal says less than
  that. Build them only if people stop racing the ladder.

## Traps for whoever builds it

- **It must not touch** the core's steps, First Light, Long Water and their stored runs.
- **A new course is more than its entry in `src/core/courses.ts`.** It also goes into `CourseId` and `makeCourse`
  (`src/core/play.ts`), where an id nobody knows quietly becomes Long Water, into the list in `loadWorld`
  (`src/app/store.ts`), or the practice on it is lost at every reload, into the hints for a thumb and a controller
  (`src/app/words.ts`), and into `DARES` (`src/core/sparks.ts`). `CourseId` is a closed list, which a course named by a
  day does not fit.
- **`src/app/store.ts`:** a best counts for the exact course and settings. A day's best and its board are kept under the day
  and thrown away after a week, or the browser's storage fills up.
- **Each new course** needs a row in the README's tables, a run for Alien (`npm run alien`) if the ladder is to have all its
  people there, and a look on a phone.

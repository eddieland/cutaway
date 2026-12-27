# Mira opens the west lodge

Start in Bellwick with Nell or [go straight to Mira](http://localhost:5173/?lodge) with the development server running.
The short start has its own continuing visit. On the ordinary road a lamp installed before this change still burns.
There is no need to make another ladder.

## The view from the road

Before building, I drew the changes from the spot where the ladder stands. Keep the lamp high on the right and the
ladder in the middle. Smoke shows up against the sky. Put the light and the bowls together on the left. Leave room
beside the door for two callers.

![Study with the stove, supper window and open lodge in sun and at night](lodge-study.jpg)

The same six views in the running game are here at [1440 × 900](lodge-road.jpg) and
[390 × 844](lodge-phone.jpg). I changed the sky for each pair and kept the player at the foot of the ladder.
The game keeps the roof watch and cart rope. The door swings out into the road until the last delivery. At
night the callers stand on the right, leaving Mira and the supper window visible on the left.

## What changes hands

| Mira needs | One long, quiet trip | The other way |
| --- | --- | --- |
| Fire till morning | Cut five logs at the blasted oak. Bank them in the stove. | Climb, cut and twist on the double ring. One braid lights her peat. Nell offers 14c for that braid while her order is open. |
| Supper | Fish for four bream by the south bridge. Cook the chowder upstairs. | Buy two rolls at Pell’s oven for 9c. One plain roof wick pays for the pair if Nell still needs it. |
| A door that shuts | Four logs and a strip of bark at Crook oak. Shape the bar at the jig and take it back on one shoulder. | Bring Brinehand’s Salt bell from the north gate. Hanging it as a counterweight spends the trophy. |

The ordinary trips take no coins and need no fight. One press starts a whole cut or catch. A tug near the end of a
cast can bring a fish in early. Leaving the line alone still lands the catch. The jig and the house take their inputs
on the last tick. If you set the bar down, it stays there. A fall with it on your shoulder costs it.

Taking up the fuel work after dark stretches the remaining night over sixteen minutes. Opening restores the
ordinary sky immediately. Walking, work, combat and sound keep their 600 ms tick. She stays if you miss the night.

## Coming back

The chest keeps goods at the lodge, including loose finds. Tools stay in the bag. A withdrawal takes as much of one
kind as fits. Choose the bed to start the next idle visit here. A saved trip or unfinished work still resumes.
Mira buys two bream for 8c once a night, from 18:00 to 06:00. A 7c roll leaves a new fisher one coin. Eat it from
the bag to cover three tiles a tick for sixty steps. A long load still travels one tile a tick.

## Two walks from Nell

I played the original ladder on both screens first. Two fresh helpers then tried the new road in turn. They had
the live game, screen and controls, with the clock stopped between inputs and a way to advance through a walk or
job. This checks what a player can read. It misses the feel of a real minute waiting at the bench.

- **Touch, 390 × 844.** At 63 seconds the player knew Mira needed heat to open and had twisted a wick. Nell’s
  higher bid briefly made the work sound like hers. The fishing camera went behind a tower. The player took a
  fifth bream because the return choice said nothing about the four already caught. The twist now names Mira,
  the view looks back from the water and the return shows the catch. The satchel shows even a zero purse.
  After a lost fight the player made the bar, opened at 8:05 and tried the bed, chest, sale and roll.
- **Mouse, 1440 × 900.** The player chose logs at 56 seconds. The roof sounded like another trip to the lamp,
  the customer was unclear and dawn came before the logs. The choice now names braiding, Mira names carters
  and that first night lasts longer. The player opened at about 8:15, stored fish, woke here after leaving for
  the bridge, and timed a trip six seconds quicker after eating. The chest now explains why tools stay out,
  giving up the bed has less prominence, and Mira says when she will buy another pair. The repeat cast stops
  at two. A reload during a slow screen capture kept the first catch.

On the final quiet route from Nell, choosing immediately opened at 8:12. With six seconds to think per choice
the door shut at 9:48 and the first paid meal came at 11:48. Ten seconds gave 10:52 and 13:05. Those are scripted
game times, including a wait for buyers if needed. The two consecutive stretches of cutting and shaping bar
timber remain the quietest part. A practiced player can beat these times by a great deal. In a stepped touch
run from the lamp I used a braid, sold a plain wick to pay for supper and won the bell, opening in just over
two minutes with the fight orders known.

## Checks

Run `node --test src/west/*.test.ts` for the road or `npm run check` for the whole town. The tests cover both
routes, a full pack and last coin, missed and extra fish, unfinished work, the old lamp save, the separate
dusk start, storage, a night’s trade and the bed.

## Drawing cost

For the production route I advanced Chromium by 1/60 s per callback at pixel ratio one with 1,200 residents.
I counted indexed and instanced draws including shadows, skipping rasterization for this long run. From Nell I took
the long trail, banked logs, cooked fish, fitted the bar and spent 25 seconds at the open house. Then I slid home,
sold a wick and made another fishing trip. The peak includes the return through the square.

| View | Frames | Peak calls | Peak shadows | Open house peak |
| --- | ---: | ---: | ---: | ---: |
| 1440 × 900 High | 38,175 | 146 | 76 | 97 |
| 390 × 844 Low | 38,175 | 118 | 66 | 67 |

I measured timing separately with drawing enabled on an open evening save, discarding six frames and sampling
the next 24. SwiftShader shared the host with the route check. The callback covers simulation and submission.
The interval comes from successive animation frame timestamps.

| View | Peak calls | Callback ms, median / p95 | Frame interval ms, median / p95 |
| --- | ---: | ---: | ---: |
| 1440 × 900 High | 88 | 8.95 / 36.2 | 5,633.05 / 6,833 |
| 390 × 844 Low | 61 | 5.1 / 15 | 633.3 / 800 |

The route stayed under 150 calls. Software rendering missed the 16.7 ms target at both sizes. Frame pacing and
audio latency on a device are still unmeasured. This uses the existing twelve-voice mixer.

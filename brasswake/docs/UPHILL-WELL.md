# The Uphill Well

Choose **Map → The Uphill Well** in Bellwick, or walk north of the sun needles in Ochre Reach to (43, −13).
Open `/?boss=well` to start beside the trough on a separate visit. **Walk on** stays open before the fight,
during a stroke, between stages and after a fall.

[![Board 14 beside the running game, with the wheel pumping sand and then water](road/well-study.jpg)](road/well-study.jpg)

On the left are the player study and the wheel at rest from board 14 at `3e1c7dd` on `references-creatures`.
On the right are details from the [approach](road/well-offer-1440.jpg) and the [first water](road/well-water-1440.jpg).
Board 15 sets the height at 14.16 world units. Board 16 puts the warning low enough to read when the hands leave the frame.
The wheel has spent a hundred years lifting sand. Wait beside it and watch a hand reach down to check the spill.

## Read the hanging gauge

The eight paving stones run from 0 to 7. You start on tile 4. The wheel stays planted on 6. You borrow Blade, Bow,
Spark and two rolls. Light gives 30 health and mail gives 35. Bow stays out to start. Your satchel and
anything on your shoulder come back intact.

One order per tick, **600 ms**. Press once, wait for the step, then press again. Before the tick turns,
a different order replaces the queued one. The same order clears it. The line above the controls shows the gap after
that step. The face under the axle gives the target, time left and the order to take.

| Seat the rim | Take the cast | Backwind | Water |
| --- | --- | --- | --- |
| ![Gap pointer](road/well-roll-390.jpg) | ![Spark stamp](road/well-stamp-390.jpg) | ![Bow and a pointer on the second catch](road/well-catch-390.jpg) | ![Clear water and the walk home](road/well-water-390.jpg) |

1. **Seat the rim.** Match the pointer at contact. Back widens the gap and Close narrows it. A stop at 2
   breaks up the long crossings between 1 and 3. Keep Bow in hand or Blade will walk you back in.
2. **Take the cast.** Hold the tool on the stamp when the palms meet. Every set of three stamps uses all
   three tools. Even a miss counts if you held the right one.
3. **Backwind.** Match both marks for the catch, then return to Blade at gap 1 for recoil. Blade will close
   the gap for you. The pawl takes up the slack and resets the swing. Attempts on ticks 3, 6 and 9 charge
   Flare. Leave a closed slot to the ordinary swing. For a [split](road/well-split-1440.jpg), arm Flare once it is ready. Both land
   on tick 12. Eating delays a swing by one tick, so keep a roll for a catch or a rest.

Each stage seats eight buckets. The first four take one mark each before any recoil. From the fifth,
the gauge shows **1/2** and **2/2**. Finish both marks in order to keep the bucket. The second catch
changes both tool and gap. In the first half the slot shows five ticks early. In the last half it stays covered until two ticks remain.

| Stage | First four buckets, ticks | Last four buckets, ticks | Total ticks |
| --- | --- | --- | ---: |
| Seat the rim | 10, 8, 7, 7 | 7+5, 6+5, 6+4, 5+4 | 74 |
| Take the cast | 7, 6, 6, 5 | 5+4, 5+4, 4+4, 4+3 | 57 |
| Backwind | 8 then 12 each | 6+5 then 12 each | 172 |

Two rests of eight ticks bring a clean turn to **319 ticks, or 3 minutes 11.4 seconds**. The drawing
allowed six minutes. I kept the long recoil where the three swings matter. A pointer or a stamp gets
a shorter stroke. A change of mark makes the second half harder even with the same loan.

A wrong stroke costs four health and repeats the bucket. The ninth slip breaks the attempt even with
health left. A roll restores eight. On a [fall](road/well-fall-390.jpg), the line tells you what you did.
**Retry** borrows a fresh kit at the start of the stage you reached. That stage also survives walking
away or reloading.

## The road afterwards

The wheel brakes, turns back and throws water into the empty trough. A drop takes the pointer’s place.
The water runs down to the east road on every return. The axle bush goes into your satchel. If all
twelve places are full, free one and take it from the trough. It can wait through a reload.

**Walk to the rigger** goes to Bellwick. If you already walked on, the same trip is at the top of
the map while you carry the bush. Give it to the rigger once. Look at the town well to see the
[repaired spindle](road/well-pulley-1440.jpg).

The separate visit uses `brasswake.well.1`. The ordinary road, lodge and Rutsow keep their own saves.
The bush comes after the cap truffle. Old satchels and chests keep their positions and counts.

## Two first meetings

Two helpers played without the drawings, rules or source. They said what they expected before giving
orders. Each used Chromium with the game clock held between inputs, screenshots and visible text.
The times are game time. These runs tested what the marks meant. They leave live reaction time and
physical touch accuracy open.

**Linn, touch at 390 × 844 with reduced motion**

> I now see Gap 3 and “Back · 1 step” in the middle, Gap 2 at the bottom. I take the middle as my target and the bottom as my own position.

> Two quick Close taps canceled the first step, leaving me at gap 3. That’s the clearest mismatch so far.

> Stage 2 rest screen shows a sword next to “Match each stamp”. I think that’s a cue to switch to Blade before the next bucket, so I’ll tap Blade now.

> Skipping “Flare now” cost 4 HP and a slip, with a clear message about missing the split slot.

Linn deliberately missed a stamp and a split, ate both rolls, finished with 35 health in 216 seconds
and delivered the bush. The crowded Answer button had no use against a ratchet. I left the bells in
the kit and made room for seven controls. Only recoil shows charge. The rest now shows an hourglass.
The victory panel and the phone map both offer a walk home.

**Ash, mouse at 1440 × 900**

> The sign above me has a down arrow pointing toward the middle of three gold blocks. I guess I'll need to dodge that middle lane by moving closer or farther.

> Oops. Back erased the Bow switch, now I'm at Gap 2 → 1 with Blade. I finally understand only one input can be queued.

> The first half of each stage has been easy enough that I feel like I have to wait around, but here I'm going to have to pay attention.

> Three ticks later the water fills the trough, bright turquoise with little splashes. That payoff feels great.

Ash finished with 30 health and no slips in 201 seconds, then delivered the bush. Both helpers read
“Press” as an instruction and tried to queue two orders. The offer now says to match the gap, “Stamp”
names the tool stroke and “once per tick” replaces “2 steps”. A queued order says how to clear it.
I cut 16 ticks from the early stages after these runs. The tool screen offers light or mail since
weapon levels make no difference. I also raised the view over the market awnings and gave the new
pulley a close look when the rigger fits it.

## Four ways to play

Run `node --test src/beasts/well.test.ts` to print the table. Each cell uses the same 6,000 starts
from stream 631 as [Rutsow](RUTSOW.md), cycling Blade, Bow and Spark 2,000 times each. The offer
itself always starts with Bow. The test includes all five road loans. A fall, a slipped chain or a
fight unfinished at tick 600 loses. There are 120,000 fights.

| Loan | Click and eat | Last tick | Miss 32% | Read every tick | Winning ticks with misses, min / median / p95 / max |
| --- | ---: | ---: | ---: | ---: | ---: |
| Starter | 0 | 0 | 5,989 | 6,000 | 319 / 345 / 398 / 464 |
| Level 15 light | 0 | 0 | 5,989 | 6,000 | 319 / 345 / 398 / 464 |
| Level 40 light | 0 | 0 | 5,989 | 6,000 | 319 / 345 / 398 / 464 |
| Level 15 mail | 0 | 0 | 5,989 | 6,000 | 319 / 345 / 398 / 464 |
| Level 40 mail | 0 | 0 | 5,989 | 6,000 | 319 / 345 / 398 / 464 |

The clicker leaves swings on automatic and eats when down eight. The last-tick reader waits for the
last tick of each stroke to act. A crossing can take two or three orders. The other readers take
the tool, step to the mark and arm Flare only for a visible split. One loses each order with
probability 0.32, independently each tick. The other wins all 30,000 fights in 319 ticks.
A separate test follows the actual words on the gauge through every stage.

## What fits in the frame

The hoop, eight buckets, arms and hanging gauge use **1,856 of 1,948 triangles**. Each elbow follows
two fixed lengths between the axle and a palm. A seated bucket moves the wheel one spoke. A slip lets
it fall back. Sand breaks away from the descending lips. The paving, dust, water and loose bush are
separate. Reduced motion keeps the camera and ground still.

| Player view | Peak calls at the Well | Of those, shadows | Peak through the repair | Peak shadow calls through the repair |
| --- | ---: | ---: | ---: | ---: |
| 390 × 844 Low | 55 | 28 | 116 | 66 |
| 1440 × 900 High | 70 | 37 | 149 | 82 |

Chromium, WebGL 2, software rendering, pixel ratio 1 and 1,200 residents. The long count intercepted
draw calls without executing them, advancing 36 callbacks per tick for all 319 ticks at each size.
The budget is 150 calls including shadows. Separate rendered runs covered the approach, all three stages,
the reversal, the trip to Bellwick and the repair. The phone run also covered reduced motion, a fall,
retry and a reload at the second stage. Frame speed, touch timing and sound latency still need a device.

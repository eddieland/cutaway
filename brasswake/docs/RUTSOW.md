# Rutsow on the east road

Open `/?boss=rutsow` for a visit starting beside her with the level 15 light kit. From Bellwick, choose
**Map → East road · Rutsow** for the regular walk and starter kit. **Walk on** goes east past the ruts.

[![The study beside the running game, with a traveller and the two-tick warning](road/rutsow-study.jpg)](road/rutsow-study.jpg)

The left-hand pictures come from board 09 at `3e1c7dd` on `references-creatures`. The right-hand pictures
are details from the [offer](road/rutsow-offer-1440.jpg) and [charge warning](road/rutsow-turn-1440.jpg)
at the player’s camera. The east road puts her at (34, 0) in Ochre Reach, across the island from the proposed
west lodge site. I took the scale from board 15. At rest the ear tips reach 2.83 world units beside a traveller
of 2.16 and Brinehand at 5.7.

## A wheel a week

Hobb walks between the shafts of his cart. He swings clear of the ruts on each trip.
“That detour costs me a wheel a week.” Watch for 36 seconds to see her turn the dirt, chew a red cap,
wallow and fold her legs to sleep. Walk away and she keeps doing it.

| Choice | What to do | What remains |
| --- | --- | --- |
| Fight | Catch her in her own bank and strike while she pulls free. | New boards across both wheel tracks. Hobb saves you a cap truffle. If the satchel is full it waits on the road. |
| Drive off | Press **Close** into reach during each opening. One push per stop. | After 13 pushes or when her nerve runs out, she goes to the hollow alive. Search the holes for a cap truffle. |
| Lead with caps | Check the trail from the verge into the hollow, then lay it. There is no bout. | The trail stays. She roots beside the caps. Search the old ruts for a cap truffle. |

In each case the cart finishes any detour already underway, then takes the straight road. Take the truffle to
Pell at the market. He puts it under a loaf and gives you a hearth roll. This leaves his timber budget alone.
The loan pays for the fight, even on a fall. A saved visit remembers the road, the search and the trade.
Reloading during a bout returns you to the road with the loan put away.

The map shares Bellwick’s normal save. The direct start keeps its own visit in `brasswake.rutsow.1`.
A fresh browser profile lets you try another ending. Older bags and lodge chests gain an empty place in
the item list for the truffle. The twelve-place carrying limit stays the same.

## Where to put your boots

| Two ticks left | One tick left | After the stop |
| --- | --- | --- |
| [![Head turned, curl above the back](road/rutsow-turn-390.jpg)](road/rutsow-turn-390.jpg) | [![Boots on the bank, one more step left](road/rutsow-ready-390.jpg)](road/rutsow-ready-390.jpg) | [![Head against the broken sod](road/rutsow-open-390.jpg)](road/rutsow-open-390.jpg) |

The [road contest](../src/beasts/road.ts) borrows the [same exchange](COMBAT.md), eight stones, automatic
swings, four draws of the dice per tick and Hoof as the [north road](BEASTS.md). One tick lasts 600 ms.
The two strokes share the ordinary forecast and resolver. The charge needs the position of the bank in both.

* **Turn a sod.** Her nose lifts, then the tusks dip. Back on tick 4 with Blade. The tusks deal 6 up close.
  She throws earth to your boots, at least two stones out from her. The bank stays where it landed.
* **Charge.** On tick 7 her head turns, legs brace and the curl clears her back. On tick 8 the snout drops
  farther and the tail stands upright. The arrows end at the crest. Put the ring on the shield side.
  With Blade, let the knife take you in after the dig, then press **Back** for tick 8 and again for tick 9.
  Each press orders one step. With Bow you can often wait and take a single step behind the bank.
* **Contact.** Both sides step first. If the bank lies between you, she hits it for 20, breaks the sod
  and spends the next three ticks stuck. Each swing in reach lands for five extra damage. Otherwise she
  reaches you for 12, even on the crest. Answer can strike first. A surviving sow still gets her charge.
  After a stop the next dig is on tick 16. Without a stop it is on tick 13.

Try two bow openings. Stay on stone 2 through the dig and her bank lands on 2. Close on tick 3 instead
and it lands on 3. Back to 2 on tick 8 in the second run. Both runs now reach the last tick with boots on 2 and
Rutsow on 5. In the first run she hits you. In the second she hits earth.

## Two first meetings

Two fresh helpers got the game without the brief or the design notes. Each could see the screen, press controls
and advance time. They played muted, with pauses between views. The first build had 495 health and no damage
from the collision itself.

* **Touch, 390 × 844, reduced motion.** Birch expected a charge when the curl rose, then a free strike behind
  the mound. “Hold” sounded like a long press. Two steps worked and a Flare dealt 17. Birch wondered whether a
  bell could block the charge and why some strikes showed zero. A single late Back left 4 health on the crest
  against a hit of 12.
* **Mouse, 1440 × 900.** Elm expected to cut up close and then take shelter. The warm hover on Back looked
  like a continuing order. Elm stopped three runs, traded a hit for a Flare and eventually stayed on the crest
  with 8 health. Both players understood the sentence about needing one more step.

The first curl looked raised even at rest. I lowered it, made the stalk swing up without stretching the loop,
cleared the eyes under the brow and moved a post out of the warning. The last part of the run now ends on
contact. The sign shows steps to shelter before the hit. A check marks a queued order, hover outlines the
button, Wait means no input, and a failed swing says whether it missed or fell short. The bell hint explains
priority and the result explains the loan. I checked the revisions with scripted touch and mouse runs.
These observations cover reading the screen with the words visible. Human reaction time remains unmeasured.

## Three readers

Run `node --test src/beasts/rutsow.test.ts`. As on the [north road](NORTH.md#wins), each cell uses the same
6,000 starts from stream 631, cycling Blade, Bow and Spark 2,000 times each. A mutual fall or a fight still
going after tick 300 loses. There are 90,000 fights in this table. Time columns cover the two-tick reader.

| Loan | Click and eat | Last tick | Both ticks | Winning ticks, min / median / p95 / max | Median seconds |
| --- | ---: | ---: | ---: | ---: | ---: |
| Starter | 0 | 4,000 | 6,000 | 213 / 237 / 262 / 287 | 142.2 |
| Level 15 light | 0 | 4,000 | 6,000 | 198 / 222 / 249 / 273 | 133.2 |
| Level 40 light | 0 | 4,000 | 6,000 | 156 / 178 / 207 / 227 | 106.8 |
| Level 15 mail | 0 | 4,000 | 6,000 | 198 / 222 / 249 / 273 | 133.2 |
| Level 40 mail | 0 | 4,000 | 6,000 | 156 / 178 / 207 / 227 | 106.8 |

The clicker eats when down eight. Both readers avoid the dig, leave room to back up, use Flare and eat
when hurt. One reacts to the charge only on its last tick. Every one of its Blade starts fell.
The other checks where the automatic step would land on both warning ticks. All 30,000 wins took 93.6 to
172.2 seconds of game time. Making the bank deal part of the damage and raising health to 850 narrowed the
spread between the strongest and weakest kits. A separate test follows the displayed orders across all
weapons and loans for both combat choices. Driving her on every opening takes 154 ticks, or 92.4 seconds.

## Camera and rendering

The sow is one articulated mesh with **1,015 of 1,152 triangles**, including the cap in her mouth.
The field, cart, bank and loose truffle are scenery and props. `src/beasts/camera.test.ts` projects the
coat and sow at three camera angles through all 72 warning frames at 60 Hz, with motion enabled and reduced. Visibility uses the same
four-pixel depth grid as the northern foes. Clearance reserves 124 pixels above and 155 below.
The screenshots include the scenery, interface and crowds. The depth grid covers the two bodies.

| Player view | Spare pixels | Traveller visible | Head visible | Curl visible | Peak calls including shadows | Peak shadow calls |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 390 × 844 Low | 19.1 | 81.2% | 74.0% | 91.3% | 78 | 48 |
| 1440 × 900 High | 93.7 | 79.7% | 75.4% | 95.2% | 97 | 60 |

Chromium, WebGL 2, software rendering, pixel ratio 1, 1,200 residents. The long count intercepted draw
calls without executing them, advancing 7,668 callbacks at 1/60 second per size. The default Blade visitor
followed the prompts to victory on tick 213. The budget is 150 calls. Separate rendered checks covered
daylight, darkness, the walk from the map, falls, all three endings, reloads and Pell’s exchange.
The console reported no errors. Frame speed and sound latency still need a device.

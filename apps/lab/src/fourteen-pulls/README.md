# Fourteen Pulls

Open `/fourteen-pulls.html` on the lab dev server or the built preview. Tap any third of the hall or press 1, 2 or 3.
The first choice starts the clock and the sound. The pause button also gives a short rules reminder and a restart.

## What costs a catch

Seven stops end a visit in the gate's favor. Seven crossings let the crew seat a solid wedge. Even a successful defense
leaves scrap in the next socket. Two defenses in a row make a pieced wedge. It has a seam and slips under the next rope
load. Its catch stays lost. This gives a reason to fight even when the scrap guarantees a lost catch.

- A raised wedge with no line or a slack line leaves its carrier exposed.
- On a recent cut the crew can brace a rescue. Follow the tight gold rope to the hand leaning back. Hitting the carrier
  lets them dive for the chalk. Dropping on the stretch of rope between the two hands also misses.
- At first they can return to the last blow. From the fourth visit they can use either of the last two. Repeated hits
  encourage a return. Three fallen hands leave four runners who scatter on impact, keeping the choice live.
- A second strike breaks a tread and leaves space for one. Rung can lay the ladder even if caught in the act. The middle
  rail can break on a sweep. Hook then needs a stone pier. Pack can brace against the left flood.
- The seventh pin silences the hall for two seconds. All seven heave for three seconds. Any bay then raises all three
  leaves. They rise by themselves after another 4.4 seconds.

The simulation is in `fight.ts`. The transition clock in `round.ts` charges an early tap to the next approach. At seven
decisions the approach shortens to limit long, close visits. The warning always lasts half a second. The frame clock
stops on pause. The effects in `sound.ts` are synthesized locally on first interaction.

## Reproduce the comparison

Run `node --test apps/lab/src/fourteen-pulls/*.test.ts` at the repository root. The tests also run under `npm test`.
Each player gets 1,000 complete fights with seeds 1 through 1,000. The crew and the player draw from independent
streams. The fullest player breaks ties uniformly. The watcher reads the rope pose and the corresponding hand's
position. The imperfect watcher guesses uniformly on one in five decisions, so some guesses are right.

| Player               | Mean visits | Stops per decision | Reached visit 14 |
| -------------------- | ----------: | -----------------: | ---------------: |
| Most bodies          |       7.136 |              22.2% |                0 |
| Left                 |       8.027 |              25.4% |                0 |
| Middle               |       8.026 |              23.3% |                0 |
| Right                |       8.033 |              23.3% |                0 |
| Random               |       7.717 |              33.3% |                0 |
| Cycle 1, 2, 3        |       8.623 |              40.1% |                0 |
| Wedge only           |       8.809 |              41.9% |                1 |
| Imperfect watcher    |      13.993 |              86.6% |              993 |
| Watcher              |      14.000 |               100% |            1,000 |
| Every window expires |       7.000 |                 0% |                0 |

The earliest cycling player averaged 11.232 visits. Excluding both fresh cuts from the draw made the cycle even
stronger. A second problem let the gate catch Rung at the same hole indefinitely. Drawing exposed runs from all three
bays and letting the ladder land on contact closed both shortcuts.

On 70.3% of the watcher's decisions a strictly larger group stood elsewhere. On 96.9% there was a group at least as
large elsewhere, a rope with two ends or Lamp's raised light. This is a count of possible distractions. It cannot tell
us how tempting they are to a person. Three fresh screenshot readers picked the hauler on a tight line and the carrier
on a slack line. The catches were harder to read, so the first visit now explains them between drops.

The timing tests play entire fights, including ignored inputs, both endings and a 7–6 split every visit. A successful
fourteen-visit defense takes six to nine minutes. A gate that drops once and then idles loses in about three minutes.
The next useful check is an unprompted real-phone playthrough, especially the short windows late in a close visit.

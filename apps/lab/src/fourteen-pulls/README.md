# Fourteen Pulls

Open `/fourteen-pulls.html` on the lab dev server or the built preview. Tap a third of the hall or press 1, 2 or 3. The
first blow starts the clock and sound. Pause with the button or P.

Try `/fourteen-pulls.html?visit=9` to start at the ninth visit. Numbers 1 through 14 work. Each fresh run plays out the
earlier visits with perfect defense before showing the first choice. The cuts, wedge seams, last two blows, bandages and
earlier lessons come along. Restarting with the query still present deals another run at that visit.

## Reading the deck

Seven stops send them home. Seven crossings seat a solid wedge. Holding out twice in a row costs a catch too, but the
crew has to make its wedge out of scrap. The seam slips the next time they put the rope under load.

The first choice is the carrier with a raised wedge. Each new gesture gets at most two teaching cues. After that the
line stays empty during the choice. At contact it reports the outcome, including which hand made the attempt.

| Visit | Hand   | What changes                                                                                    |
| ----: | ------ | ----------------------------------------------------------------------------------------------- |
|     2 | Coil   | A straight line can haul the carrier clear. The hand leaning back takes the strain.             |
|     4 | Brim   | A low throw reaches open hands before a pull. The gold wedge is already in flight.              |
|     6 | Lamp   | The lantern can stand in for either a hauler or a receiver. Both hands are busy with the light. |
|     8 | Rung   | A climber takes a second wedge up to the tooth ahead of the runners.                            |
|    10 | Pack   | The water tips the ladder and sweeps receivers away. Pack’s load steadies them.                 |
|    12 | Hook   | An anchor carries the load of a flooded crossing back to a stone pier.                          |
|    14 | Mallet | A hammer already swinging can knock the catch loose first. Watch the footing under the swing.   |

For instance, a low throw can be a feint to Lamp while Coil works the real line. A ladder beats both, unless the water
tips it over. With Pack braced at the foot, the climber can still win. If Hook holds that same ladder by a chain,
cutting the anchor is the way to stop it. The rush after seven decisions shortens the approach. Each choice has at least
930 ms on the clock, then the committed drop always takes 500 ms.

### What survives a visit

- A second cut breaks a tread. The ladder laid across it gives Rung a short route on later runs. The middle rail can
  break on a sweep. Hook uses the outside piers.
- The last two cuts influence the approach and which lines can be pulled tight. The bay hit most often in the last visit
  is a favored starting place and takes the flood from visit ten.
- Blows count against everyone under the leaf. The hand hit most comes back wrapped, less inclined to repeat the
  maneuver and more likely to avoid the hammered bay when free. Ties go to the first one hit.
- The last wedge silences the hall for two seconds. All seven heave for three. Tap anywhere to raise the leaves, or wait
  4.4 seconds and they rise by themselves.

## Reproduce the comparison

Run `node --test apps/lab/src/fourteen-pulls/*.test.ts` from the repository root. The suite also runs in `npm test`.
Each player gets 1,000 complete fights with seeds 1 through 1,000. The crew and player draw from independent streams.
Crowd ties break uniformly. The rope player takes the other end of a taut rope and the carrier otherwise. The reader
uses the positions and gestures in the formation. It has no access to the outcome, history, visit or crew random stream.
The imperfect reader guesses uniformly one time in five.

| Player                    | Mean visits | Stops per decision | Reached visit 14 |
| ------------------------- | ----------: | -----------------: | ---------------: |
| Most bodies               |       7.087 |              19.8% |                0 |
| Fewest bodies             |       8.614 |              39.2% |                0 |
| Left                      |       7.388 |              20.6% |                0 |
| Middle                    |       7.211 |              17.7% |                0 |
| Right                     |       7.241 |              18.1% |                0 |
| Random                    |       7.754 |              33.3% |                0 |
| Cycle 1, 2, 3             |       8.879 |              41.8% |                0 |
| Original carrier          |       8.240 |              28.2% |                0 |
| Rope rule                 |       9.034 |              40.9% |                0 |
| Imperfect reader          |      13.992 |              86.6% |              992 |
| Same reader, 250 ms later |      13.971 |              84.9% |              971 |
| All habits                |      14.000 |               100% |            1,000 |
| Every window expires      |       7.000 |                 0% |                0 |

The rope player lost on visit nine 966 times and ten 34 times. An early version steered too many passes back to the most
damaged bay, letting a single key last almost eleven visits. Spreading the crew also closed a shortcut where the
smallest group was almost always right.

The timing trial runs both imperfect readers on the game clock with identical random streams. Response times are 470–720
ms after the choice opens, then 720–970 ms. The delayed player missed 1.97% of deadlines. Before the rush windows were
widened, a single mistake could start a string of timeouts. The full timing tests include a 7–6 split every visit, no
input, last-moment taps, the 500 ms commitment and both ways of raising the gate.

In 100 pairs with identical histories through seven visits, hitting only left versus only right on visit eight changed
the sequence of correct bays on nine in all 100 pairs. The bandaged hand changed in 73 pairs. A separate test holds the
dice fixed and varies only the gap, the injury or the hammered bay. Across 3,500 decisions on visits ten through
fourteen, 3,214 involved at least two habits. In 1,120 decisions a ladder was out but a different bay mattered more.

### Pictures without the line

Three fresh readers saw only the 390 × 844 first choices on visits 6, 9 and 12, with the line hidden. The first group
got three of nine choices. They followed the lantern, old deck chevrons and the wrong end of the chain. After changing
the throw, ladder, scar contrast and loaded hook, three new readers each chose middle for the receiver, left for the
climber and right for the pier. The seeds were 2, 1 and 12 respectively. Some still read the wedge as a flag. These were
untimed image judgments by agents. The next check is a full run on a real phone, especially a wet ladder in a short
window.

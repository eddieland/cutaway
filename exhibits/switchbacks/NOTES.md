# E6.12 Switchbacks

Teaches: a road is the cheapest path, not the shortest. Put a price on slope and roads wind up valleys and zigzag up
hillsides; make road that exists cheap to travel and separate roads merge into a network. Needs: basic

## Beats

- Hook: five villages on E6.11's island, with its rivers and lakes, joined one road at a time as the exhibit opens.
  Roads keep to the beach and the valley floors and go round the hills. Tap dry ground to found another village, up to
  eight, and its roads find the network. The headline reads "steepest stretch, %": 16 on seed 1, with 354 m of road
  built.
- Reveal: the Lens darkens the ground and shows the search: the cost so far from the village that asked, in alternating
  bands 12 m of level road wide, spreading fast along beaches and built road and slowly up hills. The road it found is
  drawn bold and white, and while a search runs a ring marks the village it started from and the one it is heading for.
- Break it: Price on slope off. Every road is a straight line over whatever is in the way: a third less road, and the
  steepest stretch goes from 16% to 48%. The second switch, Share roads off, takes the discount away: every pair of
  villages builds a road of its own, 476 m against 354 m for the same five villages.
- Play: the price of slope, 1 to 8; what built road costs to travel, 10% to 90% of full price; the seed.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts`: the price of a step, and a cheapest-path search with a heap (`MinHeap`, in `core`, which E6.11's
flood also uses) that can be run a few cells at a time. A step costs its length times one plus the slope price times the
square of its grade over 10%, plus a toll of 30 m for stepping into a river or a lake, and a share of all that when both
its cells already have road. A step steeper than 50% is a cliff and pays 100 km on top.

`src/network.ts`: villages, and a road for every pair of them. A new village asks for a road to each village already
there, in the order they were founded; each road is one search, and what it lays becomes road for the next.

The island, its rivers and its lakes are E6.11's: `drain` from `core`, and the terrain, lake and ribbon meshes from
`gfx`, where both exhibits now get them. three's culling is off, and nothing of three's is the lesson.

Things the brief did not say, or said differently, chosen here:

- _The search reads graded ground._ E6.2's finest octave is a bump two meters wide and half a meter high, so cell to
  cell the raw terrain is 20% to 80% steep almost everywhere, and no price could find a gentle road on it. The search
  reads each cell as the mean of itself and its eight neighbors, as a road's builders would cut and fill. The road is
  still drawn on the ground as it is.
- _"Steepest stretch" is measured over five steps of road,_ about five meters, on the graded ground: a stretch, not a
  step.
- _It is not under 10%._ The brief hoped for a stretch a cart could climb, under 10%. On this island (9 m hills, 64 m
  across) the default prices give 16% on seed 1, 10% on seed 2 and 12% on seed 3, against 48%, 36% and 50% with slope
  free. A hard limit was tried (no step over 10%, then 15%) and made things worse: where no way under the limit exists
  the search stops caring how steep the rest is. The headline's fall by two thirds is the lesson as built.
- _The road is in meters, not kilometers._ The island is 129 m across.
- _Without the discount there is a third more road, not several times._ Five villages on a ring of land mostly want the
  same coast road whether it is cheap or not. On seeds 2 and 3 it is twice the road.
- _Villages a tap founds are not in the URL._ The five each seed opens with are a function of the seed; Start over
  brings them back.
- _A village is joined to every village already there,_ which is what "every pair of villages a road of its own" needs
  with the discount off. Eight villages at most, so that the last one's seven searches still finish in about a second.

## Targets

- Headline: steepest stretch 16% priced, 48% free (seed 1).
- Budgets at risk: script while a road is searched for. The search settles 400 cells a tick; all ten opening roads are
  27,000 cells, 10 to 20 ms of search in Node in total.

## Spikes

None.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number           | CPU ms | GPU ms | Notes                                                                                                                                                                                              |
| ------------------------------------ | ------------------------- | ------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software renderer | 16% steepest              | n/a    | n/a    | Agent's capture, webgl2, shot `hook`. Counts only. 354 m of road, 1 crossing, 26,739 cells searched; 8 draws, 40,900 tris                                                                          |
| Headless Chromium, software renderer | 48% steepest              | n/a    | n/a    | Shot `straight`: slope free. 247 m of road, 0 crossings, 32,333 cells searched                                                                                                                     |
| Headless Chromium, software renderer | 16% steepest              | n/a    | n/a    | Shot `apart`: no discount. 476 m of road, 44,906 cells searched                                                                                                                                    |
| iPhone                               | 15.61 steepest stretch, % | 3.0    | 1.5    | Device pass 2026-12-04, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 21.0 ms; 0 long of 601. Pixel ratio 2.00. road 354, villages 5, fords 1, searched 26,739, drawCalls 8, triangles 40,900 |
| iPhone                               | 15.61 steepest stretch, % | 3.0    | 1.6    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 27.0 ms; 1 long of 602. Pixel ratio 2.00. road 354, villages 5, fords 1, searched 26,739, drawCalls 8, triangles 40,900 |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found

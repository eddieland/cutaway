# E6.13 Keys Before Locks

Teaches: a level's order is designed on its graph. A lock goes on a corridor with no way round it, and its key goes
somewhere the player can already reach, so the level can always be finished. Needs: basic

## Beats

- Hook: E6.5's dungeon with up to three locked doors and three keys, each pair with its own shape and color: diamond,
  cube and pyramid. An explorer walks in, fetches each key in turn, carries it over its head to its door, and reaches
  the far room. Tap, or New, for another dungeon. The headline reads "dungeons that can be finished: 1,000 of 1,000",
  counted over seeds 1 to 1,000 at the current settings, fifty a tick.
- Reveal: the Lens draws the level as its graph above the walls. A room is a ring, with one more ring for every locked
  door that stands before it, in the color of the last of them; a locked corridor is cut by a box in its pair's color; a
  dashed line runs from each key to its door. The rings nest, and that nesting is the order of play.
- Break it: Keys in order off. Each key goes to a room by plain hash, and the headline falls to 328 of 1,000. The
  explorer stops with "stuck: nothing left to fetch", and the rooms nobody can stand in are hatched red. The second
  switch, Locks on bridges off, puts the locks on any corridors of the shortest route: all thousand can still be
  finished, and "locks that can be walked round" counts the doors that order nothing, which the explorer never opens.
- Play: locks, 1 to 3; E6.5's loop chance. More loops, fewer corridors that can hold a lock: at 0.5 a dungeon places
  1.35 of 3 on average.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts`, over the graph of `core`'s dungeon: the exit is the room farthest from room 0 in corridors; a bridge
is a corridor whose closing cuts the exit off, found by closing each in turn; the locks asked for go on the bridges with
the lowest hash, in route order; key k goes by hash among the rooms that are reachable with locks k and after shut and
were not with lock k-1 shut. `solve` walks every (room, keys held) from the entrance and is the proof.

`src/explorer.ts`: the explorer's rule (exit if it can, else a key it can walk to, else a door it holds the key to, else
stuck) and its walk over the tiles by `sim`'s flow field, with a shut door as a wall. A test checks that the rule
finishes exactly the dungeons the solver says can be finished.

three's culling is off, and nothing of three's is the lesson.

Things the brief did not say, chosen here:

- _Which bridges get the locks, when there are more than are asked for:_ the lowest hashes. Seed 1 has seven and uses
  three.
- _The dungeon's shape is fixed at E6.5's defaults_ (48 by 48 tiles, depth 4, room size 0.7). Only loop chance is on the
  panel, as the brief's Play says.
- _In a capture the explorer stands at the entrance._ Shots hold a still level; the walk is in the clip.
- _On the gallery's front page the next dungeon comes by itself_ two and a half seconds after the explorer stops.

## Targets

- Headline: 1,000 of 1,000 with the rules; 328 of 1,000 with keys anywhere (D74 found 340 with its own hash); with locks
  along the route, 757 dungeons of 1,000 have one that can be walked round (D74: 806).
- Budgets at risk: none. A thousand dungeons designed and solved take 70 ms in Node, spread over twenty ticks.

## Spikes

None.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number                              | CPU ms | GPU ms | Notes                                                                                                                                                                                                 |
| ------------------------------------ | -------------------------------------------- | ------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software renderer | 1,000 of 1,000                               | n/a    | n/a    | Agent's capture, webgl2, shot `hook`. Counts only. 3 locks on 7 bridges, 40 states solved; 14 draws, 2,685 tris                                                                                       |
| Headless Chromium, software renderer | 328 of 1,000                                 | n/a    | n/a    | Shot `anywhere`, seed 2: 6 rooms out of reach, 19 states                                                                                                                                              |
| Headless Chromium, software renderer | 1,000 of 1,000                               | n/a    | n/a    | Shot `round`, seed 3: 3 locks along the route, 1 of them can be walked round                                                                                                                          |
| iPhone                               | 1,000 of 1,000 dungeons that can be finished | 1.0    | 0.6    | Device pass 2026-12-04, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 41.0 ms; 1 long of 601. Pixel ratio 2.00. placed 3, bridges 7, round 0, sealed 0, states 40, drawCalls 14, triangles 2,685 |
| iPhone                               | 1,000 of 1,000 dungeons that can be finished | 2.0    | 0.6    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. placed 3, bridges 7, round 0, sealed 0, states 40, drawCalls 14, triangles 2,685 |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found

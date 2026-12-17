# E7.2 Siege

Teaches: in a tower defense the path is the weapon. A tower is a wall, a wall re-solves the flow field, and a longer
walk past the same towers is more time under fire. Needs: basic

A small playable slice, built from Flow (E4.2), Crowd (E4.3) and the Conveyor's world (E3.3). Its rules live in `sim`
and run headless.

## Beats

- Hook: a town square in the Conveyor's city. Ten thousand skeletons come through it in five waves, weaving between
  fences of water towers towards a gate, while the towers pick them off. On the front page and in a capture the exhibit
  plays itself; opened, it is yours: tap the ground to build a tower, tap a tower to sell it.
- Reveal: the Lens shows what the crowd is reading, which is E4.2's map: a distance and an arrow per cell. Over it, the
  path from the entrance to the gate as one green line with its length, and every tower's reach as a ring. Build a tower
  in the line's way and the line jumps.
- Break it: Towers block off. The towers still shoot, and the crowd walks straight through them. "Steps from entrance to
  gate" falls back to 23, "of them under fire" falls with it, and the game that was being won is lost.
- Play: the game. Where the towers go is the slider. The headline follows the finger: every tower that lengthens the
  walk moves it.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

- `packages/sim/src/siege.ts` is the game: waves, a purse, lives, towers, and one fixed step, `tickSiege`. A tower that
  is ready looks at the cells in its range, picks the fullest (nearest the gate between equals), and hits every agent in
  it and the eight cells round it. It finds them through a per-cell list of agents rebuilt each tick by a counting sort,
  so a tower never looks at the crowd, only at fifty-odd cells.
- Building asks `wouldSeal` first: one flood of the board with the tower in place. A tower that would leave any open
  cell cut off from the gate is refused.
- `src/technique.ts` is what sits between a finger and those rules: a tap is "sell if there is a tower, else build"; the
  path is traced by following the field's arrows from the entrance; "under fire" counts the path's cells that are in
  some tower's range.
- The picture is three earlier exhibits. The ground is `FlowGround` from E4.2, moved to `gfx` now that it has a second
  user. The crowd is `CrowdInstances` from E4.3, with position and facing uploaded each frame and the pose still worked
  out in the vertex stage; a kill leaves a body that plays the baked `Death_A` once. The city is E3.3's streamer, with
  the two chunks under the board kept out of sight.

What three feature is switched off: as in E4.2 and E4.3. Nothing in three plays a game.

Headless tests, on counts, by playing whole games (`packages/sim/src/siege.test.ts`, `src/technique.test.ts`): doing
nothing loses in wave 1; the hands-free player's maze wins all five waves with every promise checked along the way
(nobody inside a tower or off the board, everyone who came in accounted for, money never negative, the gate never
sealed); the same towers lose when they are not walls; twelve towers are not enough; the same seed gives the same game
to the bit; the edges, an occupied cell, an empty purse and the last gap are refused; a sale gives the path back.

## Targets

- Headline: steps from entrance to gate. 23 on an empty board; 43 two minutes into the hands-free game; 54 at its end.
- Budgets at risk: draw calls, from the city (61 in the hook capture, of which the game is five); triangles, 840,000
  with 1,350 skeletons on the board; main-thread script, where the game's tick is 0.02 ms in Node and writing 1,400
  characters into the instance texture is the larger part.
- It must be playable with a thumb: cells are 2 m, which is about 32 CSS pixels across on a 390-pixel portrait screen.

## Spikes

None.

## Build notes

- **`basic`.** The catalog says `full`. It is built from the CPU-first Flow and the vertex-texture Crowd, so it runs on
  WebGL 2 (D45).
- **What the lesson is.** The brief asked for a break-it switch and a number that moves. The number is the path's
  length; the switch is whether towers are walls. It is a design technique, not a rendering one, which D17 allows: the
  flow field is the same one E4.2 teaches, and here it is the material the player works in.
- **The board is 24 by 12 cells of 2 m.** Two chunks of the city by one, so the board replaces chunks exactly. The first
  version was 48 by 24 cells of 1 m: a fence took 23 towers and a cell was 16 pixels on a phone.
- **One tower, no upgrades.** Variety would be more rules, not more lesson.
- **Balance came from playing it headless.** Wave sizes, hits and the tower's cooldown were searched by running whole
  games with the hands-free player until three things were true at once: its maze wins with about half its lives, it
  loses with twelve towers, and it loses when towers are not walls. That last condition is the lesson, so it is a test.
- **Thousands arrive, hundreds to 1,400 are on the board.** The waves total 10,000; the most alive at once in the
  hands-free game is about 1,400, in the last wave. The crowd draw has room for 2,000 walkers and 400 bodies.
- **Selling returns three quarters,** so a player can re-route mid-wave by selling and rebuilding ("juggling"). It is
  left in: it is the lesson, played fast.
- **The city is scenery.** The streamer runs with its network made instant; nothing is taught about streaming here. The
  two chunks under the board are still fetched and decoded, and then not drawn.
- **The hands-free player** builds fences across the board, each from its gap outwards, alternating ends. It is the
  front page's demo, the capture's player and the tests' "sensible strategy". With "Play itself" on it starts a new game
  five seconds after one ends, which is what the device pass's measurement runs.
- **Not driven by hand in a capture.** A separate headless script clicked and tapped the board: a tap built a tower
  (purse 340 to 320, path 23 to 24 on the phone-shaped screen), a second tap on it sold it (320 to 335), and a tap on
  the entrance column showed its refusal. Whether a thumb finds a 32-pixel cell is for a phone.

## Prediction (before building)

## Measurements

| Device                       | Headline number                | CPU ms | GPU ms | Notes                                                                                                                                                                                                                           |
| ---------------------------- | ------------------------------ | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium (software) | 43 steps                       | 11     | n/a    | `hook` shot, WebGL 2 on SwiftShader, 960 x 540, 7,500 ticks into the hands-free game: 30 towers, 1,330 alive, 61 draw calls, 844,344 triangles                                                                                  |
| Headless Chromium (software) | 23 steps                       | n/a    | n/a    | `broken` shot: the same 30 towers, not walls                                                                                                                                                                                    |
| Node 26, agent's machine     | 10,000 agents, won             | 0.02   | n/a    | A whole hands-free game: 8,300 ticks (138 s of play) in 0.6 s. 52 lives left, 35 towers, path 54 steps                                                                                                                          |
| iPhone 18 Pro Max            | 54 steps from entrance to gate | 2.0    | 2.5    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 19.0 ms; 0 long of 602. Pixel ratio 2.00. underFire 34, lives 52, money 62, wave 5, alive 0, kills 9,952, towers 35, drawCalls 61, triangles 228,978 |
| iPhone                       | 54 steps from entrance to gate | 3.0    | 2.6    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 26.0 ms; 1 long of 601. Pixel ratio 2.00. underFire 34, lives 52, money 62, wave 5, alive 0, kills 9,952, towers 35, drawCalls 61, triangles 228,978 |

## What surprised me

## Explanation, in my own words

## Device quirks found

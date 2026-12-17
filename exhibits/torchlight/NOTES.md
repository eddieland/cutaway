# E6.15 Torchlight

Teaches: block light is a flood fill: a torch's cell holds 15, and each cell passes one less to its neighbors through
the air. Placing or removing a light redoes only the cells it can reach. Needs: basic

## Beats

- Hook: E6.8's hill by night, under a dim blue moon. Three torches arrive one at a time in cave mouths on the camera's
  side, each flooding outward a ring a tick, and a lantern rides out and back through the roofed air with its pool
  moving round it. Tap any rock to stand a torch in front of it. The headline reads "cells relit, of 196,608": what the
  last torch placed or taken cost.
- Reveal: the Lens cuts the hill open at a slice, as E6.8's does. Every face is flat-colored by the level of the air in
  front of it, and on the cut each lit cell is a square of that level's color with its number on it (near the Lens's
  center, every second or third cell when they are small). Pause and single-step: a new torch's light spreads one ring a
  tick, and a taken torch's dark goes out the same way before the light flows back.
- Break it: Local relight off. Every change clears the hill and floods it from every light: the picture is the same and
  the headline reads 196,608, for a torch and for every step of the lantern. The second switch, Flood the dark off, is
  the bug: a light is taken by clearing its own cell. Its glow stays, and the lantern leaves a trail of light all along
  its ride. "Cells lit by nothing" counts them against a flood from nothing.
- Play: torch brightness, 8 to 15 (every torch takes it); tap a flame to take the torch; the lantern on or off.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

The flood and its undoing are in `core` (`block-light.ts`), written to be read as the lesson, because the brief for the
build asked for them there and E6.16 and E6.17 stand in a voxel world that will want them. Two queues made once
(`LightWave`): cells to spread light from, and cleared cells whose dimmer neighbors are to be cleared. `step` runs one
ring; `settle` runs to the end. The exhibit keeps two waves: a tapped torch's is stepped a ring a tick so it can be
watched, and the lantern's is settled at once so its pool keeps up. A test crosses the two at random and checks the
result against a flood from nothing.

`src/technique.ts` is what the exhibit adds: which air is "roofed", where a cave mouth is, the opening torches, the
lantern's ride (a breadth-first search through roofed air to the farthest cell), and packing the levels for the picture.

Light to the pixel is spike SW2's answer (D76): one 3D texture, a byte a cell, read with `texture3DLoad` at the air cell
in front of each face. No mesh is built again when a light changes. three's lights are not used at all; the stage's rig
is multiplied down to moonlight in this exhibit's material, and three's culling is off.

The hill moved to `core` (`hill.ts`) for this, E6.3's block picking too (`pick.ts`), and the quads-to-geometry step to
`gfx` (`quads.ts`): each now has a second exhibit using it.

Proposed row for the shared visual language, not yet in EXHIBITS.md (D74 leaves new rows to the human): _Light level
(E6.15): the heat ramp, white at 15 through orange to deep red at 1, flat on each face and each cell of the cut, with
the number on the cell; unlit air has no overlay._

## Targets

- Headline: a torch at 15 relights a few hundred to about 2,500 cells of 196,608; in open air it would be 4,089. With
  Local relight off, 196,608.
- Budgets at risk: script. Only the lantern adds work to every frame it moves in: a step of the lantern is one flood and
  one undoing, then 196,608 bytes packed and sent as one texture.

## Spikes

SW2, light to the pixel. Answered: D76.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number              | CPU ms | GPU ms | Notes                                                                                                                                                                                                         |
| ------------------------------------ | ---------------------------- | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software renderer | 1,574 cells relit            | n/a    | n/a    | Agent's capture, webgl2, shot `hook`, seed 1. Counts only. 4,195 cells lit by three torches and the lantern; a lantern step relit 1,245; last change 0.3 to 0.4 ms of script; 12 draw calls                   |
| Headless Chromium, software renderer | 196,608                      | n/a    | n/a    | Shot `relight`: Local relight off. The same picture                                                                                                                                                           |
| Headless Chromium, software renderer | 3,795 lit by nothing         | n/a    | n/a    | Shot `bug`: Flood the dark off, after 40 steps of the lantern                                                                                                                                                 |
| iPhone                               | 1,574 of 196,608 cells relit | 1.0    | 1.0    | Device pass 2026-12-04, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 39.0 ms; 1 long of 602. Pixel ratio 2.00. lit 5,066, torches 3, lantern 1,374, stale 0, changeMs 0, drawCalls 12, triangles 25,143 |
| iPhone                               | 1,574 of 196,608 cells relit | 1.0    | 1.0    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 21.0 ms; 0 long of 601. Pixel ratio 2.00. lit 5,101, torches 3, lantern 1,432, stale 0, changeMs 0, drawCalls 12, triangles 25,143 |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found

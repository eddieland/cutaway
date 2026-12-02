# E56 Tiles That Fit

Teaches: wave function collapse: give each tile rules about its neighbours, then place the most constrained cell first
and spread the consequences. Needs: basic

## Beats

- Hook: a town of 20 by 20 cells assembles itself on a dark slab, a cell at a time: streets, bends and crossroads,
  houses facing the streets, parks inside the blocks, a river with bridges. Kit buildings rise as their cells are
  decided. When it is finished it stands for a few seconds and the next town begins. The headline reads "cells decided N
  of 400".
- Reveal: the Lens shows how many options each cell has left: red for all 28, warming down through amber and teal to
  blue for one. The undecided town is red; the frontier around what is decided cools as the solve spreads, and the cells
  with the fewest options carry their number. The solver always takes one of those next.
- Break it: Backtracking off. When a cell runs out of options it is left as a hole, a red cross, and the solve goes on
  around it. With backtracking on the same contradiction flashes as a red cross for a moment, the cells the undo gave
  back light up in magenta, and the town finishes with no holes.
- Play: Next cell: the one with the fewest options, or any at random (many more holes, and with backtracking on it
  thrashes and starts again). Decisions a second, from 2 to 1,000. New town, for another seed.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts` is the page to read first: the rules of the town as sockets on tile edges (road, kerb, house front,
lot, park, water, bank) and which sockets fit which. 10 base tiles, 28 with their turns. The solver is reusable, so it
lives in a package: `packages/core/src/wfc.ts`. Each cell's options are a 32-bit mask. Observe the cell with the fewest
options left (ties at random), choose one of its tiles by weight, propagate until nothing changes. Every change to a
mask goes on a trail, so a contradiction undoes back to the last decision cheaply, forbids what it chose, and propagates
that; if that fails too it goes back one more. After 500 undone decisions in one attempt it starts the town again.

Nothing of three is switched off: three has no tile solver. The ground is one mesh of nine quads a cell, coloured from
the kit's palette (D25); the buildings, bushes, benches, lights and cars are kit pieces through the slot list.

## Targets

- Headline: 400 of 400 cells decided with no holes, in every one of 200 seeds tested; without backtracking about 84% of
  towns keep at least one hole.
- Budgets at risk: main-thread script at high speed (1,000 decisions a second is about 4 ms of solving a frame in Node),
  and triangles (about 160,000 for a finished town, almost all of it kit buildings).

## Spikes

None.

## Prediction (before building)

_For the human._

## Measurements

| Device            | Headline number          | CPU ms | GPU ms | Notes                                                                                                                                                                                                                                               |
| ----------------- | ------------------------ | ------ | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iPhone 18 Pro Max | 400 of 400 cells decided | 1.0    | 3.0    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 27.0 ms; 1 long of 601. Pixel ratio 2.00. contradictions 3, backtracks 3, holes 0, restarts 0, decisions 247, optionsLeft 0, pieces 346, drawCalls 15, triangles 158,952 |
| Reference phone 2 |                          |        |        |                                                                                                                                                                                                                                                     |

## What the solver showed

Measured in Node over seeds 1 to 200, a 20 by 20 town:

| Next cell      | Backtracking | Towns with holes | Holes a town | Contradictions met a town | Decisions undone a town  |
| -------------- | ------------ | ---------------- | ------------ | ------------------------- | ------------------------ |
| fewest options | off          | 168 of 200       | 1.9          | 1.8                       | 0                        |
| fewest options | on           | 0 of 200         | 0            | 3.7                       | 4.6 (one fresh start)    |
| at random      | off          | 200 of 200       | 7.8          | 6.8                       | 0                        |
| at random      | on           | 1 of 200         | 0.01         | 1,075                     | 1,821 (724 fresh starts) |

Choosing the most constrained cell first is what makes backtracking cheap: at random, the solver digs back through
hundreds of decisions for a mistake made early, and only starting again gets it out.

The first rules tried had road, plot and water sockets that fit only themselves. They never contradicted, in any of 200
towns: arc consistency (each neighbour keeps a tile that fits) is enough when the rules are that loose. Contradictions
come from rules that reach around corners: a house must face a street, so two streets a cell apart need a house facing
both ways.

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found

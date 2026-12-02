# Everything at once

_Draft. Written by an agent from the exhibits' notes and decisions, for the human to edit._

Every earlier exhibit teaches one system alone. The capstone asks what happens when they share a frame. Nothing in it is
new: its work is an order in which each system can use what the one before it left behind.

## One frame, in order

[E40 The Tour](?x=40-the-tour) is a slow flight over a city to the horizon at dusk, with thousands of skeletons walking
its streets. Each of its eight chapters stops on one system, shows it, and links to the exhibit that taught it. A frame:

- stream and refine: E12's scheduler loads E14's tiles, and the tree picks the coarsest tile that fits
- step: every walker moves along E21's flow field, posed from E22's baked table
- city, then pyramid: the tiles are drawn, and their depth becomes E05's pyramid
- cull, then crowd: one GPU thread per walker asks E04's, E06's and E05's questions, and the survivors are drawn

The cull is the crowd's. The city arrives as merged meshes, which per-object culling cannot act on, and the crowd is the
one population large enough to need it (D59). Each system has a switch that removes only that system.

On the iPhone 18 Pro Max's device pass, paused in chapter 1, the tour held 60 fps with no long frames. The GPU took
about 3.7 ms, of which the cull of 8,000 walkers was 0.03. Of those 8,000, 2,660 were drawn: 5,200 were outside the view
and 140 behind the city. Script was the tight budget, at 5.0 ms at the 95th percentile against a budget of 5.

On the GPU the city is the largest pass at 2.07 ms, then the crowd at 0.75, the present at 0.67 and the pyramid at 0.21.
Script, the tile tree's refine plus 8,000 walkers stepped, sits at p50 4.0 and p95 5.0. The brief's target expected a
few hundred walkers drawn; this shot drew 2,660. In headless Chromium on a software renderer the crowd is the largest
pass, at 173.8 ms against the city's 92.7. The pass measured one shot, paused, for ten seconds; the flight itself has
not been measured on a phone.

## What did not compose

Wiring was mostly moving code down a layer for its second user. Some things did not survive the move.

- E06 picks a level with hysteresis and a cross-fade. In the cull kernel the rule is stateless, so a walker can flicker
  between skeleton and box at the switch distance.
- E05's two phases became one. The city is drawn whatever happens, so nothing is a frame late.
- E21's GPU step stayed in E21. The walkers are stepped in script, which is part of the tour's script time.
- The observer view draws the city twice: 262 draws on the desktop capture, against a budget of 150.

> **For you: what you saw.** On the phone, pause where walkers cross the switch distance: does one blink between
> skeleton and box (D59 reopens if so)? And hand the link to a stranger: after two minutes, can they say what one system
> does?

## The path is the weapon

[E41 Siege](?x=41-siege) is the playable end of the wing: a tower defence built from Flow, Crowd and the Conveyor's
city. A tower is a wall. Building one re-solves the flow field, the crowd's path bends round it, and a longer walk past
the same towers is more time under fire. The headline is the steps from entrance to gate: 23 on an empty board, 54 at
the end of the hands-free game. The break-it switch lets the crowd walk through the towers; the path falls back to 23
and the game is lost.

The rules live in `sim` with no picture, and the balance came from playing whole games headless (D45). In Node the
hands-free player wins all five waves with 52 of 100 lives; with twelve towers it loses in wave 3; with towers that are
not walls, in wave 4. On the iPhone's device pass, playing itself, it held 60 fps at 61 draw calls.

What it cost: one tower and no upgrades, since variety would be more rules and not more lesson. The city is scenery.
Cells are 2 m, about 32 CSS pixels on a portrait phone, and whether a thumb finds them is untested.

A tower hits the same whether or not it is a wall. The break-it game changes only how long the path keeps the crowd in
range, and that alone turns the same towers from a win into a loss. In Node a whole game, 138 seconds of play, runs in
0.6 s, which is what made balancing by play possible.

> **For you: by hand.** Play one game on the phone in portrait: does a tap put the tower on the cell you meant, and did
> stretching the path feel like what won it?

## Together

Each exhibit shows a system's cost alone, on a stage built to make that system the whole frame. The capstone shows where
the costs land when they share one. The GPU-driven cull, E04's lesson, is 0.03 ms of the iPhone's 3.7; the budget at its
line is script, because the tile tree's refine and 8,000 walkers' steps add up on one thread, a sum no single exhibit
could show. Order matters too: the city is drawn whatever happens, so its depth, made for the picture, becomes the
pyramid the crowd is tested against, and E05's second phase has nothing left to do.

It also shows what survives being wired. E06's hysteresis needs last frame's choice, which a stateless kernel does not
keep, and per-object culling has nothing to act on in a city of merged meshes, so the crowd is what is culled (D59).
Only putting the systems together finds those.

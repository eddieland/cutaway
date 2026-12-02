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

> **For you: your prediction.** The Prediction section is empty. Before the device pass, which system did you expect to
> cost the most? The budget nearest its line turned out to be script, not the GPU.

## What did not compose

Wiring was mostly moving code down a layer for its second user. Some things did not survive the move.

- E06 picks a level with hysteresis and a cross-fade. In the cull kernel the rule is stateless, so a walker can flicker
  between skeleton and box at the switch distance.
- E05's two phases became one. The city is drawn whatever happens, so nothing is a frame late.
- E21's GPU step stayed in E21. The walkers are stepped in script, which is part of the tour's script time.
- The observer view draws the city twice: 262 draws on the desktop capture, against a budget of 150.

> **For you: what you saw.** Is the walkers' flicker visible on a phone? D59 reopens if it is. And did a stranger
> understand something after two minutes, the roadmap's test for this phase?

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

> **For you: what surprised you.** Did playing Siege by hand teach what the numbers say it should? Can you place a tower
> with your thumb where you meant it?

## Together

> **For you: the explanation.** In your own words, what does the capstone show that the separate exhibits could not?

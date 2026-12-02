# Paying Once, Not per Thing

_Draft. Written by an agent from the exhibits' notes and decisions, for the human to edit._

## The problem

The Scale wing is four exhibits about numbers too large to handle one at a time: half a million particles, twenty
thousand agents, three thousand characters, a hundred thousand cells of sand. At that size the work done for each thing
is the whole cost, and a phone's script budget is 5 ms a frame. Each exhibit stops paying for every thing, every frame,
and has a switch that puts the payment back.

## Move the work: E20 Swarm

[E20 Swarm](?x=20-swarm) keeps every particle in GPU buffers. A compute pass steps them and the draw reads the same
buffer, so script never touches a particle. On the iPhone 18 Pro Max's device pass, 500,000 particles held 60 fps with
script per frame reading 1 ms. The break-it steps them in script. In Node, that step alone takes 5.9 ms for 500,000,
before the 15.6 MB it then uploads every frame.

The step grows in a straight line, 1.1 ms for 100,000 and 11.5 ms for a million, so in Node on the agent's machine the 5
ms budget runs out near 420,000. How many a phone can step in script is not yet measured: its pass ran only the GPU
path, with 0 particles stepped in script.

> **For you: on the phone.** Turn "Update on GPU" off and drag the count down until script per frame is under 5 ms; that
> count is E20's missing number.

## Solve it once: E21 Flow

[E21 Flow](?x=21-flow) floods one distance field out from the gate, and every agent reads its next step from the cell it
stands on. With the field off, each agent searches for its own path. In headless Chromium on a software renderer, 200
searching agents cost 55,760 path cells a tick while the other 19,800 wait. On the phone, 20,000 agents stepped in
script held 60 fps at 3 ms of script; stepped by a compute pass, 200,000 did, at 1 ms.

The costs are written down. Distances are counted in straight steps, so the crowd arrives along rails instead of fanning
in (D42). The GPU step agrees with the script on the rule, not to the bit (D56).

Every agent is going to the same gate, so from any cell the first step of a shortest path is the same whoever stands
there. A search works that step out again for each agent, every tick: 279 cells each in the capture. The flood asks
once, backwards from the gate, visits each open cell once, and leaves the answer in every cell for two array reads. In
Node a whole solve of the 160 by 100 map is 16,000 cells, under a third of what 200 searches cost in one tick, and it
runs again only when a wall changes. A search costs agents times cells; the field costs cells and does not know how many
agents read it. On the phone's pass the solve visited 5,615 cells with 20,000 agents and the same with 200,000. The
price is that it answers one question: many agents, one goal.

## Bake it once: E22 Crowd

[E22 Crowd](?x=22-crowd) works out every pose of twelve clips before the page loads and stores the bone matrices in a
186 kB table. Each character's vertex stage reads its own row. On the phone, 3,000 animated skeletons held 60 fps with
no bone matrices uploaded. The break-it draws ordinary skinned meshes: in headless Chromium on a software renderer, 300
of them took 304 draw calls and 6,000 matrix uploads, and the other 2,700 were gone.

The trade is in D44: a pose must be one that was baked. There is no blend from a walk into a run, and at quarter speed
the motion visibly steps.

## Look only where it moves: E24 Let It Settle

[E24 Let It Settle](?x=24-let-it-settle) is a sand table of 113,424 cells. A cell is checked only when its height, or a
neighbour's, changed in the last tick. On the phone that was 427 cells in the opening shot. In Node, an average tick
checks 486 cells in 0.029 ms; checking every cell takes 2.8 ms.

With sleeping off the picture does not change: in headless Chromium the two shots differ by 0 pixels. That holds because
every move is decided from the heights at the start of a tick and applied after, so visiting order cannot matter (D51).
What it still pays is the drawing: every frame copies all 147,456 grid cells into a texture, awake or not.

A cell's move depends only on its own height, its eight neighbours' heights, the angle of repose and the ball. If none
of those changed in the last tick, checking it asks the same question of the same inputs and gets the same answer: stay.
So the cells worth checking are those that changed, their neighbours, and the cells the ball has just left, which can
slide with no height changing; the test found that case during the build. A new angle changes the rule for every cell,
so it wakes them all. And because a tick decides from the heights at its start, a skipped cell cannot change what a
checked one sees, so the test runs both modes for 400 ticks and finds the same table, cell for cell.

## What the phone said

On the iPhone 18 Pro Max every exhibit in the wing held 60 fps, with at most one long frame in ten seconds. E21's
script, at 3 ms, is among the closest in the gallery to its 5 ms budget. It is the one phone measured, and a fast one,
so these numbers are not a floor.

## What the four add up to

Each exhibit asks of a cost paid per thing, per frame: must it be paid here, now, once for each thing? A rule each thing
follows alone can run on the GPU (E20); an answer every agent shares can be worked out once (E21); poses that never
change can be worked out before the page loads (E22); sand that has not moved need not be looked at (E24). For a first
crowd: write the step in script and measure it in Node, as E21 did before any phone had run it; keep a switch that puts
the cost back, so the saving can be seen and the picture shown to be the same; and write down what each trick gives up,
since each gives something: rails (D42), agreement on the rule but not the bit (D56), no blend between clips (D44), a
copy that still walks every cell (D51). The capstone puts 10,000 of E22's walkers on E21's field (D59).

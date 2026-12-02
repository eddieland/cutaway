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

> **For you: your prediction.** How many particles did you expect a phone to step in script before the frame broke? The
> notes have none yet, and the break-it teaches more against a guess.

## Solve it once: E21 Flow

[E21 Flow](?x=21-flow) floods one distance field out from the gate, and every agent reads its next step from the cell it
stands on. With the field off, each agent searches for its own path. In headless Chromium on a software renderer, 200
searching agents cost 55,760 path cells a tick while the other 19,800 wait. On the phone, 20,000 agents stepped in
script held 60 fps at 3 ms of script; stepped by a compute pass, 200,000 did, at 1 ms.

The costs are written down. Distances are counted in straight steps, so the crowd arrives along rails instead of fanning
in (D42). The GPU step agrees with the script on the rule, not to the bit (D56).

> **For you: your explanation.** Why does one shared map beat a path per agent? Say it in your own words; the notes have
> no explanation yet.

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

> **For you: your explanation.** Why is it safe to skip a sleeping cell? A test proves that it is; the notes do not yet
> say why in your words.

## What the phone said

On the iPhone 18 Pro Max every exhibit in the wing held 60 fps, with at most one long frame in ten seconds. E21's
script, at 3 ms, is among the closest in the gallery to its 5 ms budget. The second reference phone, which sets the
floor, has not run the pass yet.

> **For you: the wing as a whole.** Four tricks, one idea: what would you tell someone building their first crowd? Only
> you can say which of these changed how you think.

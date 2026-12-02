# Where the time goes, and what to give up

_Draft. Written by an agent from the exhibits' notes and decisions, for the human to edit._

Every other wing spends the frame. This one looks at the frame itself: what it is made of, how long each part takes, and
what to give up when the whole is too slow.

## A frame is a list of passes

[E30 Where the Milliseconds Go](?x=30-where-the-milliseconds-go) draws a town at dusk in four passes: a shadow map, the
lit scene, a bloom, and a composite to the screen. Tap Explode and the frame lifts into layers, one per pass, spaced
along a ruler by their time on the GPU. The widest gap is the pass to look at first. The break-it switch times the frame
only as a whole: the total survives, and nothing says which pass to cut.

The passes are the exhibit's own, because three's shadow maps and post-processing run inside one render call, where
their passes cannot be told apart (D58). The times are three's too, read rather than added: it already writes timestamps
around every pass, and the exhibit labels each stretch of drawing and reads the answers a frame or two later (D57). The
price is reading two private fields of three's, which an upgrade could rename.

On the iPhone 18 Pro Max's device pass the frame took about 4 ms of GPU at a pixel ratio of 2. The medians: bloom 1.91
ms, composite 1.17, scene 0.66, shadow 0.21. The estimate made before measuring had the total right and the order wrong:
it expected the scene to be the largest layer. The bloom, three full-screen passes at half resolution, cost about three
times the low-poly town. In headless Chromium on a software renderer the scene is the largest, which is why no software
number stands in for a phone's.

The order comes from what each pass touches. The bloom's bright pass and two blurs, and the composite at full
resolution, each shade every pixel of their target however little the town holds; the town is drawn once, and is light.
At a pixel ratio of 2 the passes that cost by the pixel outweigh the one that costs by the triangle: on the iPhone, 3.08
ms of about 4 for bloom and composite, against 0.66 for the scene.

> **For you: D58's choice.** Make the bloom cheaper (a smaller target, fewer taps), or make its cost the lesson's next
> step?

## When the frame is too slow, draw fewer pixels

[E32 Fewer Pixels](?x=32-fewer-pixels) explains the resolution governor that has run under every exhibit since Phase 1.
Twenty frames more than a fifth over budget and it lowers the pixel ratio a quarter; three calm seconds and it tries a
quarter higher, waiting twice as long after a raise it had to undo. It drops fast because a dropped frame is seen at
once, and a few fewer pixels are not. The load is fog, up to 96 sheets of blended pixels in one draw call, so that the
frame's cost is its pixel count (D39). The break-it switch locks the resolution at native.

Most of what has been measured is a model. In Node, a modelled phone went over budget on 1.5% of frames with the
governor on and 39.8% locked at native. In headless Chromium the governor was seen to act once, stepping from 1 to its
floor of 0.5. On the iPhone's device pass the shot set the pixel ratio from the link, so the governor was never seen to
step; the pass did record E32's scene as the gallery's largest single pass, at 6.4 ms.

The catalogue says phones need dynamic resolution more than desktops because of heat, and nothing tests it: the device
pass measures ten seconds after three of warm-up, and a phone throttles only after a few minutes.

> **For you: heat.** On the phone, Governor off and Fog at 96, for five minutes: does the frame strip at the end sit
> higher than at the start? Then Governor on: where does the pixel ratio settle?

## Hundreds of lights, a few at a time

[E31 Many Lights](?x=31-many-lights) is the one exhibit that explains three's own code instead of replacing it. Its
clustered lighting addon cuts the view into tiles of 32 pixels and 24 slices of depth, each deeper than the last, and
lists in each cell the lights whose reach touches it. A pixel loops over its own cell's list. In the headless capture,
with 256 lights drifting through a town at night, a lit cell holds 6 on average; the exhibit reads the addon's lists
back and gets the same total as its own version of the rule. With one cell for everything, every pixel asks every light
in view, and only a phone's GPU time says what that costs.

The only GPU times so far are a software renderer's: headless Chromium's software WebGPU adapter, off screen at 960 by
540, drew the scene in 311 ms with the grid and 4,924 ms with one cell, sixteen times longer. That ratio is a CPU doing
a GPU's work, not a phone's. E31 has not been run on a phone, so neither the two scene times nor the cost of the addon's
own compute pass are known there.

## What it cost

- E32's Lens compares resolutions by drawing the scene twice, so while it is out the frame costs more than either side,
  and the governor lowers the resolution further because of it (D39).
- Each change of resolution reallocates the canvas's drawing buffer. Nobody has measured what one costs.
- E30 needs timestamp queries for GPU times. Without them every number is the CPU's time to submit, labelled so.

A frame's total says it is over budget, not where. On the iPhone, cutting by E30's estimate would have gone after the
scene, 0.66 ms of 4, and left the 1.91 ms bloom alone; a software renderer ranks the passes differently again. So the
times have to come from the slow device's own GPU: the timestamps three already writes round each pass, read by label
(D57).

Pixels go first because they are the one cost that can be given back. The pixel count goes as the square of the ratio:
E32's phone shot at a ratio of 1 drew 337,040 of the 1,348,160 pixels the screen has at 2. The governor can take a
quarter step, see whether it was enough, and undo it a few seconds later, and a slightly softer picture is hard to see.
Dropping the bloom, lights or a level of detail changes what the picture is, and nobody can do that every second. It
only helps a frame whose cost is its pixels, which is why E32's load is fog (D39): a frame bound by script or draw calls
gains nothing from a smaller canvas.

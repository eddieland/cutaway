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

> **For you: what surprised you.** E30's bloom cost three times the scene on the iPhone (D58). Was that what you
> expected? D58 leaves the next step to you: make the bloom cheaper, or make its cost a lesson of its own.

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

> **For you: heat.** The catalogue says phones need dynamic resolution more than desktops because of heat, and nothing
> in the notes tests it. With the governor off and the fog at 96, did the phone warm up and slow down?

## Hundreds of lights, a few at a time

[E31 Many Lights](?x=31-many-lights) is the one exhibit that explains three's own code instead of replacing it. Its
clustered lighting addon cuts the view into tiles of 32 pixels and 24 slices of depth, each deeper than the last, and
lists in each cell the lights whose reach touches it. A pixel loops over its own cell's list. In the headless capture,
with 256 lights drifting through a town at night, a lit cell holds 6 on average; the exhibit reads the addon's lists
back and gets the same total as its own version of the rule. With one cell for everything, every pixel asks every light
in view, and only a phone's GPU time says what that costs.

> **For you: your prediction.** On the phone, how much GPU time will one cell for everything cost against the grid? The
> device pass has not run E31 yet.

## What it cost

- E32's Lens compares resolutions by drawing the scene twice, so while it is out the frame costs more than either side,
  and the governor lowers the resolution further because of it (D39).
- Each change of resolution reallocates the canvas's drawing buffer. Nobody has measured what one costs.
- E30 needs timestamp queries for GPU times. Without them every number is the CPU's time to submit, labelled so.

> **For you: the explanation.** In a few sentences of your own: why time the passes before cutting anything, and why
> give up pixels before giving up what is drawn?

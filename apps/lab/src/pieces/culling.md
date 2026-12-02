# The Work You Never Do

_Draft. Written by an agent from the exhibits' notes and decisions, for the human to edit._

## The tax

This wing is six ways of not doing work, and it starts with the price. In [E01 The Draw Call Tax](?x=01-draw-call-tax) a
park of 20,000 objects is drawn in 3 calls, one per model. A slider cuts it into smaller draws, up to 2,000. The picture
does not change, and a plot above the park draws the renderer's time against draw calls as a straight line. In headless
Chromium on a software renderer the slope is about 0.3 ms a call: 0.6 ms at 3 calls, 110 ms at 2,000. The shape is the
claim, not the number.

> **For you: your prediction.** The phone's pass did not sweep the slider, so its price per call is still to come. What
> do you expect it to be, and will the line stay straight?

## Six planes

[E02 The Frozen Frustum](?x=02-frozen-frustum) leaves out what the camera cannot see. Each of 50,000 objects is tested
as a sphere or a box against the six planes of the view; Freeze shows the wedge from outside. On the iPhone 18 Pro Max's
device pass the loop took 1.21 ms, under the 2 ms target, and 1,668 objects were drawn. The sphere test is conservative:
there, 22 objects passed it with their box out of view.

## Fewer questions

E02 still asks every object. [E03 Divide the World](?x=03-divide-the-world) puts 500,000 in a tree of boxes, and a box
wholly in or out answers for everything inside it. In Node, leaves of 32 made 4,102 tests in 0.09 ms, against 6.4 ms for
brute force. On the phone's pass: 2,138 tests in 0.59 ms. On this evenly spread town a plain grid did as well, and in
Node built in 29 ms against the tree's 457.

> **For you: your explanation.** Why does the count of tests follow the frustum's edge, not the size of the world? The
> notes' Explanation is empty, and this is the idea the wing turns on.

## Hand it over

[E04 The Sieve](?x=04-the-sieve) moves the loop to the GPU. A compute pass tests a million instances, packs the
survivors, and writes each draw's instance count itself. In headless Chromium on a software adapter, the main thread's
share was 0.9 ms against 12.8 ms for E02's loop over the same million. On the phone it was 0.24 ms, and GPU and CPU
counts disagreed by 0. The cost is 40 bytes of GPU memory an instance, 40 MB at a million.

> **For you: your prediction.** Before E04 was built, what did you expect a million objects to cost the main thread? The
> notes have no prediction yet.

## Behind the wall

[E05 Hide and Seek](?x=05-hide-and-seek) leaves out what is in view but hidden. It tests against a pyramid of depth
images, which is one frame old. Whip the camera with one phase and, in a software capture, 115 objects arrive a frame
late; a second phase tests again against this frame's depth, and the count is 0. On the phone, 54 objects were drawn of
25,269 in view. The price is two renders a frame and about eleven pyramid dispatches (D54, D55).

> **For you: what surprised you.** 54 drawn of 25,269 in view, on the phone. Did you expect so few?

## Far enough

[E06 Far Enough](?x=06-far-enough) draws less of what is left. A level is chosen by its error in screen pixels (D36).
Hysteresis steps up at once and down only with room to spare; a dither hides the switch. In the 960 by 540 capture, 4 m
from a building draws 1.37 million of 5.27 million triangles; a kilometre out, 27,880. A pixel comparison caught a roof
the simplifier removed while reporting an error of 0.49 (D35). An error in metres does not see a missing face.

## Inside one object

Everything so far culls whole objects. [E07 Meshlets](?x=07-meshlets) culls inside one: a moon of 327,680 triangles, cut
at bake time into 5,120 clusters of 64 with the meshopt clusterizer. Each cluster has a sphere and a cone that holds
every triangle's normal, so a compute pass can drop a cluster when it is outside the view or when all of it faces away.
From outside, in the headless capture, 2,856 of the 5,120 face away and 144,896 triangles are drawn; the GPU's count and
a CPU count of the same camera agree. Turn culling off and all 327,680 are drawn.

> **For you: what surprised you.** More than half the moon is culled as facing away, not the half you might guess. Why
> more than half from this distance? The notes leave the answer to you.

## What it cost

Every exhibit held 60 fps on the phone's pass. E06 is the one at the line: choosing levels for 50,000 objects every
frame put its script at p50 5.0 ms against a 5 ms budget. On a slower phone it is the first to check. The second
reference phone has not run the pass.

> **For you: your eye.** The notes ask whether a level switch can be seen without the Lens at one pixel. Only you can
> answer that.

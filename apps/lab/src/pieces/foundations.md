# Learning to Read the Scene

_Draft. Written by an agent from the exhibits' notes and decisions, for the human to edit._

## The problem

Every technique in this gallery is, when it works, invisible. Culling leaves out what you would not have seen. Level of
detail swaps a model for one you cannot tell apart. Done well, each looks like nothing happening.

So before any of them can be taught, the visitor needs instruments. [E00 Hello, X-ray](?x=00-hello-xray) teaches four:
the Lens, the observer, the HUD and the break-it switch. Every later exhibit uses the same four, in the same places.

> **For you: your prediction.** Before E00 was built, which of the four tools did you expect to matter most on a phone,
> and which to be awkward under a thumb? The notes have no prediction yet.

## The Lens

A small island turns slowly, with the Lens already on. Drag across it and wireframe, bounding boxes and labels follow
the finger, or the mouse.

The Lens is not a second render of the scene. It is one question asked by every pixel of every material: am I inside the
Lens? For a circle that is a distance against a radius; for a wipe, a comparison of one coordinate. Each material ends
with a `mix` between its normal colour and its diagnostic colour. The centre and radius live in one shared uniform, so
moving the Lens changes no geometry and uploads nothing.

The same test is written again on the CPU in `technique.ts`, because the HUD needs a number the shader cannot give it:
how many objects are under the Lens. That counter follows the finger too.

> **For you: your explanation.** In your own words, why can a whole diagnostic view cost one uniform and one line per
> material? The notes keep an "Explanation, in my own words" section for this, and it is empty.

## The observer

Tap Observer and the view glides out. Your own camera becomes a small frustum circling the island, and a second view
shows what it sees. The culling exhibits need this: what a test removes from the screen can only be seen from somewhere
else.

## The break-it switch

Batching off. Each of the island's 56 objects gets its own draw call, and the exhibit's notes describe the headline
jumping from about 16 to 58. Nothing in the picture changes. That is a preview of
[E01 The Draw Call Tax](?x=01-draw-call-tax), and the pattern for every exhibit after it: the technique is whatever the
switch takes away.

The batching is the gallery's instancing, in use from E00 onward. Each model is one draw that finds its instances
through a list of indices held in a data texture (D12). Culling, later, only has to write a shorter list.

## What a phone said

On the iPhone 18 Pro Max's device pass (2026-12-02, WebGPU, the `hook` shot, untouched), E00 held a frame p50 and p95 of
17.0 ms with no long frames in 601. The CPU took 1.0 ms and the GPU 0.9 ms, for 29 draw calls and 33,097 triangles, with
38 of the 56 objects under the Lens. That phone reports frame and script times in whole milliseconds, so 1.0 means
"under about 1.5".

> **For you: the 29.** The notes expect about 16 draw calls with batching on; the phone's hook shot, Lens on, read 29.
> If you know where the other 13 come from, or it surprised you, this is the place to say so.

## What it cost

The agent that builds these exhibits cannot see a canvas. Its eyes are a capture harness in headless Chromium, and spike
S2 found that the software WebGPU adapter there loses its device as soon as a canvas is presented. So captures run on
the WebGL 2 backend (D13): the `basic` tier on a software renderer, which proves what is drawn, never how fast. Every
speed claim waits for a phone.

E00's device checklist is still open: every kit tool working on both phones, and state surviving a round trip through
the URL. Only the first phone has been measured.

> **For you: what surprised you.** Using the Lens and the observer on a real phone, what did you not expect? The "What
> surprised me" section is empty, and the second reference phone has not run the pass.

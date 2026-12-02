# Learning to Read the Scene

_Draft. Written by an agent from the exhibits' notes and decisions, for the human to edit._

## The problem

Every technique in this gallery is, when it works, invisible. Culling leaves out what you would not have seen. Level of
detail swaps a model for one you cannot tell apart. Done well, each looks like nothing happening.

So before any of them can be taught, the visitor needs instruments. [E00 Hello, X-ray](?x=00-hello-xray) teaches four:
the Lens, the observer, the HUD and the break-it switch. Every later exhibit uses the same four, in the same places.

No measurement yet says which of the four matters most on a phone, or which is awkward under a thumb. The device pass
ran E00 once, untouched, so it timed the Lens being drawn but never dragged.

## The Lens

A small island turns slowly, with the Lens already on. Drag across it and wireframe, bounding boxes and labels follow
the finger, or the mouse.

The Lens is not a second render of the scene. It is one question asked by every pixel of every material: am I inside the
Lens? For a circle that is a distance against a radius; for a wipe, a comparison of one coordinate. Each material ends
with a `mix` between its normal colour and its diagnostic colour. The centre and radius live in one shared uniform, so
moving the Lens changes no geometry and uploads nothing.

The same test is written again on the CPU in `technique.ts`, because the HUD needs a number the shader cannot give it:
how many objects are under the Lens. That counter follows the finger too.

Every material already runs a fragment shader for every pixel it covers, so the question needs no extra pass. The
answer, `lensMask` in `packages/gfx/src/stage.tsl.ts`, reads two shared uniforms, the circle and which shape is on, and
gives 1 inside and 0 outside; the material's last line mixes its two colours by it. There is no branch and no second
shader, so moving the Lens, resizing it or swapping circle for wipe only writes a few numbers into those uniforms. That
holds for colour. What the Lens adds as geometry, E00's wireframe and boxes, costs draws, and is switched off with it.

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

The 29 can be accounted for from the code. With batching on, the island's 13 kinds of model are 13 instanced draws, and
the island itself is one. The Lens adds 14: its wireframe is a second draw of each model (`createWireOverlayMaterial` in
`packages/gfx/src/instances.tsl.ts`), and its boxes are one set of debug lines. The last is three's own: the scene is
drawn in linear colour and converted to the screen's sRGB by a full-screen pass, one more draw per render, which
`renderer.info` counts. That is `13 + 1 + 13 + 1 + 1 = 29`. The same reading gives the 58 and 32 that the break-it and
observer shots read in headless Chromium on WebGL 2, and with the Lens off and batching on it gives 15, so the notes'
"about 16" fits a Lens-off view. The code and the counts are certain; the breakdown is read from the code, not from a
dump of each draw.

## What it cost

The agent that builds these exhibits cannot see a canvas. Its eyes are a capture harness in headless Chromium, and spike
S2 found that the software WebGPU adapter there loses its device as soon as a canvas is presented. So captures run on
the WebGL 2 backend (D13): the `basic` tier on a software renderer, which proves what is drawn, never how fast. Every
speed claim waits for a phone.

E00's device checklist is still open: every kit tool working on the phone, and state surviving a round trip through the
URL. The phone has been measured untouched, not worked through by hand.

One number from the phone is worth a second look: the frame's 17.0 ms is not E00's cost. The work is the CPU's 1.0 ms
and the GPU's 0.9; the rest is waiting for the display, whose 16.7 ms interval this phone reports in whole milliseconds
as 17.0. Every exhibit on the pass reads 17.0 at p50 and p95, so the frame time says only that the work fitted.

> **For you: on the phone.** Drag the Lens and open the Observer with one thumb, in portrait. Note anything that fought
> the thumb or did not read.

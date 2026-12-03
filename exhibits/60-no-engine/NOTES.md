# E60 No Engine

Teaches: what a renderer is underneath: pipelines, bind groups, buffers, a command encoder and a submit, written out by
hand beside the engine that normally hides them. Needs: full

## Beats

- Hook: E02's town, with a line down the middle of the screen. Left of the line three draws it. Right of the line the
  same town, the same frame, is drawn by a few hundred lines of raw WebGPU on the device three itself uses. The two
  halves meet without a seam, and the camera circles.
- Reveal: the Lens. On the raw side every draw call gets its own colour, so a draw is a thing you can see; on three's
  side the Lens is the green it is everywhere. The HUD lists every pipeline, bind group and buffer the raw side made, by
  the label it was given, with how many commands used each this frame, and the commands three encoded for the same town
  beside the raw side's own count.
- Break it: Reuse off. The raw side builds its pipelines and bind groups again every frame, as code with no engine under
  it does until someone writes a cache. "GPU objects created this frame" jumps from 0, and the frame time with it.
- Play: objects per draw (one draw a kind, then 256, 32 and 4 objects each: the same picture from 17 commands or from
  tens of thousands), where the line is, and Bundle: the raw side's draws recorded once into a render bundle and
  replayed, with the main thread's time to encode a frame beside the unbundled time.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

- `technique.ts`: the frame as a plan, with no GPU in it: which draws there are (a kind's objects, cut into pieces),
  which objects each draws this frame (a frustum test per object, as E02 does it, written into the slot list), the five
  numbers each indirect draw reads, and how many commands the frame comes to.
- `raw.ts`: the renderer. Everything it asks the device for is made in one place and given a label: two pipelines, two
  bind groups and their layouts, seven buffers, a sampler, two textures of its own. Then the frame: three buffer writes,
  one render pass, a submit. The shaders are WGSL in `raw.wgsl.ts`, a port of the stage's `lit()` and `fogged()` and of
  the instance lookup in `gfx/instances.tsl.ts`.
- The raw pass draws into a texture three made (a render target's), and three puts the two pictures side by side. The
  raw side borrows two more things from three: the device, and the art kit's palette texture, already uploaded.

What three feature is switched off: nothing of three's draws the right half. three's renderer, materials, node system,
pipeline cache and bindings are what the raw side replaces by hand; three's own culling is off as everywhere.

## Targets

- Headline: commands the raw side encodes a frame, with three's count for the same town beside it.
- Budgets at risk: main-thread script (two culled towns are still one cull, but tens of thousands of commands at 4
  objects a draw is the point of the Play control, and is over budget by design); draw calls (the same); GPU time (the
  town is drawn twice at full resolution, each with 4x multisampling, and then composited: three full-screen targets
  where E02 has one).

## Spikes

- Can raw WebGPU draw into a texture three owns, on the device three owns, in the same frame? _Yes: see D72._
- Does a render bundle replay with indirect draws whose counts change every frame? _Yes: the bundle holds the commands,
  the buffer holds the counts._

## Prediction (before building)

_For the human._

## Measurements

| Device                                                 | Headline number                                              | CPU ms             | GPU ms                             | Notes                                                                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------ | ------------------ | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software WebGPU, off screen (agent) | 48 commands a frame raw, 271 by three, for the same 19 draws | raw: script 0.2 ms | raw pass 1,041; three's pass 1,177 | Not a phone, not a real GPU. 411 of 518,400 pixels differ. 32 a draw: 678 commands; bundled: 6. Reuse off: 4 objects made a frame |

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Not run on a phone, and not on a real GPU: captures run on a software WebGPU adapter, off screen.

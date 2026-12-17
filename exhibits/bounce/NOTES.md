# E5.4 Bounce

Teaches: global illumination the cheap way: light gathered ahead of time at a grid of points, stored as spherical
harmonics, and blended between the eight probes round each pixel. Needs: basic

## Beats

- Hook: a small town at dusk, lit by nothing but a low sun and the sky. One block is an open square with a thin red wall
  standing in it. The sun catches the wall, and the paving in front of it, and the pale house fronts facing it, glow
  red: color that no light in the scene has. The wall slides slowly along the square and the glow follows it.
- Reveal: the Lens. Inside it the town shows only the light the probes give it, and the probes themselves appear: a grid
  of small balls hanging in the air, each painted with the light it holds, redder towards the wall. A ball inside a
  building is hatched red (it holds nothing); a ball whose light is out of date has a yellow ring.
- Break it: Bounce off. The probes' light is removed and every shadow is flat black: what the sun does not reach
  directly has no light at all. "Light in shadow" falls to 0%.
- Play: probe spacing (3 m, 2 m, 1.5 m: fewer probes is a smaller bake and a blurrier, leakier answer, and costs the
  frame nothing), and the wall's position. Two switches show the technique's two failure modes, each with its fix.
- Failure one, **Visibility** off: the plain blend takes light from any nearby probe, so the red comes through the thin
  wall onto the paving behind it, and probes buried in buildings darken the walls round them. "Red behind the wall"
  doubles.
- Failure two, **Relight** off: slide the wall and the glow stays where the wall was, because the probes still hold the
  old light. "Probes up to date" falls; switch Relight back on and they are gathered again, a few a frame, nearest the
  wall first.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

The idea is in three files in `packages/core`, each written to be read, because the bake (Node) and the exhibit
(browser) run the same code:

- `sh.ts`: spherical harmonics, two bands. Twelve floats hold "how bright, and leaning which way" per color channel.
- `probe-gather.ts`: what one probe sees. 192 rays; a ray that reaches the sky brings the sky's color, a ray that hits a
  surface brings that surface's color times the light arriving on it (the sun, if a second ray reaches it, plus what the
  probes already hold: the second bounce). The same rays record how far the probe sees, and find a probe that is inside
  a building.
- `probe-grid.ts`: the blend. Find the cell, weigh its eight probes by nearness, and (the visibility test) give no say
  to a probe that cannot see the point.

The world the rays see is every object's bounding box in one color, the average of the kit's palette over that model
(`core/box-tracer.ts`, `tools/bake/src/probes.ts`). `technique.ts` in this folder is the part only the exhibit has:
which probes a moved wall has made stale, and gathering them again a few a frame.

On the GPU (`gfx/probe-field.ts`, `gfx/probe-light.tsl.ts`): the probes are two textures, and every lit pixel reads its
eight probes: 24 exact reads of the light and 8 filtered samples of the view distances. The sun's own shadows are a
shadow map drawn each frame.

**Every probe live** (a switch, off by default; Track R, D83): the same gather done on the GPU, for every probe at once,
in the frame the wall moves (`gfx/live-probes.ts`, `gfx/live-probes.tsl.ts`). Five draws: every ray of every probe
walked through a tree of the town's boxes and its answer kept in one texel; each probe's light from the sun alone, added
up from its rays; its view distances; the light those probes send to the surface each ray met, a texel a ray again; and
the light once more with that arriving on every surface (D88 says why the fourth is a draw of its own). No probe is ever
stale, so "probes holding old light" stays 0 with Relight off, and "rays cast this frame" is the gather's bound (probes
by 192 by 2) in a frame the wall moved and 0 in a frame it did not.

What three feature is switched off: three's `LightProbeGrid` addon, its light probes and its shadow maps are not used.
The probes, their bake and their blend are ours (rule 4); the addon was read as a reference, as E5.2's was. Nothing here
is a three light: the materials are `MeshBasicNodeMaterial` with the lighting written out.

## Targets

- Headline: probes up to date, of about 1,000 at the default spacing. The bake's ray count is beside it: over half a
  million rays that the frame does not cast.
- Budgets at risk: fill rate (32 texture reads a pixel on every lit surface, on top of a shadow-map pass: the device
  pass says full-screen work is what this phone pays for); main-thread script while the wall moves (a few probes a frame
  are gathered in script, about 300 rays each); texture uploads while relighting (both probe textures are uploaded
  whole).

## Spikes

- Does a two-band probe grid read as bounced light at all, with boxes for geometry? _Answered by building it: see
  Measurements and the captures._
- Is the light bake fast enough in Node to run on every build? _Yes: about two seconds for all three spacings (D69)._

## Prediction (before building)

_For the human._

## Measurements

| Device                              | Headline number                                                   | CPU ms                              | GPU ms                                 | Notes                                                                                                                                                                                                                                                         |
| ----------------------------------- | ----------------------------------------------------------------- | ----------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software (agent) | 1,080 of 1,080 probes up to date; 601,950 bake rays               | relight 2.3 ms for 4 probes a frame | WebGPU, software: shadow 47, scene 654 | Not a phone. 21 draws, 143,424 triangles. Leak counter 31% with Visibility, 61% without; light in shadow 27%, 0% with Bounce off                                                                                                                              |
| iPhone                              | 1,080 of 1,080 probes up to date                                  | 1.0                                 | 3.3                                    | Device pass 2026-12-04, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. stale 0, solid 67, shadowLight 27, leak 31, bakeRays 601,950, bakeMs 769, rays 0, relightMs 0, drawCalls 21, triangles 143,424           |
| Headless Chromium, software (agent) | Every probe live: 1,080 of 1,080, 0 stale, 0 unlike script's bake | probes pass 26 (WebGL 2, software)  | WebGPU, software: probes 207           | Not a phone. Shot `live`: wall at 3 m, Relight off. One gather is at most 414,720 rays (2 m); 918,528 at 1.5 m, over D80's 740,000. Furthest probe from script: 0.004                                                                                         |
| iPhone                              | 1,080 of 1,080 probes up to date                                  | 2.0                                 | 3.7                                    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 27.0 ms; 1 long of 601. Pixel ratio 2.00. stale 0, solid 67, shadowLight 27, leak 31, bakeRays 601,950, bakeMs 810, rays 0, relightMs 0, unlike 0, drawCalls 21, triangles 143,424 |

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone, 2026-12-04);
the device checklist is still open. The wall was not moved, so the relight (four probes a frame in script) and the two
whole-texture uploads were not measured: `rays 0, relightMs 0`.

Chromium 153's software renderer (SwiftShader behind ANGLE, which is what a capture draws with) could not build the live
gather while the blend of eight probes sat inside the loop over a probe's 192 rays: its GPU process grew past 13 GB and
was ended, the page lost its WebGL context, and the read-back never came. Chromium 158 built the same shader in about
240 MB. The blend is a draw of its own since D88, and both build it.

Every probe live has not been on a phone. To measure there: the wall sliding with the switch on, at 2 m and at 1.5 m
(the `probes` pass in the HUD's strip, and whether the frame holds), and that the red glow follows the wall with no
probe left behind.

# E32 Fewer Pixels

Teaches: dynamic resolution: when a frame is too slow, draw fewer pixels and scale up. Why phones need it more than
desktops: heat. Needs: basic

## Beats

- Hook: fog rolls in over a town and thins again, by itself, in a slow cycle. Each layer of fog is a sheet of blended
  pixels over most of the screen, so the frame gets slower as it thickens. A plot stands in the sky: the pixel ratio as
  a staircase and the frame time as a line against its budget. As the fog thickens the staircase steps down and the
  frame time comes back under the line; as it clears, the staircase climbs again. The headline reads "pixels drawn N of
  M", M being the screen at its own resolution. If the device never slows, the next cycle brings twice the fog.
- Reveal: the Lens, as a wipe or a circle. Its side of the screen is drawn at the device's own resolution; the rest is
  what the governor is really showing, scaled up. This costs a second render of the scene while the Lens is out.
- Break it: Governor off. The resolution is locked at native; raise the fog and the frame-time strip climbs over its
  budget and stays there.
- Play: fog, from none to 96 layers (moving the slider takes it off autopilot; Auto hands it back), and the floor the
  governor may not go below (half, three quarters, or all of the screen's CSS resolution).
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

The governor has run in every exhibit since Phase 1, and it is the page to read: `packages/core/src/governor.ts`, about
sixty lines. Feed it one frame time a frame. Twenty frames more than a fifth over budget and it lowers the pixel ratio a
quarter; three calm seconds and it tries a quarter higher, waiting twice as long after each raise that had to be undone.
`src/technique.ts` is the exhibit's half: the two settings it changes, the fog that is the load, and the autopilot that
pushes the device until the governor has something to do.

What the governor changes is the size of the canvas's drawing buffer (`renderer.setPixelRatio`); the browser scales the
canvas back up to the page. Nothing of three's is switched off here: three has no dynamic resolution of its own.

## Targets

- Headline: with the governor on, the frame time returns under its budget within a second or two of the fog thickening,
  on both reference phones; locked at native it does not.
- Budgets at risk: the frame, by design. The fog is one draw call however thick it is.

## Spikes

None.

## Prediction (before building)

_For the human._

## Measurements

| Device | Headline number | CPU ms | GPU ms | Notes |
| ------ | --------------- | ------ | ------ | ----- |

## What surprised me

## Explanation, in my own words

## Device quirks found

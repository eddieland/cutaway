# E00 Hello, X-ray

Teaches: how to read every other exhibit: the Lens, the observer, the HUD, the break-it switch.
Needs: basic

## Beats

- Hook: a small island turns slowly with the Lens already on. Drag across it: wireframe, bounding boxes and labels follow the finger (or the mouse).
- Reveal: Observer. The view glides out; your own camera is a small frustum circling the island, and a second view shows what it sees.
- Break it: Batching off. Each of the 56 objects gets its own draw call and the headline jumps from about 15 to about 60.
- Play: Lens size, and the "under the Lens" counter, which follows the finger.
- Captions (max five): first drafts in `src/lesson.ts`.

## Technique

`technique.ts` explains the Lens: one shared uniform, one per-pixel test, a `mix` at the end of each material. The file holds the CPU version of the same test, used for the "under the Lens" counter.

## Targets

Every kit tool works on both phones; state survives a round trip through the URL.

## Spikes

S2 (headless GPU) was run while building this exhibit. Answer in docs/DECISIONS.md, D13.

## Prediction (before building)

_For the human._

## Measurements

| Device | Headline number | CPU ms | GPU ms | Notes |
| ------ | --------------- | ------ | ------ | ----- |

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Nothing here has run on a phone.

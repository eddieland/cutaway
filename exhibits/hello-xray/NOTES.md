# E1.1 Hello, X-ray

Teaches: how to read every other exhibit: the Lens, the observer, the HUD, the break-it switch. Needs: basic

## Beats

- Hook: a small island turns slowly with the Lens already on. Drag across it: wireframe, bounding boxes and labels
  follow the finger (or the mouse).
- Reveal: Observer. The view glides out; your own camera is a small frustum circling the island, and a second view shows
  what it sees.
- Break it: Batching off. Each of the 56 objects gets its own draw call and the headline jumps from about 16 to 58.
- Play: Lens size, and the "under the Lens" counter, which follows the finger.
- Captions (max five): first drafts in `src/lesson.ts`.

## Technique

`technique.ts` explains the Lens: one shared uniform, one per-pixel test, a `mix` at the end of each material. The file
holds the CPU version of the same test, used for the "under the Lens" counter.

## Targets

Every kit tool works on the phone; state survives a round trip through the URL.

## Spikes

S2 (headless GPU) was run while building this exhibit. Answer in docs/DECISIONS.md, D13.

## Prediction (before building)

_For the human._

## Measurements

| Device            | Headline number | CPU ms | GPU ms | Notes                                                                                                                                                                         |
| ----------------- | --------------- | ------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iPhone 18 Pro Max | 29 draw calls   | 1.0    | 0.9    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 18.0 ms; 0 long of 601. Pixel ratio 2.00. objects 56, underLens 38, drawCalls 29, triangles 33,097 |
| iPhone            | 29 draw calls   | 2.0    | 0.7    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 24.0 ms; 0 long of 601. Pixel ratio 2.00. objects 56, underLens 38, drawCalls 29, triangles 33,097 |

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open.

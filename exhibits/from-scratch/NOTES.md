# E1.2 From Scratch

Teaches: what a game engine does every frame before the graphics card colors a pixel, and why the answer is different
for every kind of game: what is on screen, in what order it is handed over, and what has to cross to the card. Needs:
basic

For someone who writes software and has never drawn a triangle. Five games side by side, and so it breaks the one-idea
rule on purpose (D90).

## Beats

- Hook: a gallery at night (boarded floor, spotlit plinths, benches) with five bays. In each, a game plays on the wall,
  drawn a pixel at a time by script (`technique.ts`). On the plinth in front stands the world it is drawn from, made of
  the boxes the game holds, with the game's camera drawn over it. A conveyor between them carries a crate for each
  request to the card. The hall is drawn by the graphics card.
- Reveal, a bay at a time (the Game control walks them; the gallery's front page walks them by itself):
    1. **2D platformer.** A grid of tile numbers. The window is sixteen columns; the rest is never looked at. Four
       requests a frame (backdrop, hills, tiles, sprites), back to front, because the last copy wins. The hills slide at
       half the camera's speed on the plinth too.
    2. **Isometric.** The same grid corner-on. Everything is one request; the order inside it is column plus row,
       farthest first, with the walker slotted in among the trees.
    3. **2.5D side-on.** A real 3D street played along one line. Jumping only looks at what touches the line. One
       frustum test and one request a thing, in no order: the depth buffer decides.
    4. **Block world.** A grid of block numbers in sixteen chunks. Only faces touching air are made. The walker digs a
       block now and then; that chunk alone is remade and sent (a yellow crate, and the chunk glows on the plinth).
       Nearest chunks first, so that far pixels fail the depth test early.
    5. **3D shooter.** Too far (violet), off screen (red), behind a wall in a 32 by 24 depth picture (orange). Far
       people are drawn as one box, near ones with arms and legs. Then a depth pass, a color pass grouped by material,
       the sky where nothing was drawn, and a finishing pass.
- Slow motion: one frame taken apart. The screen fills in the engine's order, the thing being drawn lights up on the
  plinth, what is still to come is gray, and the conveyor crawls.
- Break it: none (D90). Play: which game, slow motion.
- Captions (five a game): first drafts in `src/lesson.ts`, swapped as the visitor changes bay.

## Technique

`technique.ts` is a renderer in about 340 lines of script with no three in it: `copySprite` (all of 2D), `project` and
`fillTriangle` (edge functions, the top-left rule, the depth test, blending, perspective correction). Every screen is
drawn by it. `game.ts` is what the five games share: the world as boxes, a fate for each thing, a draw list, a report.
`raster.ts` adds what the 3D games need: an eye with its frustum planes, cutting at the near plane, a box and a face.
Each game is one file (`platformer.ts`, `isometric.ts`, `side-on.ts`, `blocks.ts`, `shooter.ts`): its world, a step of
play, `plan` (the engine's decisions) and `draw`. `bay.ts` puts a game on a wall and a plinth.

Each bay points on to the exhibit that takes its decision further: E2.1, E2.3, E2.2, E6.3 and E2.5.

## Targets

Draw calls under 30 (the capture shows 14). Script is the cost: the visited bay plans and draws every frame, and one
other bay in turn. Measured in Node on the build machine (not a phone), plan and draw at 128 by 96, averaged over 300
warm frames: platformer 0.24 ms, isometric 0.40 ms, 2.5D 0.90 ms, block world 1.11 ms, shooter 1.46 ms. Turning the
picture into bytes for the screen and copying the plinth's boxes come on top. The budget for script is 5 ms a frame on
the phone, which only the phone can confirm.

## Spikes

None listed.

## Prediction (before building)

_For the human._

## Measurements

| Device                      | Headline number           | CPU ms | GPU ms | Notes                                                                                                                                                                                                              |
| --------------------------- | ------------------------- | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Headless Chromium, software | 353 of 1,043 drawn        | n/a    | n/a    | Shot `hall`, WebGL 2. 14 draw calls, 40,319 triangles. Counts only, no timings                                                                                                                                     |
| iPhone                      | 384 of 1,043 things drawn | 2.0    | 1.1    | Device pass 2026-12-17, webgpu, shot `hall`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. offScreen 647, hidden 9, tooFar 3, requests 113, bytes 68,276, drawCalls 14, triangles 40,307 |

Per bay, from the capture run (drawn of things, requests to the card): platformer 63 of 166, 4; isometric 215 of 656, 1;
2.5D 49 of 157, 49; block world 10 of 16, 10; shooter 16 of 48 with 3 hidden and 4 too far, 34.

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone, 2026-12-17),
in the hall; the device checklist is still open. No bay was opened on the phone.

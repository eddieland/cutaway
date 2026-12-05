# E1.2 From Scratch

Teaches: a picture is a grid of numbers, and all of computer graphics is deciding them: copy them (2D), land triangles
on them and fill between (3D), or hand a graphics card a small program to run for every one. Needs: basic

For someone who writes software and has never drawn a triangle. It is a hall of five rooms, and so breaks the one-idea
rule on purpose (D86).

## Beats

- Hook: a gallery at night (boarded floor, spotlit plinths, benches) with five lit screens of large pixels, each showing
  the same small model another way. Every screen is drawn by script (`technique.ts`); the hall and the model on each
  stand are drawn by the graphics card.
- Reveal, a room at a time (the Room control walks them; the gallery's front page walks them by itself):
    1. **Pixels.** A street scrolls by, made of copied sprites. The Lens splits each pixel into its red, green and blue;
       "Pull the layers apart" lifts the three sheets of sprites off the wall.
    2. **Triangles.** The eye, its film and the model stand in front of the screen. "Triangles drawn" stops the frame
       partway; the Lens shows the depth each pixel keeps.
    3. **Hardware.** One program on two screens: script colors a few pixels a step, the graphics card all of them every
       frame. On the floor, what crosses from one to the other, in bytes.
    4. **Shaders.** Pick the pixel program (color, normal, light, bands), switch on a corner program that sways the
       model, and tap any pixel to see what it was handed (its three corners' shares) and what it returned.
    5. **Eras.** The same model as 1979 (lines), 1985 (sprites), 1992 (flat triangles), 1996 (light per vertex) and 2001
       (light per pixel) could draw it. The "light sums" counter is the fifty years: 0, 0, one a triangle, one a vertex,
       one a pixel.
- Break it: one Technique switch; each room says what it takes away, and "pixels wrong" counts the damage against the
  picture the technique would have drawn. Pixels: back-to-front order. Triangles: the depth test. Hardware: keeping the
  model in the card's memory (the bytes counter jumps instead). Shaders: blending between corners. Eras:
  perspective-correct textures.
- Play: pixels across, sprites, triangles drawn, script workers, pixel program, corner program, year.
- Captions (max five a room): first drafts in `src/lesson.ts`, swapped as the visitor changes room.

## Technique

`technique.ts` is a renderer in about 340 lines of script with no three in it: `copySprite` (all of 2D), `drawLine`,
`project` (a point through a camera matrix onto the picture) and `fillTriangle` (edge functions, the top-left rule, the
depth test, blending by each corner's share, perspective correction, then a call to the pixel program). Everything on a
screen in the hall is drawn by those four. `mesh.ts` runs them over a model, `programs.ts` holds the pixel programs, and
`eras.ts` the five historical ways of using them. The same programs are written again as shaders (`specimen.tsl.ts`,
`ball.tsl.ts`) for the graphics card's copy of the model.

Each room points on to the exhibit that takes its idea further: E5.3, E2.2, E5.5, E5.1 and E5.6.

## Targets

Draw calls under 30. Script's renderer is the cost: the visited room draws every frame and one other room in turn.
Measured in Node on the build machine (not a phone): 0.3 ms a frame for the lines era, 1.2 ms for flat triangles, 1.0 ms
for light per vertex and 2.3 ms for light per pixel, each at 160 by 120 with a model of 368 triangles. The budget for
script is 5 ms a frame on the phone, which only the phone can confirm.

## Spikes

None listed. One question came up while building: can script read the kit's palette texture, so that its colors match
the card's? Yes: `readPalette` draws the texture into a 64 by 64 target once and reads it back, on both backends.

## Prediction (before building)

_For the human._

## Measurements

| Device                      | Headline number       | CPU ms | GPU ms | Notes                                                                           |
| --------------------------- | --------------------- | ------ | ------ | ------------------------------------------------------------------------------- |
| Headless Chromium, software | 23,131 pixels colored | n/a    | n/a    | Shot `hall`, WebGL 2. 12 draw calls, 2,097 triangles. Counts only, not a timing |

Break-it counters from the capture run: pixels wrong 284 (Pixels), 50 (Triangles), 1,201 (Shaders), 273 (Eras); bytes to
the card 12,288 to 111,024 (Hardware).

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Never run on a phone or on the WebGPU backend: captures run on WebGL 2 with a software renderer.

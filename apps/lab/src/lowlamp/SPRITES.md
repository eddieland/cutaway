# Lowlamp: the pictures

The game asks for a picture by name and frame, and nothing else in it knows how a picture was made. Every name is in
[sprites.ts](./sprites.ts). Today each is drawn in code, in [drawings.ts](./drawings.ts), as a stand-in.

## To put a real picture in

1. Make a PNG with all frames of one sprite side by side, left to right, with no gap: a sprite of 16 × 16 with 4 frames
   is a PNG of 64 × 16.
2. Save it as `sprites/<name>.png` in this folder, such as `sprites/hero-walk.png`.
3. Build. It takes the place of the drawing; no code changes. A name without a PNG keeps its drawing, so they can come
   one at a time.

`tools/lowlamp/src/lowlamp.test.ts` fails if a PNG has another name or another size than the table says.

## What every picture keeps to

- Whole pixels, no soft edges: a pixel is there or it is not. Clear where there is nothing.
- Side view. Figures face **right**; the game turns them around.
- A figure stands on the bottom row of its frame. The tunnel around it is one tile, 16 pixels, wide and high.
- `ground-*` and `dug-*` fill the whole tile and repeat without a seam, in any order of their frames.
- `dug-*` is quiet and much darker than its ground: what is dug must read as empty.
- `ore-*`, `rim-*`, `cracks`, `boulder` and `grass` lie over a ground tile, so they are clear around the thing itself.
- The game darkens everything with the lamp afterward. Draw it as if in full light.
- The figure must be readable at 16 pixels before it is pretty: lamp first, then hat, then pick.

## The list

| Name              | Frame    | Frames | PNG       | What it is                                                     |
| ----------------- | -------- | ------ | --------- | -------------------------------------------------------------- |
| `hero-idle`       | 16 × 16  | 2      | 32 × 16   | stands and breathes, faces right                               |
| `hero-walk`       | 16 × 16  | 4      | 64 × 16   | walks, faces right                                             |
| `hero-climb`      | 16 × 16  | 2      | 32 × 16   | climbs or slides, seen from behind                             |
| `hero-dig-side`   | 16 × 16  | 2      | 32 × 16   | pick raised, pick down; faces right                            |
| `hero-dig-down`   | 16 × 16  | 2      | 32 × 16   | pick raised, pick down; digs below                             |
| `hero-dig-up`     | 16 × 16  | 2      | 32 × 16   | pick low, pick high; digs above                                |
| `hero-drill-side` | 16 × 16  | 2      | 32 × 16   | leans on the drill, faces right                                |
| `hero-drill-down` | 16 × 16  | 2      | 32 × 16   | stands on the drill                                            |
| `hero-drill-up`   | 16 × 16  | 2      | 32 × 16   | holds the drill over the head                                  |
| `hero-out`        | 16 × 16  | 1      | 16 × 16   | asleep on the ground, lamp out                                 |
| `helper-walk`     | 16 × 16  | 2      | 32 × 16   | the small clay helper, a candle on its head                    |
| `helper-dig`      | 16 × 16  | 2      | 32 × 16   | the helper scratches at the rock                               |
| `ground-1`        | 16 × 16  | 4      | 64 × 16   | loam, solid; four that tile with each other                    |
| `ground-2`        | 16 × 16  | 4      | 64 × 16   | blue clay, solid                                               |
| `ground-3`        | 16 × 16  | 4      | 64 × 16   | slate, solid                                                   |
| `ground-4`        | 16 × 16  | 4      | 64 × 16   | hot basalt, solid                                              |
| `ground-5`        | 16 × 16  | 4      | 64 × 16   | the old walls, brick, solid                                    |
| `dug-1`           | 16 × 16  | 2      | 32 × 16   | the back of a dug tunnel in loam, dark and quiet               |
| `dug-2`           | 16 × 16  | 2      | 32 × 16   | the same in clay                                               |
| `dug-3`           | 16 × 16  | 2      | 32 × 16   | the same in slate                                              |
| `dug-4`           | 16 × 16  | 2      | 32 × 16   | the same in basalt                                             |
| `dug-5`           | 16 × 16  | 2      | 32 × 16   | the back wall of the halls; the second is a pillar             |
| `rim-1`           | 16 × 16  | 4      | 64 × 16   | over loam that borders a tunnel: top, right, bottom, left edge |
| `rim-2`           | 16 × 16  | 4      | 64 × 16   | the same for clay                                              |
| `rim-3`           | 16 × 16  | 4      | 64 × 16   | the same for slate                                             |
| `rim-4`           | 16 × 16  | 4      | 64 × 16   | the same for basalt                                            |
| `rim-5`           | 16 × 16  | 4      | 64 × 16   | the same for the old walls                                     |
| `grass`           | 16 × 16  | 2      | 32 × 16   | over the top row of loam, clear below                          |
| `sand`            | 16 × 16  | 2      | 32 × 16   | loose sand that falls                                          |
| `boulder`         | 16 × 16  | 1      | 16 × 16   | a hard stone, over the ground                                  |
| `gas`             | 16 × 16  | 2      | 32 × 16   | a pocket of gas in slate, breathing                            |
| `ore-1`           | 16 × 16  | 3      | 48 × 16   | copper over the ground: in the rock, rich, lying loose         |
| `ore-2`           | 16 × 16  | 3      | 48 × 16   | jade, the same three                                           |
| `ore-3`           | 16 × 16  | 3      | 48 × 16   | amber, the same three                                          |
| `ore-4`           | 16 × 16  | 3      | 48 × 16   | ember, the same three; it glows                                |
| `ore-5`           | 16 × 16  | 3      | 48 × 16   | star glass, the same three                                     |
| `cracks`          | 16 × 16  | 3      | 48 × 16   | over a tile that is being broken: a little, half, nearly       |
| `water`           | 16 × 16  | 2      | 32 × 16   | the top 3 rows are the surface; the game cuts it to the level  |
| `rope`            | 16 × 16  | 1      | 16 × 16   | a rope down the middle, tiles upward                           |
| `bomb`            | 16 × 16  | 2      | 32 × 16   | a bomb, its fuse flickering                                    |
| `balloon`         | 16 × 32  | 2      | 32 × 32   | the paper balloon that carries a full bag home                 |
| `lost-bag`        | 16 × 16  | 1      | 16 × 16   | the bag, where your light went out                             |
| `old-lamp`        | 16 × 32  | 3      | 48 × 32   | an old standing lamp: dark, then two frames burning            |
| `seal`            | 16 × 16  | 1      | 16 × 16   | the door above the last room                                   |
| `great-lamp`      | 80 × 112 | 3      | 240 × 112 | what waits at the bottom: dark, then two frames burning        |
| `tent`            | 64 × 48  | 1      | 64 × 48   | the camp: a tent with a light inside                           |
| `fire`            | 16 × 16  | 3      | 48 × 16   | the camp fire                                                  |
| `winch`           | 32 × 32  | 2      | 64 × 32   | the winch over the shaft, once it is bought                    |
| `tree`            | 32 × 64  | 2      | 64 × 64   | two bare trees                                                 |
| `icon-pick`       | 16 × 16  | 1      | 16 × 16   | in the shop                                                    |
| `icon-bag`        | 16 × 16  | 1      | 16 × 16   | in the shop                                                    |
| `icon-lamp`       | 16 × 16  | 1      | 16 × 16   | in the shop                                                    |
| `icon-feet`       | 16 × 16  | 1      | 16 × 16   | in the shop                                                    |
| `icon-way`        | 16 × 16  | 1      | 16 × 16   | in the shop                                                    |
| `icon-bomb`       | 16 × 16  | 1      | 16 × 16   | in the shop                                                    |
| `icon-help`       | 16 × 16  | 1      | 16 × 16   | in the shop                                                    |
| `icon-coin`       | 16 × 16  | 1      | 16 × 16   | beside every price                                             |

How many frames go by in a second: walking 11, climbing 9, standing 1.6, drill 20, helpers 6, fire 7, bomb 12, winch 16
while it turns, water 3, gas 1, lamps 6. The pick's two frames follow the blows. All of them loop.

## The palette

These 31 colors and no others, so that a new picture sits beside the old ones.

| Color     | Color     | Color     | Color     |
| --------- | --------- | --------- | --------- |
| `#0b0a14` | `#1a1630` | `#33274e` | `#5a3a5e` |
| `#8c4a45` | `#c8703c` | `#f0a040` | `#ffd76a` |
| `#fff3c8` | `#b98a56` | `#d9b47a` | `#6b4632` |
| `#452d2c` | `#36232a` | `#4c6a3a` | `#9cbf4a` |
| `#2f8f78` | `#8fe3ac` | `#33567c` | `#4f86b0` |
| `#8fd0d8` | `#1d2d4a` | `#4a4e63` | `#7a8296` |
| `#2d2f42` | `#e0452c` | `#ff8a5c` | `#7a2230` |
| `#36142a` | `#c9bfae` | `#94897f` |           |

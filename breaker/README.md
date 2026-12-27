# Breaker

A browser game: ride the face of a wave taller than a church and stay ahead of the break. It is made for a computer, and
a phone rides it by tilting.

The wave breaks along its crest, toward you. Hold `D` to press into the wall and turn your eyes to steer: look into the
wall and you climb, look away and you drop. Height is speed, the water is quickest just ahead of the break, and between
the peaks you fly.

It began as a prototype in [eddieland/cutaway](https://github.com/eddieland/cutaway/pull/65), which also gave it the
renderer setup, the resolution governor, the seeded random numbers and two small page helpers.

## Run it

```sh
npm install
npm run dev
```

Open the address it prints on a computer and click. Then:

- **Mouse** to look, **D** into the wall, **A** away from it. The arrow keys work too, and W and S push a little.
- **R** starts over, **Esc** pauses.
- A fall puts you back in the air a little earlier on the wave within half a second, and the clock keeps running.

On a phone the same wave rides itself until you tap **Tilt to play**. Then the phone is the board:

- **Lean it right**, into the wall, and you climb. **Lean it left** and you drop. Held level, the board slowly slides
  down.
- The way you hold it at the start is the middle, sitting, lying or standing, tall or sideways. **A tap** anywhere sets
  the middle again.
- The pause button has three feels (calm, normal, quick) and the way back to the wave that rides itself.
- The screen is a window: the horizon stays level in the room while the phone leans. Reduced motion turns that off.

An iPhone asks first whether the page may feel motion. If the answer is no, the page says so and the wave goes on riding
itself. There is no steering by touch.

| In the address | Does                                                                                      |
| -------------- | ----------------------------------------------------------------------------------------- |
| `?gl=1`        | WebGL 2, which iPhones get anyway                                                         |
| `?webgpu=1`    | WebGPU on an iPhone too                                                                   |
| `?light=1`     | Fewer points in the sea and less spray, for a slow machine                                |
| `?phone`       | The page that a phone gets                                                                |
| `?step=1`      | Time stands still until `breaker.advance(ms)` is called: for a script that plays          |
| `?offscreen=1` | Draws without showing it: how to check WebGPU on a machine with no GPU (`gfx.readPixels`) |

## What is in it

- **One wave, as a formula.** Four curves and a few numbers a slice (how high, how wide, how far it turns over, which
  curve, where it stands) make the whole sea. The rider and the picture read the same table of curves
  (`src/core/wave.ts`), so the water you see is the water you ride.
- **One course** of 4,200 m in seven stretches: a mountain 100 m high at sunset, low round hills at noon, a square blue
  room, a wall of two storeys with a shelf in a storm, three red teeth to leap between, a low bay under the moon that
  bends around you, and a long golden room out. Each has its own curve, size, sky, water and foam (`src/app/moods.ts`).
- **Your best ride** goes along as a mark on the small map, and the clock says how far behind it you are. It stays in
  the browser, and nothing is sent anywhere.
- **All of it is made in code**, picture and sound: there are no model, texture or audio files.

`src/core` is the riding: wave, rider and a steady rider, without a screen. For a phone, `tilt.ts` turns what the
sensors say into a lean and `lean.ts` turns the lean into a ride. `src/app` is the page around it, three.js with TSL.
`tools` holds the bots, their tests and the browser check.

## Measured

By bots, not by people: `npm run bot -- crowd`, 24 slightly different riders of each kind.

|                                         | get home | without a fall | falls a ride | time        |
| --------------------------------------- | -------- | -------------- | ------------ | ----------- |
| does nothing                            | 0        |                |              |             |
| holds the key, never looks              | 0        |                |              |             |
| holds the key, looks where it goes      | 24       | 24             | 0.0          | 73 to 83 s  |
| keeps to the middle                     | 24       | 24             | 0.0          | 72 to 79 s  |
| climbs before the gaps                  | 24       | 24             | 0.0          | 77 to 80 s  |
| pumps up and down                       | 24       | 23             | 0.0          | 76 to 83 s  |
| clumsy: late eyes, lets go now and then | 24       | 5              | 2.5          | 75 to 223 s |

The same late, trembling hands with a mouse and by tilt, from invented sensor readings: `npm run bot -- tilt`, 24 of
each. They are not the hands of the table above, which are never late.

|                                    | get home | without a fall | falls a ride | time        |
| ---------------------------------- | -------- | -------------- | ------------ | ----------- |
| steady, with a mouse               | 24       | 20             | 0.2          | 78 to 103 s |
| steady, by tilt                    | 24       | 24             | 0.0          | 64 to 65 s  |
| carves up and down, with a mouse   | 24       | 7              | 1.1          | 69 to 130 s |
| carves up and down, by tilt        | 24       | 24             | 0.0          | 64 to 67 s  |
| clumsy, with a mouse               | 24       | 11             | 1.0          | 75 to 121 s |
| clumsy, by tilt                    | 24       | 21             | 0.1          | 62 to 78 s  |
| clumsy, by tilt, lying on the back | 24       | 19             | 0.3          | 62 to 93 s  |

By tilt the break runs up to 20 m/s harder after whoever gets away from it, so it is about 150 m behind instead of 300.
Two more rules differ: a lean works on any wall, and the flat sea in front of the wave carries (`src/core/lean.ts`). A
phone held still between 4 and 8 degrees to the right gets home as well, with a fall or more on the way; below that and
from 10 degrees on it never gets there.

A flick of 16 degrees in 80 ms is felt about one picture late (at 60 a second), a slow lean 0.4 degrees behind, and a
tremble of half a degree nine times a second comes through as 0.13.

## Not checked

**Tilting has not been felt by anybody.** Every reading was invented. Only a real phone can say whether 19 degrees for a
full lean fits a wrist, whether the horizon that turns the other way feels like a window or makes seasick, whether the
picture runs smoothly there, whether the screen stays on, and whether an iPhone's question and its screen turning go as
they should.

The frame rate on a real graphics card, how it sounds, and how the mouse feels in a hand: everything here was drawn in
software, and bots have no hands.

MIT, see [LICENSE](LICENSE).

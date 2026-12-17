# E6.17 Only What Changed

Teaches: a generated world needs no save file, only the list of what the player changed; the function supplies the rest.
The price is that the function can never change again. Needs: basic

## Beats

- Hook: E3.6's world, with E6.3's dig and place. Stop, tap the ground, and a block is gone; switch to place and build.
  The headline is "bytes in the save", which starts at 1 and grows by about three with every block. The address bar
  holds the save: copy the link, open it on another device, and the tunnel and the tower are there.
- Reveal: the Lens darkens everything the function made and leaves only what is stored: placed blocks lit and solid, dug
  ones as blue wire ghosts. On the HUD the save is listed byte by byte, in hexadecimal, its last rows, a few more with
  every tap.
- Break it: Only changes off. Every chunk that holds an edit is stored entire, 65,536 bytes each: the headline jumps
  from hundreds to hundreds of thousands, "fits in a link" goes from 1 to 0, and the link stops carrying the save. The
  second switch, Terrain update, moves one constant of the generator (the terrain's roughness, 0.5 to 0.6) and makes the
  world again under the same edits: the tower hangs in the air or stands in a pit, the trench is a row of holes in a
  hillside, and "edits still in place" falls from 100%.
- Play: dig and place. Put a block back as it was and the save shrinks: an edit that equals the function's answer is not
  an edit. Travel speed. Clear edits.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts`, in five steps. The edits are one sorted list (by x, then z, then y) of four whole numbers each:
where, and what the block is now. `setEdit` changes a block and drops any edit that equals what the function says.
`encodeSave` writes a version byte and then, for each edit, three variable-length integers: the steps in x, z and y from
the edit before, with the block's kind in the low three bits of the last. `toLink` turns the bytes into the 64
characters a link carries without escaping. `editsFor` picks the edits a chunk and its one-block border need, and the
worker lays them over the generator's blocks with E6.3's `applyEdits` before the surface is found. The two failures are
`wholeChunkBytes` and `stillInPlace`.

It runs on E3.6's pipeline: E3.3's streamer, E3.6's generator in the worker pool. A request to a worker carries two more
things than E3.6's: the terrain's roughness, and the chunk's edits.

three's culling is off, and nothing of three's is the lesson.

Things the brief did not say, or said differently, chosen here:

- _Digs happen between steps_ (spike SW3, D81). A tap digs or places where it lands; the stick steers. Nothing asks for
  two thumbs. The first tap also ends the autopilot, so the world holds still for the second.
- _Only cut stone is placed._ The terrain never makes it, which is how the Lens tells a placed block from a generated
  one without any data beside the mesh: the fragment's color comes from that one swatch of the palette.
- _A chunk is made again round the streamer._ E3.6's chunks are made once. An edit asks the workers for the chunk again
  and swaps its meshes in one frame, so the old surface stays until the new one is there. A chunk edited while the
  streamer is still making it is made again as soon as it is live.
- _"A strip along the screen's edge" is a list on the HUD:_ the save's last thirty bytes in hexadecimal, and a count of
  the rest.
- _"Edits still where they were made" counts columns, not blocks:_ an edit is in place if the old function and the new
  agree on the height of the ground in its column.
- _The terrain update is larger than "small":_ at 0.52 only one column in ten moved and nothing could be seen. At 0.6
  about half move, by one to three blocks.
- _A save over 2,000 characters of link is not written into the address bar._ The world still holds it; the HUD says it
  no longer fits. That is about 450 edits.
- _The save has a version byte,_ and a reader refuses another version. It is the smallest honest answer to the second
  switch: the save can at least know that the function it was made against is gone.
- _`replay=1` lays the link's save one edit at a time,_ thirty a second. The gallery's film uses it.
- _The worker plumbing is a third copy of E3.6's_ (D77 named E6.17 as the moment to make one in `kit`). It was not made:
  see D81.

## Targets

- Headline: 3 bytes a block in a tunnel; 362 bytes for 120 (the catalog's own number, which the test holds). The demo
  save in the shots is 147 edits in 446 bytes, 595 characters of link.
- Done when: a link reproduces, on another device, a world someone built in, and a hundred edits fit in a link short
  enough to send.
- Budgets at risk: main-thread script on a tap (the list is re-encoded whole, which is microseconds at these sizes), and
  the swap of a chunk's meshes inside one frame.

## Spikes

SW3, answered on the iPhone on 2026-12-04: one thumb takes turns, and all 29 digs were made with the stick let go.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number       | CPU ms | GPU ms | Notes                                                                                                                                                                                                                     |
| ------------------------------------ | --------------------- | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software renderer | 446                   | n/a    | n/a    | Agent's capture, webgl2, shot `hook`: 147 edits from a link, 595 characters, 3 chunks touched                                                                                                                             |
| Headless Chromium, software renderer | 196,608               | n/a    | n/a    | Shot `whole`: the same edits as three whole chunks; fits in a link 0                                                                                                                                                      |
| Headless Chromium, software renderer | 446                   | n/a    | n/a    | Shot `update`: edits still in place 47%                                                                                                                                                                                   |
| Headless Chromium, in a worker       | n/a                   | 3.3    | n/a    | One chunk made again with its edits (the HUD's "last chunk remade"); E3.6's is 1.8 to 5.3 ms there                                                                                                                        |
| iPhone                               | 446 bytes in the save | 1.0    | 0.8    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. edits 147, linkChars 595, fits 1, inPlace 100, touched 3, remeshMs 2, drawCalls 23, triangles 15,067 |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone, 2026-12-17);
the device checklist is still open. The save read 446 bytes for 147 edits, as it does headless.

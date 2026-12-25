# Twicelit (prototype, not to merge)

A small, dark, gothic Metroidvania for a phone, a keyboard or a controller. You are a swordsman of candle wax, and the
only light in a dead castle. Three areas, 17 rooms, three powers, three kinds of foes, one boss, and an end.

**What is its own:** every dash leaves you behind. Where the dash began, a cast of you hangs in the air for a second and
a half. All three powers are about that one thing, and no key is added for any of them:

| Power        | What it does                                                                         | What it opens          |
| ------------ | ------------------------------------------------------------------------------------ | ---------------------- |
| The Way Back | dash again, and the flame leaps back into the cast, with a small hop if it hung      | wide pits, high ledges |
| Weight       | the cast holds a plate down, stops what is thrown, and foes go for it instead of you | gates                  |
| The Burst    | the cast bursts as you come back                                                     | cracked walls          |

The boss puts out whatever burns, and cannot tell you from your cast.

## Play

```sh
npm run dev -w @cutaway/spike-twicelit
```

| Keys            | Keyboard           | Controller | Thumbs              |
| --------------- | ------------------ | ---------- | ------------------- |
| go              | arrows, or A and D | left stick | left half, anywhere |
| jump            | Z, Space or K      | A          | jump                |
| dash            | C, Shift or L      | B          | dash                |
| strike          | X or J             | X          | strike              |
| through a ledge | down               | down       | left thumb down     |
| map, pause      | Esc, P, M or Tab   | Start      | Map                 |

`?watch=1` shows the bot's whole game, `&skip=90` from that second on. `?room=k1&powers=7&col=20&row=12` begins in a
room, and keeps nothing. `?plain=1` leaves out every picture and shows the plain shapes that it was first played in.

The version in plain shapes, before the pictures, is commit `cceb533`.

## What is where

| Folder       | What                                                                                                  |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| `src/play`   | the game without its picture: `motion.ts` is how one moves, `rooms.ts` the rooms, `game.ts` the rest  |
| `src/check`  | the search that plays (`explore.ts`), what it proves (`prove.ts`), the bot (`bot.ts`, `people.ts`)    |
| `src/show`   | the page. `sprites.ts` is the list of everything that has a look, `looks.ts` decides picture or shape |
| `src/art`    | fills that list from PixelLab                                                                         |
| `public/art` | the pictures, and `index.json`, which says which there are                                            |

## Checked by programs

- `npm run prove -w @cutaway/spike-twicelit` searches every room with the real `stepBody` and says what can be reached
  with which powers, in what orders, and from where there is no way out. `--write` keeps the answer in
  `src/check/proof.json` (some minutes); a test fails when rooms or moves have changed since.
- `npm run bot -w @cutaway/spike-twicelit` plays from start to end with eyes that lag and hands that slip. `--write`
  keeps the keys, which a test plays again. `node src/check/people.ts 2` plays several people of each skill, among them
  a stranger who does not know the rooms.

What the proof says: the powers can be taken in one order only, the end needs all three, every room, bead and sconce can
be reached, and no place in reach has no way out.

What it does **not** say: that no trick exists. The search counts places less than 4 pixels apart as one and presses
keys for 4 frames at a time, so a trick finer than that could slip through (`--fine` looks at 2 pixels). It leaves out
foes, so being thrown by a blow, or leaping off the recoil of one, is not in it.

## What a reviewer found

One reviewer, who had not written it, played it by scripts of its own on 2026-12-25. What it measured, and what changed:

| Found                                                                     | Before  | After  |
| ------------------------------------------------------------------------- | ------- | ------ |
| The first pit that needs a dash, tries that cross it from the floor       | 27%     | 98%    |
| The same from the step before it                                          | 2%      | 76%    |
| The climb to the second power, when the thumb leaves the jump 50 ms early | 0%      | 58%    |
| The second pit of Ashwalk, from the step                                  | 19%     | 53%    |
| Fights with the boss won by striking without looking, with 4 health       | 7-19/40 | 1-6/40 |

Tries are jumps and dashes at random moments around the right ones, not people: the same for both columns. It also found
that a left thumb which slid down stopped the hero, that nothing said how to drop through a thin floor, that "Begin
again" lost a game with one tap, and that the picture bobbed with every jump. All of that is changed.

The same day the bot got stuck in a changed room, and that showed a fault in the search: it counted a place half way
through the leap back as ground to stand on. The proof was made again with the fault gone, and says the same. A test now
replays what the search finds with the game's own motion.

The four bots reached the end in 4:09 to 4:48 and none of them died, so they say that the game can be finished and
nothing about how hard it is.

Nobody has played it with real thumbs. The reviewer guesses 20 to 35 minutes for a first player.

## Pixel art from PixelLab

Every being, thing, floor and backdrop is a picture from PixelLab, made on 2026-12-25 after Eddie asked for a dark
theme. The designs are our own; nothing was made from a picture or the name of a known game. The hazards, gates, light,
dust and the signs on the screen are still drawn by code. `/art.html` shows the whole cast on the ground of each area,
with the plain shapes below it.

`src/show/sprites.ts` lists every sprite with its size, its anchor, its words and its animations. `src/art/plan.ts` says
which clips are asked for and which of their frames are used. A name without a picture is drawn as its plain shape.

```sh
npm run art -w @cutaway/spike-twicelit                    # what there is and what is missing. Spends nothing
npm run art -w @cutaway/spike-twicelit -- again cobble    # another try. `-- use cobble 1` goes back to the first
npm run art -w @cutaway/spike-twicelit -- cut             # cut and reduce again what is there. Spends nothing
```

The key: a token from <https://www.pixellab.ai/account>, as a network secret of the environment `cutaway` (host
`api.pixellab.ai`, header `Authorization`, prefix `Bearer`), or in `PIXELLAB_KEY` on your own machine.

**What it cost, measured:** a picture of 32 to 48 pixels $0.0056, a clip of 8 frames $0.014 to $0.017 by its size, a set
of tiles $0.0057, a backdrop $0.007. In a trial, a picture is 1 generation and a clip 3. The set is 11 things, 3 sets of
tiles, 3 backdrops and 23 clips, about $0.45. With every try that was thrown away it came to $1.06 and 19 generations of
the trial. The ledger in `art-raw/` says 0 for this first set, as it was chosen by hand from tries outside the script.

What was learned:

- **The one picture decides everything.** All clips of a being start from it, and it stays itself in all of them: no
  frame had to be mended. So the tries go into that picture. The hero took four rounds.
- **Small figures come from larger ones.** Asked for at 30 pixels, the hero was somebody else each time. Made at 46,
  then shrunk and given as the picture to start from (`art-raw/hero-init.png`), he kept his face, coat and sword.
- **Side views only.** A being that faces us does not walk: the boss had to be told to lift one knee, then the other.
- **Say what the body does.** "Heavy slow steps" hardly moved. "Each leg steps high and far" did.
- **`pixflux` without a picture of the style** was better here than `bitforge` with one, which scattered pixels.
- **One palette holds for beings and ground, not for backdrops.** Soft light turned to stripes in 47 colors, so
  backdrops keep their own and lose half of their light.
- **The flame is drawn by the game,** as its size says whether there is a dash. The script takes it off the pictures and
  keeps where it stood in every frame.
- **Look at it in gray.** In a lit room the first set lost the hero's coat and every ledge in the dark. Now a floor's
  edge is the lightest line of its stone, his flame warms the wall behind him, and he and the boss have a thin pale rim.
  The test: take a phone's screenshot, make it gray, add 3% of white as the light that lies on the glass.

What came back is kept as it came in `art-raw/`, so nothing is paid for twice. By PixelLab's terms the pictures are
yours, but they are not CC0: this repository's rule 7 has to be settled before any of them go to `main`.

## To a repository of its own

Copy the folder. It imports nothing from the rest of Cutaway and has no dependencies but `vite` (build) and `typescript`
(types). Take `tsconfig.json` from the root. In Cutaway it is hooked up in one place: the `build` script of
`apps/lab/package.json`, which builds it into `/twicelit/`.

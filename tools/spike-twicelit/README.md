# Twicelit (prototype, not to merge)

A small Metroidvania in plain shapes, for a phone, a keyboard or a controller. You are a candle in a tower whose lights
have been put out. Three areas, 17 rooms, three powers, three kinds of foes, one boss, and an end.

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
room, and keeps nothing. `?plain=1` leaves out every picture.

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

## To a repository of its own

Copy the folder. It imports nothing from the rest of Cutaway and has no dependencies but `vite` (build) and `typescript`
(types). Take `tsconfig.json` from the root. In Cutaway it is hooked up in one place: the `build` script of
`apps/lab/package.json`, which builds it into `/twicelit/`.

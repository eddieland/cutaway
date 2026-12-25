# What PixelLab can draw for Twicelit

A prototype: a page that walks through what the service PixelLab can and cannot do, with possible assets for the game
Twicelit as its subjects. It is not meant to be merged: the pictures belong to whoever paid for them and are not CC0
(`AGENTS.md`, rule 7).

```sh
npm run dev --prefix tools/spike-pixellab
```

`src/data/ledger.json` lists every try with its tool, words, seconds and cost. `src/data/art.json` lists every picture
on the page with its frame size, frames, speed and pivot.

## Which tool for which job

| Job                               | Tool                       | Cost | Why                                                   |
| --------------------------------- | -------------------------- | ---- | ----------------------------------------------------- |
| A new being or thing, 16 to 400px | `/create-image-pixen`      | 1    | Best of five models on the same words, side view kept |
| A move from one picture           | `/animate-pixminimax`      | 1    | Really runs; eight frames for one generation at 64px  |
| A run that needs 16 frames        | `/animate-with-text-v2`    | 10   | Clean run on the first take, but ten times the price  |
| Take something out of his hands   | `/edit-images-v2`          | 10   | Kept the coat; `/edit-image` came close for 1         |
| All eight directions from one     | `/generate-8-rotations-v3` | 1    | Turned an east view into the seven others, on model   |

## Traps

- "Swing" and "slash" draw a blade into empty hands. Name the arm, and end with "empty hands, no weapon, no effects".
- `/animate-with-text-v3` walks when it is told to run.
- `/animate-with-text`, the old one, does not know who it was given: it drew somebody else.
- `/estimate-skeleton` answers with half numbers for `z_index`, and `/animate-with-skeleton-v3` refuses them. Round
  them.

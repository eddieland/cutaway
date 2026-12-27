# The ranch: a proposal for the look

Status: proposal, 2026-12-23. It is one option beside `web-client.md`, which the owner accepted. It replaces nothing.
`pnpm dev` shows all of it.

## The idea

**The page wears the creature.** Each creature has a palette. The panel, the buttons, and the marks take their colors
from it. A new word therefore changes the room. Behind the panel is a small ranch in 3D, and the creature lives there
while you think.

The four things that the feel section asks for:

| Item | This proposal |
| --- | --- |
| Palette | Chalk `#FFF4DF` for text and burn `#FF6A4D` for loss are fixed. Deep, coat, and glow come from the creature. |
| Typefaces | Caprasimo for names, titles, and the four choices of a month. Atkinson Hyperlegible Next for all other text. |
| Layout | The picture fills the screen. One question at a time stands at the bottom, where a thumb is. |
| Memorable element | The creature, and what it does when you did not ask. |

## Where it departs from Waterline

- Waterline has no creature art, no sound, and no motion outside the ring. Here they are the main part.
- Waterline shows every figure. Here the month shows five bars, and the About page has the numbers.
- Waterline shows the row of past lives at all times. Here it is a list on the About page.
- It keeps the row of months, one tick for each, with lost months in red at the end.

## Where it departs from issue #24

- Issue #24 proposes parchment, five earth colors, Bitter, and IBM Plex Sans. This uses none of them.
- Issue #24 has one column of text with no creature art. This has a picture with a panel over it.
- Both use a ruler of months, and both keep every number from the portal.

## What it adds to the game

The vision section of `docs/design.md` is empty. If the owner chooses this direction, a first text for it can be:

> You say a word, and something answers to it. It has a temper that you did not choose, and habits that you did. You
> have about six years together. Then it teaches the next one, or it is the next one's parent, or it is gone.

The rules that this needs are in two OpenSpec changes, `creature-has-a-say` and `calls-from-the-corner`. ADR 0017 and
ADR 0018 record the choices.

- **Temper** is what the word gives: bold, warm, lively, stubborn, a food it loves, and a food it hates.
- **Moments** are what it does by itself. You answer once, or not at all.
- **Habits** are what it becomes. Each one helps one plan and harms another.
- **Pastimes** are months without work. A new one opens with each of the first generations.
- **Calls** are what you shout from the corner, twice in each bout. The way the rival stands tells you what to shout.
  The creature hears you, or it has its own plan. Bond and temper decide how often.

## What it does not decide

- The harness has no policy that calls from the corner, so no assertion guards the worth of a call.
- The ranch grows with the line, but the player does not choose how.
- The voices have never been heard by a person. Numbers and spectrograms are the only check so far.

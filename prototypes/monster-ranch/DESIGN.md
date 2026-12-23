# Saylings: design

A monster-raising game about words. Say a word into a clay jar and whatever that word sounds like climbs out. You raise
it, it lives its life, it grows old, and the ranch remembers it. Then you say another word, knowing more.

Everything here is original. Do not use names, designs, moves or text from any existing game.

## The feeling

A storybook ranch the size of a village green, seen like a model on a table. Warm, handmade, a little wry. The monsters
are the stars: they have weight, opinions and bad habits. Nothing is a plain primitive: wood is bent, roofs sag, stones
lean on each other. Colors are saturated and warm in the light, plum and teal in the shade. No grey, no plastic.

Written voice: short, dry, fond. "Marmalade has eaten the fence. Not all of it." Never cute for its own sake, never
exclamation marks in a row, no emoji. American spelling.

## Words

- **Sayling**: any of the monsters. A sayling has a word, a name, and a plan (Trundle, Stilt, Dawdle, Gawp, Skulk,
  Drift, Lump).
- **Handler**: the player. **Pips**: money. **The Hollow**: the ranch. **Fair**: a tournament. **Bout**: a battle.
- **Elder**: a retired sayling who stays at the Hollow. **Braid**: two elders' words joined into a new one.
- **The Book**: what you have learned. It lasts for ever, and its pages are the permanent progress.
- Stats: **Brawn** (heavy blows), **Spark** (tricks), **Nimble** (dodging, going first), **Nerve** (reading the rival,
  holding still), **Hide** (staying up).

## The loop

Time passes in weeks. Four weeks a season, sixteen a year; a life is about 48 weeks, 20 to 30 minutes of play. A week:

1. Pick what it eats this week (it keeps the last choice) and one thing to do: train a stat, a hard drill for two stats,
   play, rest, an outing, or a fair when there is one.
2. Watch it do it, in its own way, for a few seconds. Skippable.
3. Most weeks something happens: a **moment**. It slacks off, digs up the turnips, brings you a dead leaf, stares down a
   goose. You **praise**, **scold**, or **let it be**.

**What you praise, it becomes.** A moment is always an instance of a habit. Praise strengthens the habit, a scolding
weakens it and letting it be lets it fade a little. Habits have a good and a bad side, on the ranch and in the ring, so
there is no right answer, only the animal you are making. Praise and scolding also move **trust** (it does what you call
in a bout) and **spirit** (it does it with a will); a timid one takes a scolding hard, a stubborn one hardly at all.

Condition: energy, fullness, mood, girth (thin to round, visible) and strain (hidden wear that shortens life; it shows
as limping, dullness, grey hairs). Overwork wins early fairs and costs weeks of life.

## Fairs and bouts

A bout is a ring on the grass, two saylings and two handlers. It runs in **beats** of about three seconds. Each beat
both sides commit at once, then the two bodies act it out. There are three ways to win: knock the rival out, shove it
out of the ring, or have the crowd when the bell goes. See `docs/BOUTS.md`.

## Generations

A sayling retires when you say so or when it is old, and stays as an elder you can see. Its life is written in the Book
as **lore**, for what it did and above all for firsts, so that a new kind of life pays more than the last one repeated.
Every generation opens something. See `docs/GENERATIONS.md`.

## Architecture

```text
src/core/      seeded random numbers and small math. Headless.
src/sim/       every rule: genome, career, bouts, the Book. Headless, deterministic, no three, no DOM, no clock.
src/look/      the shared material look and the stage (renderer, loop, capture hook)
src/creature/  genome -> body, face, movement, behavior (three)
src/world/     the Hollow and the ring: ground, plants, buildings, sky, weather, seasons (three)
src/audio/     voices, sound effects, ambience, music: all synthesized with Web Audio
src/ui/        DOM only
src/game/      ties them together
src/lab/       development pages, never in the build: lab.html?view=<file>
tools/         shot.ts (screenshots), bots.ts (balance)
```

## Rules for anyone working here

- Touch only `prototypes/monster-ranch/`. Never the rest of the repository.
- No new dependencies. three 0.187 with `WebGLRenderer`; check its API in `node_modules/three` before you use it.
- No downloaded or generated assets: geometry, textures and sound are all made in code, at start-up, in about a second.
- `src/sim` never uses `Math.random`, `Date`, three or the DOM. The renderer may read the rules, never decide them.
- A phone is the first target: 390 x 844, touch, 60 frames a second. Budget for the ranch with one sayling and four
  elders: 120 draw calls, 350k triangles, no allocation in a per-frame loop. Text at least 14 px, targets 44 px.
- `npm run check` passes and `npx oxfmt .` has been run before you say you are done. 120 columns. TypeScript that Node
  can run by deleting the types: no enums, no namespaces, no constructor parameter properties; imports end in `.ts`.
- You cannot see the canvas. `node tools/shot.ts` is your eyes: take pictures, open them, and look hard at them.
  `.shots/` is not committed.
- Do not commit; whoever gave you the work commits.

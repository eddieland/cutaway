# Roadmap

## v0: the launcher and the shell

- The launcher: one card per game, styled like the ad it answers, two columns on a phone.
- A page per game at `/<slug>` under the common header: back, title, level and score, restart,
  sound, how to play. Pauses when the tab hides or the help sheet opens.
- Games load on demand, each its own chunk. A game not built yet shows its card, its pitch and
  its steps.
- CI: typecheck, tests, build, screenshots.

## The games

A first list, in launcher order. Each is a mechanic the ads share, made into its own game.

| Slug | Title | The mechanic | Status |
| --- | --- | --- | --- |
| `loadout` | Loadout Lane | Broke: a runner that shoots bills to nothing, picks up guns that upgrade as you shoot them, and gets the dog back. | Playable, tells the premise |
| `gates` | Gate Rush | Evicted in the snow: steer a crowd through add, multiply and subtract gates; crowd against crowd at the end; get the house back. | Playable, tells the premise |
| `pins` | Pin Panic | Hungry: pull pins in order so dinner reaches Milo and lava does not. The Duke cooks, a Napper steals, water makes stone. | Playable, tells the premise |
| `tower` | Power Climb | Dumped: Milo has a number, takes on rooms with smaller numbers, and grows. | Soon |
| `pick` | Pick One | Locked out: two choices, one saves the day. A scene a level. | Soon |
| `merge` | Merge Army | Fired: merge equal temps into better ones, then send them out. | Soon |
| `shield` | Line Guard | Freezing: draw one line to shelter the fire from the rain, then survive the timer. | Soon |
| `pipes` | Flow Fix | Soapy: turn pipe pieces until water runs from the tap to the tub. | Soon |
| `fish` | Bigger Fish | The new kid: eat smaller numbers, avoid bigger ones. | Soon |

## v1: Loadout Lane

- The runner with the guns: canvas 2D in pseudo-3D, rules in `loadout/sim.ts` with tests (a bot
  must clear the early levels, standing still must lose the later ones), a ladder of walls at the
  end that multiplies the score, the level and best saved.
- `src/games/rng.ts` (seeded levels) and `src/games/sfx.ts` (a small synth that follows the
  site's mute), for every game.

## v2: what every game shares

- The end card, as a shell call (`ctx.end`): the title, the score counting up, stars, a line of
  the game's own and the big green button. Loadout Lane ends on it.
- The best score and the level reached on each card (`level` and `best`, the two saves every
  game shares: `src/games/progress.ts`).
- `src/games/flow.ts`, the level flow (ready, running, won or lost, next or again), and
  `src/games/juice.ts`, the feel (easing, a spring, shake, particles, floating numbers, outlined
  text, the canvas fit and the frame loop). More sounds in `sfx.ts`.
- A game's screenshots live in its folder (`shots.ts`), and `pnpm frames <slug>` films a game
  frame by frame with its own bot playing.

## The art kit

- The games should look like the ads they answer: glossy toy 3D with characters who act. `src/kit/` is
  the shared layer ([art-kit.md](art-kit.md)): Milo, Dumpling, Duke Grumbo and the Nappers, guns, blocks,
  numbers, effects, a camera and dressed sets, sculpted in code at build time.
- Loadout Lane is the first game remade on it: the Duke runs ahead with Dumpling and drops the blocks,
  Milo's face has a picture of its own (`loadout/reaction.ts`), and a win and a loss are scenes. The
  `film` event on its stage steps the clock by hand, so its screenshots are of exact moments.
  Later levels run faster, slide blocks between lanes and close whole rows, and no lane is safe from end to end.
- Still to add as the games need it: more sets, more props.

## Pin Panic

- Fifteen levels by hand (`pins/levels.ts`), each new idea alone before it is mixed; from level 16 the same
  ones in a mirror. More levels are the first thing to add if people get that far.
- What holds a level honest, in tests: every listed order wins, and every order that wins is listed; pulling
  at random loses at least half the time (level 1 cannot be lost); the solution wins with 1.6 to 6 seconds
  between pulls (faster than that can lose, and should where a pin must wait); a hash of the last state of
  each level, so that a change to the rules cannot slip through. **After a change to the rules or a level**, read
  the new hash from the failing test, and play the level before you believe it.
- The rules use only `+ - * /` and square roots. `Math.sin`, `pow` and `hypot` differ between browsers, and a
  pile of eighty bodies turns the last bit into another ending.
- One grid of distances (`pins/field.ts`) is both what things bump into and what the picture is built from.
- Liquid is a trick worth keeping: at most about 130 bodies dabbed on a small picture, and one pane of glass that
  reads it (`pins/liquid.ts`). It costs two small draws and one pane, however much of it there is.
- Frame time, main thread only, at 390 by 844 with the drawing itself left out (this was measured in a cloud
  container, which has no graphics card): level 15, the busiest, 3.3 ms, and 16 ms with the processor slowed
  four times; Gate Rush level 6 and Loadout Lane level 6 are 16 and 15 the same way. The rules are 0.1 ms of it. Faces and limbs
  are most of the rest, which `kit/smooth.ts` cut by a third. **Not measured: a real phone**, above all what
  the liquid's pane costs to fill.

## The premise

- One story over all of it ([premise.md](premise.md)): the ads are the world, Milo is stuck in them, and the
  Hand plays him. Loadout Lane, Gate Rush, Pin Panic and the launcher tell it; the table above says so per game. The
  other six have their cards and pitches in it already, and wait for their game.
- **For the next session.** Start at premise.md, then "How it tells the premise" in
  [adding-a-game.md](adding-a-game.md). The kit has a set for each of the three games
  (`bills`, `snow`, the `kitchen`); every next game needs its own (`src/kit/bake/`), and the Duke's part in it.
- How the opening pictures were tested: two readers who knew nothing were each shown one phone picture and
  asked for one sentence on what is going on. It must name his problem, who is behind it, and the hand that
  plays badly. Give each reader a fresh context and one picture; a reader who has seen the docs, or the next
  picture, tells you nothing.
- Worth watching: whether people see that the first touch throws the Hand out (it is quick), and whether
  the Hand reminds anybody of a particular game's.

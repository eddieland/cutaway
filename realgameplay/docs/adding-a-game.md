# Adding a game

First its story: its row in [the premise](premise.md) says Milo's problem, what the ad is about and what
the Hand does wrong. The card, the opening, the win and the loss all come from that row.

A game is a folder in `src/games/`, named by its slug. The slug is its URL: `/gates`.

## 1. The card: `info.ts`

Every game starts as a card. `info.ts` exports `info`, a `GameInfo` (`src/shell/types.ts`):

| Field | What it is |
| --- | --- |
| `slug` | The folder and the path. Lowercase, digits, dashes. Not one in `RESERVED` (`router.ts`). |
| `title` | 18 characters at most: it sits in the header. |
| `pitch` | One or two sentences: his problem, then what you do. |
| `caption` | The ad's shout over the footage, in capitals, 28 characters at most. Our own line: his problem, then the bait. |
| `howTo` | Two to four short lines for the "How to play" sheet. |
| `colors` | `sky`, `ground`, `accent` as `#rrggbb`. They paint the card and the page behind the game. |
| `art` | The card picture: `svg(background, body)` from `art.ts`, viewBox 160 by 200. Milo and the Hand are in it: `milo`, `hand`. The caption covers the top 44 units. |
| `load` | Leave it out until the game exists. Then `() => import('./game.ts')`. |

Add it to `ALL` in `registry.ts`. Without `load` the card says Soon and its page shows the
picture, the pitch and the steps under the common header. `pnpm test` checks every field.

## 2. The game: `game.ts`

```ts
import type { MountGame } from '../../shell/types.ts'

const mount: MountGame = (ctx) => {
  const canvas = document.createElement('canvas')
  ctx.stage.append(canvas)
  new ResizeObserver(() => fit(canvas, ctx.stage)).observe(ctx.stage) // also disconnect it in destroy
  ctx.stage.addEventListener('pointerdown', onDown, { signal: ctx.signal })

  let level = ctx.store.get('level', 1)
  ctx.header.level(level)
  ctx.header.score(0)

  let frame = requestAnimationFrame(tick)
  return {
    pause: () => cancelAnimationFrame(frame),
    resume: () => (frame = requestAnimationFrame(tick)),
    destroy: () => cancelAnimationFrame(frame),
  }
}

export default mount
```

A game that must fetch something first also exports `ready`, a function that fetches it. The shell
shows Loading until it is done, and calls it again when the player presses "Try again"; a top-level
`await` in `game.ts` could never be tried again. A game that cannot run in this browser throws a
`CannotPlay` (`src/shell/cannot.ts`) with a line for the player; the kit does so without WebGL.

What the shell gives a game (`GameContext`):

- `stage`: the element to draw in. Portrait: 9:16 on a wide screen, the whole screen under the
  header on a phone (as tall as about 1:2.2). Its size changes; watch it.
- `header.level(n)`, `header.score(v)`: the readouts in the header; `null` hides one.
- `sound.muted` and `sound.onChange(fn)`: one switch for the whole site (the header, or `M`).
- `store.get(key, fallback)` and `store.set(key, value)`: saved in the browser, per game.
- `signal`: aborted when this run ends. Pass it to every `addEventListener`.
- `exit()`: back to the launcher.
- `end.show(result)` and `end.hide()`: the end card every ad ends on, over the stage: a title,
  the score counting up, stars, a line of your own and the button. Most games reach it through
  `flow.ts` instead.

What a game gives back (`RunningGame`, all optional): `pause` and `resume` (the tab hid, or the
help sheet opened), `restart` (otherwise the shell destroys the game and mounts it again), and
`destroy`.

The art kit (`src/kit/`, [art-kit.md](art-kit.md)) is where a game's look comes from: the cast, the
stage, the effects. Start there; draw by hand only what truly looks better flat.

Shared helpers in `src/games/`, for games that want them:

- `rng.ts`: `rng(seed)`, a seeded random number generator, and `shuffle`. Build a level from its
  number, so the same level is the same every time and a test can play it.
- `sfx.ts`: `synth(ctx.sound, ctx.signal)`, a few made-up sounds (shot, hit, pop, up, equip, fail,
  win, tap, tick, coin, whoosh, boom, splash, wrong, star, slide, clink, nom, hiss, sizzle) and `note(step)`, a scale that climbs
  with a combo. It follows the mute and closes with the run. Call `unlock()` on the first touch.
- `flow.ts`: `levelFlow(ctx, { load, autoplay })`, the level flow: it calls `load(level, seed)`
  for the saved level and waits; the game says `flow.begin()` on the first touch, then
  `flow.win({ score, stars, note })` or `flow.lose({ note })`. The flow shows the end card, saves,
  keeps the header's readouts and `data-phase` / `data-level` on the stage, and loads the next
  level (or the same one) from the card's button. `restart: () => flow.restart()`. The first `load`
  runs before `levelFlow` returns: its third argument is the flow.
- `progress.ts`: the two saves every game shares, `level` and `best`. The launcher shows them
  on the card. The flow uses it; a game with its own flow can too.
- `juice.ts`: the feel. `ease`, `lerp`, `damp`, `spring`; `shake()`; `particles()` with `burst`
  and `confetti`; `floaters()` for "+12"; `label()` for outlined text on a canvas; `fitCanvas()`
  (the stage's size, at most 2 device pixels a pixel); `loop()` (a fixed step for the rules, one
  draw a frame); `buzz()`. Reduced motion calms all of it.

Keep the rules apart from the drawing (`loadout/sim.ts` and `loadout/view.ts`): the rules then
run in `node:test` without a browser.

The shell owns the header, the help sheet, the sound switch and leaving. A game does not draw its
own back button or settings.

### How it tells the premise

The playable games all do it the same way (`view.ts` in each); copy the beats:

1. The beat `hook`: the problem in one shot. The Duke has the thing, `kit.hand` pokes Milo's cheek, the badge
   counts, the ad shouts, Milo mutters. A touch here only begins: nobody can aim at what is not on screen yet.
2. The beat `demo`: the Hand plays, wrong, over and over, with `st.hint('Drag to take over')`.
3. `view.begin()`: the first touch. `hand.knock()`, badge and hint gone, and Milo notices you.
4. The win: the thing is back, the Duke cries, `hand.lie()`. The card says `You beat the ad!`
5. The loss: the Duke enjoys it, then the Hand comes back. The card says `Just like the ad!`, with one
   useful tip.

## 3. Checklist

- [ ] The premise's test: show the opening shot to somebody who knows nothing of it. They can say what
      went wrong for Milo, and that the Hand is making it worse.
- [ ] It plays with touch and with a mouse; nothing needs hover or a keyboard.
- [ ] It fits every stage from 9:16 to a tall phone, and survives a resize mid-game.
- [ ] It stops on `pause` (no timers, no sound) and picks up on `resume`.
- [ ] Restart starts it over; leaving and coming back leaks nothing (listeners, frames, contexts).
- [ ] No real game's name, characters or art; no real brands (AGENTS.md).
- [ ] Its shots in `src/games/<slug>/shots.ts` (`export const shots: Shot[]`, each named
      `<slug>-...`; helpers in `scripts/shots.ts`): they play a few seconds and check something
      happened. `pnpm capture <slug>` runs only those.
- [ ] `autoplay` given to the flow, so `pnpm frames <slug> level=3` can film the game's own bot
      playing in the real view.
- [ ] A hint for who is stuck shows **before** the first touch of a try, too: that is when they sit and look.
- [ ] Nothing hides a face at the payoff: look at the win and the loss of a level with Milo on the left, and on
      the right.
- [ ] `docs/roadmap.md` says it is playable.

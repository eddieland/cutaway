# The art kit

`src/kit/` is the toy box every game draws from: characters who act, a mob, guns, number blocks,
fat numbers, effects, light, a camera and dressed sets, all original and all modelled in code. A game
brings the rules, and [the premise](premise.md) says who these people are. See it with `pnpm dev` at `/kit.html`; copy from `src/kit/gallery/scenes.ts`.

## Start

```ts
import type { MountGame } from '../../shell/types.ts'
import { loadKit, SHOTS, type Kit } from '../../kit/index.ts'

// The shell shows Loading meanwhile. If a download fails, its "Try again" calls `ready` again.
let kit: Kit
export const ready = async () => {
  kit = await loadKit({ cast: ['milo', 'grumbo', 'dumpling'], crowd: true, worlds: ['bills'] })
}

const mount: MountGame = (ctx) => {
  const stage = kit.stage(ctx) // fills ctx.stage, resizes with it, gone with ctx.signal
  const milo = kit.actor(stage, 'milo').arm(kit.gun('popgun')).play('run')
  milo.object.rotation.y = Math.PI // actors face the viewer; turn him down the lane
  stage.rig.cut(SHOTS.run)
  stage.caption('HE STOLE <b>DUMPLING!</b>')
  stage.say('why is it always my dog', milo)
  return stage.play((dt) => {
    milo.object.position.z -= 7 * dt // the lane runs to -z, without end
    stage.rig.anchor.copy(milo.object.position)
  }) // pause, resume and destroy, for the shell
}
export default mount
```

Not `const kit = await loadKit(…)` at the top of the module: a browser never runs a module again once
it has failed, so one dropped download would break the game until the page is reloaded. The example
runs at `/kit.html?game`, in the site's shell.

A unit is about a metre: Milo is a unit and a half tall, the lane is seven wide, its top is y = 0.

## The cast

| Name | Who |
| --- | --- |
| `milo` | Milo, the poor guy stuck in the ads: a satchel, a wave of blue hair, a face that gives everything away. |
| `dumpling` | Dumpling, his dog, a steamed bun with ears. The one who isn’t acting. |
| `grumbo` | Duke Grumbo, the ads' paid villain, who takes things: dressing gown and sleep mask (he naps between takes), tusks. Twice Milo's size. |
| the crowd | The Nappers, the ads' extras, jam-filled, in nightcaps. |
| `kit.hand(stage)` | The Hand, the giant cursor glove that plays Milo, and loses. |

- `play(act, { fade, speed, from })`: idle, walk, run, flee, jump, cheer, laugh, loom, hit, fall,
  crawl, cry, point, thumbs, shoot. Acts blend. One-shots return to the last act that loops; `fall`
  stays down.
- `feel(name, changes?)`: calm, joy, want, panic, scream, smug, heartbreak, rage, grit, evil, dizzy.
  Worn over the act's own face until the next `play`.
- `look(object | point | null)`, `bump(k)` (squash), `headAt()`.
- People: `arm(gun)`, `shoot()` (recoil; returns the muzzle), `hold(what)` (carried on a raised hand:
  `duke.hold(pup.object)`), `show(on)` (the gun up beside the head, clear of the face), `wear(what)` (on the
  head: the Duke's `toque`), `singe(true)` (hair and clothes to a
  crisp; never the skin: a brown face painted black is not a joke we make). `leap` caps how high it jumps, under a low ceiling.
- `actor.object` is a plain three.js object: move, turn and scale it.

## The mob

`const mob = kit.crowd(stage, 200)`, then `mob.mob(40, z, 6)` or `mob.add(x, z)`. Each is a `Body` with
`x, z, yaw, mood` that the game moves. `mob.launch(body)` sends it flying to land as jam,
`mob.splat(body, stage.fx)` does it now, `mob.hit(body)` flattens it for a moment. The nearest have
faces; the rest are cheap. A camera that stands further off than 11 m raises `mob.sharp`, or nobody has one.
`mood: 'rest'` sleeps, eyes shut, and only breathes.

## Things

- `kit.gun('popgun' | 'fizzer' | 'gobstopper')`, from sad to glorious; `kit.pedestal(stage, gun, x, z)`
  is one to want.
- `kit.block(stage, 50, x, z, 'blue')`: `set(n)`, `paint('red')`, `hit()`, `smash(stage.fx)` and then `stage.remove(block)`.
- `kit.word(stage, '+60', { size, color })`: `set(text)` bounces; `face(camera)`. Digits and `+-×÷=%!?.,$KMBXHP`.
- `kit.hand(stage)`: the Hand, in the world, a cursor as big as a car. `object` is the tip of its finger:
  place, turn and scale it, or `poke(milo)` each frame. `press(on)`, `knock(x, y, z)` (it goes spinning off), `lie(x, z)` (flat on its
  back, beaten), `stand()` (upright again: then place it), `hide()`.
- `kit.cursor(stage)`: the same glove small, on the glass: `to(x, y)` in -1..1 of the stage, `press(on)`, `hide()`.
- `kit.house(bitten?)`: Milo's house, to carry off (`duke.hold(house)`), with a bite out of it if you like.

## The sets

`worlds` names the ones a game loads; `kit.stage(ctx)` dresses the lane with the first.

| World | Where |
| --- | --- |
| `bills` | The street where everything costs money: pawn shops, piggy banks, bills on a line, a bank at the end. |
| `snow` | A cold evening: snowy roofs, firs, Milo's furniture on the kerb, falling snow. |

A new one is a `Theme` in `bake/world.ts` (what stands along the kerb) and a `Look` in `world.ts` (its sky
and haze). Pick it by the human problem of the ad, not for the scenery.

## The kitchen

`loadKit({ kitchen: true })` brings the Duke's: not a street but a stone oven cut open, seen from the
front, for a game that stands up (`kit.stage(ctx, { world: null })`). `kit.piece(name)` is one mesh of it:

- Six dishes (`DISHES`: burger, donut, drumstick, pizza, cheese, cupcake), each about a ball of radius 1 with
  its good side to +z; 400 to 850 triangles, to be drawn by the dozen (`new Pool(piece.geometry, …)`, `fx.ts`).
- A pin in three pieces, so one can be any length: `pinTip`, `pinRod` (a metre, to be stretched), `pinRing`.
- `frame` (cobbles left and right, a floor, a copper hearth at y = 10.3) goes around a front 7.44 wide and
  10.2 high; `wall` is the kitchen behind it. `fork` and `toque` are for Milo's hand and the Duke's head.

The scene `kitchen` in the gallery has all of it in its place.

## Drama

- Two voices: `stage.caption(html)` is the ad, shouting. `stage.say(text, milo)` is Milo muttering in a
  bubble over his head; `say('')` ends it. Never the other way round.
- `stage.badge(4)`: the ad's badge, `Ad · 0:04`, and a cross that does nothing; `badge(null)` when the
  player takes over. `stage.hint('…')` asks for a touch.
- `stage.slow(pace, seconds)`, `flash()`, `lines(k, seconds)`, `vignette(k)`, and
  `script([[0, …], [0.8, …]])` for beats in story time.
- `stage.rig`: `cut(shot)`, `move(shot, seconds)` for a push-in, `orbit(rate)`, `shake(k)`, `punch()`.
  A shot is measured from `rig.anchor`; `SHOTS` has run, face, hero, floor and boss.
- `stage.fx`: `burst`, `chunks`, `wreck` (planks and panels), `coins(at, n, to?)`, `rain`, `tears`, `splat`, `ring`, `muzzle`,
  `impact`; and, called each frame, `ball`, `star`, `glow`, `shade`.
- `dt` is story time, already slowed. The camera runs in real time.

## What it costs

Shapes are baked in Node the first time a build or `pnpm dev` needs them (about 6 s on four cores),
into `node_modules/.cache/kit`, by a hash of their sources; the same code always gives the same bytes.
Nothing baked is committed. The three characters, mob, guns, props, letters and one set are about
750 KB to download, and three.js with the kit about 160 KB gzipped, only with a game that asks.

A busy scene must stay under 300k triangles and 100 draws, shadows included: `stage.cost` says, and
`pnpm capture kit` checks. Milo costs about 40k with his shadow, the Duke 45k, a set up to 75k, a
Napper 2.5k near and 0.3k far. When frames run slow the stage lowers its resolution and shadows by
itself, and the next run starts from there. It raises them again only where lowering them made nothing
quicker, as when a phone saving power draws 30 frames a second. `?quality=0` in the address holds it at
its best.

## Adding to it

Sculpt in `bake/` (`sdf.ts` for soft shapes, `geo.ts` for lathes and boxes), `thin` it to what it
needs, name it in `bake/recipes.ts` and `bake/bake.ts`. Files in `bake/` run under plain `node`: types
that erase, imports with `.ts`. Give it a scene in the gallery and look at the capture.

Traps: a lathe's profile runs from the bottom up, or the shape is inside out and nearly invisible. Smoke in
front of a face must be a solid cartoon puff, not a see-through one, and better behind it. A shape that
moves every frame takes its normals from `smooth.ts`, not from `computeVertexNormals`.

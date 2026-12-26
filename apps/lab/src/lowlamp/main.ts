/** Lowlamp, a prototype: dig down, fill the bag, be home before the lamp is out. This file only ties the parts. */
import { loadArt } from './art.ts'
import { Finale } from './finale.ts'
import { HandsOnPage } from './hands.ts'
import { startLower } from './head-start.ts'
import { Mark } from './mark.ts'
import { LAYERS, Panel } from './panel.ts'
import type { Line } from './shop.ts'
import { STEP_S, buy, createGame, isHome, step } from './sim.ts'
import type { Game, Hands } from './sim.ts'
import { Sound } from './sound.ts'
import { StickSetting } from './stick-setting.ts'
import { DEAD_STEPS } from './stick.ts'
import { forget, isQuiet, load, save, setQuiet, setStickStep, stickStep } from './store.ts'
import { View } from './view.ts'

import './style.css'

/** The first ground is the same for everyone, and it is the one the bots know best. */
const FIRST_SEED = 1

function begin(root: HTMLElement, view: View, panel: (calls: Calls) => Panel, sound: Sound): void {
    const query = new URLSearchParams(location.search)
    const from = Number(query.get('from') ?? 0)
    const seed = Number(query.get('seed') ?? 0)
    // A look at a later layer must not write over someone's own shaft.
    const keeps = from === 0 && seed === 0
    let game: Game = keeps ? (load() ?? createGame(FIRST_SEED)) : createGame(seed || FIRST_SEED)
    if (from > 0) {
        startLower(game, from)
    }
    const hands: Hands = { dx: 0, dy: 0, bomb: false, home: false, shed: false, balloon: false }
    const mark = new Mark()
    let finale: Finale | null = null
    let labelled = false
    let restS = 1
    let saveS = 0
    let nudged = 0
    let downS = 0

    const keep = (): void => {
        if (keeps) {
            save(game)
        }
    }
    const toggleMap = (): void => {
        if (finale === null) {
            if (game.mode === 'free') {
                finale = new Finale(view, game, 'map')
                labelled = false
                ui.clear()
            }
            return
        }
        if (finale.why === 'end') {
            game.mode = 'free'
            keep()
        }
        finale = null
        ui.hideWhole()
        view.resize()
    }
    const ui = panel({
        buy: (line: Line) => {
            if (buy(game, line)) {
                keep()
                if (line === 'way') {
                    view.paintAll(game)
                }
            }
        },
        down: () => {
            // The button does what a held thumb does, as far as the first tile.
            downS = 0.6
        },
        home: () => {
            hands.home = true
        },
        bomb: () => {
            hands.bomb = true
        },
        shed: () => {
            hands.shed = true
        },
        balloon: () => {
            hands.balloon = true
        },
        map: toggleMap,
        stick: () => {
            tuner.show(stickStep())
        },
        quiet: () => {
            sound.quiet = !sound.quiet
            setQuiet(sound.quiet)
            return sound.quiet
        },
        over: () => {
            forget()
            game = createGame(1 + (Math.floor(crypto.getRandomValues(new Uint32Array(1))[0] ?? 1) % 100000))
            finale = null
            ui.hideWhole()
            view.resize()
            view.paintAll(game)
            keep()
        },
    })
    ui.quietButton.classList.toggle('off', sound.quiet)
    const page = new HandsOnPage(view.canvas, root, DEAD_STEPS[stickStep()] ?? DEAD_STEPS[0], {
        first: () => {
            sound.wake()
        },
        bomb: () => {
            hands.bomb = true
        },
        home: () => {
            hands.home = true
        },
        shed: () => {
            hands.shed = true
        },
        balloon: () => {
            hands.balloon = true
        },
        map: toggleMap,
        buy: (line) => {
            if (buy(game, line)) {
                keep()
                if (line === 'way') {
                    view.paintAll(game)
                }
            }
        },
    })
    const tuner = new StickSetting(root, (size) => {
        setStickStep(size)
        page.setDead(DEAD_STEPS[size] ?? DEAD_STEPS[0])
    })
    document.addEventListener('pointerdown', () => {
        sound.wake()
    })
    view.canvas.addEventListener('click', () => {
        // The words may be tapped away, to see the picture alone.
        if (labelled && finale?.why === 'end') {
            ui.toggleWhole()
        }
    })

    const speak = (): void => {
        for (const { type, n } of game.happenings) {
            if (type === 'layer') {
                const layer = LAYERS[n]
                if (layer !== undefined) {
                    ui.say(layer.name, layer.rule, 6)
                }
            } else if (type === 'full' && game.trip <= 3) {
                ui.say('The bag is full', 'Go back up and sell.', 4)
            } else if (type === 'out') {
                ui.say(
                    'The lamp is out',
                    game.lost === null ? 'You feel your way home.' : 'Half the bag stayed below.',
                    4,
                )
            } else if (type === 'blocked') {
                ui.say('The way is closed', 'Dig up through what fell.', 3)
            } else if (type === 'lamp-lit') {
                const all = game.world.lamps.length
                ui.say(
                    `${n} of ${all} old lamps`,
                    n === all ? 'Below, something opens.' : 'It fills yours when near.',
                    4,
                )
            } else if (type === 'bought') {
                const { way, bomb } = game.levels
                const line = game.purchases.at(-1)?.line
                if (line === 'way' && way >= 2) {
                    ui.say(way === 2 ? 'The winch' : 'The lift', page.keys ? 'Press H.' : 'Tap Home.', 4)
                } else if (line === 'bomb' && bomb === 1) {
                    ui.say('Bombs', page.keys ? 'Press space, then run.' : 'Tap Bomb, then run.', 4)
                }
            } else if (type === 'fetched') {
                ui.say('What you lost', `${n} coins' worth, still there.`, 3)
            }
        }
    }

    const teach = (): void => {
        if (game.trip === 0 && nudged === 0 && restS > 0.5) {
            nudged = 1
            ui.say('Lowlamp', page.keys ? 'Hold the down arrow to dig.' : 'Drag down and hold to dig.', 60)
        } else if (nudged === 1 && game.y > 1) {
            nudged = 2
            ui.say('Fill the bag', 'Be home before the lamp is down to the white mark.', 6)
        }
    }

    const onResize = (): void => {
        if (finale === null) {
            view.resize()
        }
    }
    addEventListener('resize', onResize)
    addEventListener('pagehide', keep)
    document.addEventListener('visibilitychange', keep)

    view.resize()
    view.paintAll(game)
    let last = performance.now()
    let owed = 0
    const frame = (now: number): void => {
        requestAnimationFrame(frame)
        const dt = Math.min(0.1, (now - last) / 1000)
        last = now
        // The lamp does not burn while the stick is being set.
        if (tuner.open) {
            return
        }
        if (finale !== null) {
            finale.draw(dt)
            if (finale.rests && !labelled) {
                labelled = true
                const shown = finale
                ui.showWhole(shown.why, game, (row) => shown.rowOnPage(row))
            }
            return
        }
        owed += dt
        downS -= dt
        while (owed >= STEP_S) {
            owed -= STEP_S
            hands.dx = downS > 0 && game.y === 0 ? 0 : page.dx
            hands.dy = downS > 0 && game.y === 0 ? 1 : page.dy
            step(game, hands)
            hands.bomb = false
            hands.home = false
            hands.shed = false
            hands.balloon = false
        }
        const crossed = mark.update(game, dt)
        if (crossed !== null) {
            game.happenings.push({ type: crossed, x: game.x, y: game.y, n: 0 })
        }
        restS = isHome(game) && page.dx === 0 && page.dy === 0 && downS <= 0 ? restS + dt : 0
        const shopOpen = restS > 0.28 && (game.earned > 0 || game.trip > 0)
        teach()
        speak()
        view.over = mark.over
        view.react(game)
        sound.react(game, mark)
        if (game.happenings.some((one) => one.type === 'sold' || one.type === 'lamp-lit' || one.type === 'found')) {
            saveS = 0
        }
        game.happenings.length = 0
        view.mend(game)
        ui.update(game, mark, shopOpen, dt, page.keys)
        const pagePx = (view.scale * view.width) / view.canvas.clientWidth
        view.coveredPx = (ui.covered * pagePx) / view.scale
        view.coveredRightPx = (ui.coveredRight * pagePx) / view.scale
        view.draw(game, dt)
        saveS -= dt
        if (saveS <= 0) {
            saveS = 6
            keep()
        }
        // The great lamp gets a moment in the room before the camera leaves it.
        if (game.mode === 'end' && game.modeS > 2.6) {
            ui.clear()
            finale = new Finale(view, game, 'end')
            labelled = false
        }
    }
    requestAnimationFrame(frame)
    if (query.has('debug')) {
        Object.assign(globalThis, { lowlamp: { game: () => game, view } })
    }
}

type Calls = ConstructorParameters<typeof Panel>[2]

async function main(): Promise<void> {
    const root = document.querySelector<HTMLElement>('#lowlamp')
    if (root === null) {
        return
    }
    try {
        const art = await loadArt()
        const canvas = document.createElement('canvas')
        canvas.className = 'picture'
        root.append(canvas)
        const sound = new Sound(isQuiet())
        begin(root, new View(canvas, art), (calls) => new Panel(root, art, calls), sound)
    } catch (error) {
        console.error(error)
        root.textContent = 'Lowlamp could not start in this browser. The error is in its console.'
    }
}

await main()

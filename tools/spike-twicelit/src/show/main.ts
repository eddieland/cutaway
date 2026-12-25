/** The page: the clock, the size of the picture, the words over it, and what is kept between visits. */
import { Game, NEW_GAME } from '../play/game.ts'
import type { Saved } from '../play/game.ts'
import { Key, Power } from '../play/motion.ts'
import { CELL_W, ROOMS } from '../play/rooms.ts'
import { RUN } from '../play/run.ts'
import { unpack } from '../play/tape.ts'
import { createHands } from './hands.ts'
import { loadPictures } from './looks.ts'
import { drawMap } from './map.ts'
import { Scene } from './scene.ts'
import { createSound } from './sound.ts'
import { GIFTS, dashName, goOnText, hintText } from './words.ts'

import './style.css'

const KEPT = 'twicelit-1'
const STEP_MS = 1000 / 60
/** The picture shows at least this many of its own pixels, wide and upright. */
const LEAST = { wide: [384, 192], upright: [256, 176] } as const

const query = new URLSearchParams(location.search)

function byId(id: string): HTMLElement {
    const found = document.querySelector<HTMLElement>(`#${id}`)
    if (found === null) {
        throw new Error(`No #${id} on the page.`)
    }
    return found
}

function make(kind: string, name: string, text = ''): HTMLElement {
    const it = document.createElement(kind)
    it.className = name
    it.textContent = text
    return it
}

function isSaved(it: unknown): it is Saved {
    return (
        typeof it === 'object' &&
        it !== null &&
        'room' in it &&
        ROOMS.some((room) => room.id === it.room) &&
        'powers' in it &&
        typeof it.powers === 'number' &&
        'seen' in it &&
        Array.isArray(it.seen)
    )
}

function recall(): Saved | null {
    try {
        const kept: unknown = JSON.parse(localStorage.getItem(KEPT) ?? 'null')
        return isSaved(kept) ? { ...NEW_GAME, ...kept } : null
    } catch {
        return null
    }
}

function keep(saved: Saved): void {
    try {
        localStorage.setItem(KEPT, JSON.stringify(saved))
    } catch {
        // A private window: the game still plays, it only forgets.
    }
}

function clock(frames: number): string {
    const s = Math.floor(frames / 60)
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const stage = byId('stage')
const pads = byId('pads')
const words = byId('words')

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const scene = new Scene(calm)
stage.append(scene.canvas)
const sound = createSound()

const place = make('div', 'place')
const hint = make('div', 'hint')
const menuKey = make('button', 'menu-key', 'Map')
const title = make('div', 'card is-light')
const menu = make('div', 'card')
const gift = make('div', 'card')
const ending = make('div', 'card')
words.append(place, hint, menuKey, title, menu, gift, ending)

let kept = recall()
let game = new Game(kept ?? NEW_GAME)
let playing = false
let paused = false
let soundOn = true
/** `?watch=1`: the bot's own keys, from its last whole game. */
const tape = query.get('watch') === '1' ? unpack(RUN) : null
let tapeAt = 0

function button(text: string, first: boolean, press: () => void): HTMLElement {
    const it = make('button', first ? 'is-first' : '', text)
    it.addEventListener('click', () => {
        // The key that pressed it is not a jump.
        cardKeys = ~0
        sound.wake()
        press()
    })
    return it
}

function resize(): void {
    const { width, height } = stage.getBoundingClientRect()
    const ratio = devicePixelRatio
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)]
    const [leastW, leastH] = h > w ? LEAST.upright : LEAST.wide
    const scale = Math.max(1, Math.floor(Math.min(w / leastW, h / leastH)))
    const { paddingLeft, paddingTop } = getComputedStyle(words)
    const covered = [paddingLeft, paddingTop].map((edge) => Math.round((Number.parseFloat(edge) * ratio) / scale))
    scene.resize(Math.ceil(w / scale), Math.ceil(h / scale), [covered[0] ?? 0, covered[1] ?? 0])
    scene.canvas.style.width = `${(scene.canvas.width * scale) / ratio}px`
    scene.canvas.style.height = `${(scene.canvas.height * scale) / ratio}px`
    scene.cut(game)
}

const show = (it: HTMLElement, on: boolean): void => {
    it.classList.toggle('is-shown', on)
}

const map = document.createElement('canvas')
const hands = createHands(pads, () => {
    if (playing && game.mode !== 'end') {
        setPaused(!paused)
    }
})

function setPaused(on: boolean): void {
    paused = on
    hands.release()
    show(menu, on)
    if (on) {
        drawMenu()
    }
}

function drawMenu(): void {
    const all = ROOMS.reduce((sum, room) => sum + (room.beads?.length ?? 0), 0)
    const line = make(
        'p',
        'quiet',
        `${game.room.data.name} · beads ${game.beads.size} of ${all} · ${clock(game.frames)} · ` +
            'the ring is where something waits, white is a way not taken',
    )
    const keys = make('div', 'keys')
    keys.append(
        button('Go on', true, () => setPaused(false)),
        button(soundOn ? 'Sound off' : 'Sound on', false, () => {
            soundOn = !soundOn
            sound.setOn(soundOn)
            drawMenu()
        }),
        button('To the title', false, () => {
            setPaused(false)
            toTitle()
        }),
    )
    menu.replaceChildren(map, line, keys)
    menu.querySelector('button')?.focus()
}

function start(from: Saved): void {
    game = new Game(from)
    playing = true
    show(title, false)
    show(ending, false)
    show(menuKey, true)
    scene.cut(game)
    showPlace()
}

/** Beginning again loses what is kept, so one tap is not enough. */
function askTwice(old: Saved): void {
    const keys = make('div', 'keys')
    keys.append(
        button('Keep it', true, toTitle),
        button('Lose it, begin again', false, () => start(NEW_GAME)),
    )
    title.replaceChildren(
        make('h2', '', 'Begin again?'),
        make('p', '', `${clock(old.frames)} of play and all you have found would be lost.`),
        keys,
    )
    title.querySelector('button')?.focus()
}

function toTitle(): void {
    playing = false
    kept = recall()
    const old = kept
    title.replaceChildren(make('h1', '', 'Twicelit'))
    title.append(make('p', '', 'They put out every light but one.'), make('p', '', 'Every dash leaves you behind.'))
    const keys = make('div', 'keys')
    if (old === null) {
        keys.append(button('Begin', true, () => start(NEW_GAME)))
    } else {
        keys.append(
            button('Go on', true, () => start(old)),
            button('Begin again', false, () => askTwice(old)),
        )
    }
    title.append(keys, make('p', 'quiet', 'A prototype. Keys, a controller or two thumbs.'))
    show(title, true)
    show(menuKey, false)
    show(ending, false)
    show(hint, false)
    title.querySelector('button')?.focus()
}

let placeOut = 0
let lastPlace = ''
function showPlace(): void {
    const { name } = game.room.data
    if (name === lastPlace) {
        return
    }
    lastPlace = name
    place.textContent = name
    show(place, true)
    clearTimeout(placeOut)
    placeOut = Number(setTimeout(() => show(place, false), 1700))
}

function showHint(): void {
    const col = game.body.x / 16
    const { data } = game.room
    const found = data.hints?.find((it) => {
        if (col < it.from || col > it.to) {
            return false
        }
        // A lesson about a power is over once its way out has been opened, or the power is not there yet.
        const bit = it.says === 'back' || it.says === 'weight' || it.says === 'burst' ? Power[it.says] : 0
        const ways = [...(data.gates ?? []), ...(data.cracked ?? [])]
        return bit === 0 || ((game.powers & bit) !== 0 && !ways.some((way) => game.open.has(way.id)))
    })
    const on = found !== undefined && game.mode === 'play'
    if (on) {
        const text = hintText(found.says, hands.device())
        if (hint.textContent !== text) {
            hint.textContent = text
        }
    }
    show(hint, on)
}

function showGift(): void {
    const { gift: given } = game
    if (given === null) {
        show(gift, false)
        return
    }
    if (!gift.classList.contains('is-shown')) {
        const { title: name, says } = GIFTS[given]
        gift.replaceChildren(
            make('h2', '', name),
            make('p', '', says(dashName(hands.device()))),
            make('p', 'quiet', 'On the map, the ring is where something waits.'),
            make('p', 'quiet', goOnText(hands.device())),
        )
        show(gift, true)
    }
}

const endMap = document.createElement('canvas')
function showEnd(): void {
    if (game.mode !== 'end' || game.modeT < 150) {
        return
    }
    if (!ending.classList.contains('is-shown')) {
        const all = ROOMS.reduce((sum, room) => sum + (room.beads?.length ?? 0), 0)
        const keys = make('div', 'keys')
        keys.append(
            button('Walk on in the light', true, () => {
                show(ending, false)
                show(menuKey, true)
                game.goOn()
            }),
            button('To the title', false, toTitle),
        )
        ending.replaceChildren(
            endMap,
            make('h2', '', 'The great lamp burns.'),
            make(
                'p',
                '',
                `From up here you can see every place where you left yourself behind: ${game.casts} of them. ` +
                    `${clock(game.frames)}, ${game.beads.size} of ${all} beads, put out ${game.deaths} times.`,
            ),
            keys,
        )
        show(ending, true)
        ending.querySelector('button')?.focus()
        show(menuKey, false)
        show(hint, false)
    }
    drawMap(endMap, game, 0.9, Math.floor((game.modeT - 150) / 9))
}

menuKey.addEventListener('click', () => {
    sound.wake()
    setPaused(true)
})
gift.addEventListener('pointerdown', () => {
    tapped = true
})
/** A tap on a card counts as a key for one frame. */
let tapped = false

function step(): void {
    const own = hands.read() | (tapped ? 32 : 0)
    tapped = false
    const keys = tape === null ? own : (tape[tapeAt] ?? 0)
    tapeAt += 1
    game.step(keys)
    for (const { kind } of game.news) {
        sound.news(kind)
        if (kind === 'door' || kind === 'die') {
            showPlace()
        }
    }
    sound.place(game.room.data.area, game.boss !== null && game.boss.state !== 'asleep')
    scene.after(game)
    if (game.unsaved && tape === null) {
        keep(game.save())
    }
}

let cardKeys = 0
/** On a card, left and right go from button to button and jump or strike presses one: for a controller above all. */
function chooseOn(card: HTMLElement): void {
    const keys = hands.read()
    const pressed = keys & ~cardKeys
    cardKeys = keys
    const buttons: Element[] = [...card.querySelectorAll('button')]
    const at = document.activeElement === null ? -1 : buttons.indexOf(document.activeElement)
    if ((pressed & (Key.left | Key.right)) !== 0) {
        const by = (pressed & Key.right) === 0 ? buttons.length - 1 : 1
        const next = buttons[at === -1 ? 0 : (at + by) % buttons.length]
        if (next instanceof HTMLElement) {
            next.focus()
        }
    } else if ((pressed & (Key.jump | Key.strike)) !== 0) {
        const it = buttons[Math.max(0, at)]
        if (it instanceof HTMLElement) {
            it.click()
        }
    }
}

let before = 0
let owed = 0
function frame(now: number): void {
    requestAnimationFrame(frame)
    const passed = Math.min(100, now - before)
    before = now
    // A screen at 60 Hz gets one step a frame, whatever its clock says to the last digit.
    owed = Math.abs(passed - STEP_MS) < 1.5 ? Math.max(STEP_MS, Math.min(owed + passed, STEP_MS * 1.5)) : owed + passed
    if (!playing) {
        owed = 0
        chooseOn(title)
        scene.idle(game)
    } else if (paused) {
        owed = 0
        chooseOn(menu)
        drawMap(map, game, now / 1000)
    } else {
        for (; owed >= STEP_MS - 0.01; owed -= STEP_MS) {
            step()
        }
        showHint()
        showGift()
        showEnd()
        if (ending.classList.contains('is-shown')) {
            chooseOn(ending)
        }
    }
    scene.draw(game)
}

addEventListener('resize', resize)
addEventListener('pointerdown', () => sound.wake(), { capture: true })
addEventListener('keydown', () => sound.wake(), { capture: true })
document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing && game.mode !== 'end') {
        setPaused(true)
    }
})

/** `?room=k1&powers=7&col=20`: begin somewhere else, to look at it. Nothing of it is kept. */
function beginAt(id: string): void {
    const powers = Number(query.get('powers') ?? 0)
    start({
        ...NEW_GAME,
        room: id,
        powers,
        seen: ROOMS.slice(0, 1 + Number(query.get('seen') ?? 0)).map((it) => it.id),
    })
    const col = query.get('col')
    if (col !== null) {
        game.body.x = (Number(col) % (CELL_W * 2)) * 16 + 8
        game.body.y = Number(query.get('row') ?? 12) * 16
        scene.cut(game)
    }
}

await loadPictures(query.get('plain') === '1')
resize()
toTitle()
if (tape !== null) {
    start(NEW_GAME)
    // `&skip=90`: from that second on.
    for (let i = 0; i < Number(query.get('skip') ?? 0) * 60; i++) {
        step()
    }
} else if (query.has('room')) {
    beginAt(query.get('room') ?? 's1')
}
requestAnimationFrame((now) => {
    before = now
    frame(now)
})

/**
 * Everything the game draws, side by side, to judge with one's own eyes whether it belongs together: the whole cast
 * on the ground of each area, as it is now and as plain shapes, then every animation by itself, then the palette.
 */
import { Cell, TILE } from '../play/motion.ts'
import type { Grid } from '../play/motion.ts'
import type { Area } from '../play/rooms.ts'
import { paintBackdrop, paintGround } from './ground.ts'
import { drawLook, loadPictures, pictureOf } from './looks.ts'
import { PALETTE } from './palette.ts'
import type { Paint } from './pen.ts'
import { drawShape } from './shapes.ts'
import { SPRITES, TILESETS } from './sprites.ts'
import type { SpriteName, SpriteSpec } from './sprites.ts'

import './sheet.css'

const NAMES = Object.keys(SPRITES).filter((name): name is SpriteName => name in SPRITES)
const COLS = 30
const ROWS = 8
const FLOOR = 6

/** Who stands where, in pixels from the left. */
const CAST: readonly (readonly [SpriteName, string, number])[] = [
    ['sconce', 'stand', 34],
    ['hero', 'stand', 66],
    ['hero', 'run', 96],
    ['cobble', 'walk', 136],
    ['flitch', 'fly', 172],
    ['spoutling', 'sit', 206],
    ['bead', 'hang', 236],
    ['power', 'stand', 262],
    ['lever', 'stand', 290],
    ['douser', 'pace', 336],
    ['lamp', 'stand', 420],
]

/** A floor with a step, a pillar and a hole in it, so that every kind of edge is seen. */
function exampleGrid(): Grid {
    const cells = new Uint8Array(COLS * ROWS)
    const put = (x: number, y: number, w: number, h: number, cell: number): void => {
        for (let row = y; row < y + h; row++) {
            cells.fill(cell, row * COLS + x, row * COLS + x + w)
        }
    }
    put(0, FLOOR, COLS, ROWS - FLOOR, Cell.solid)
    put(0, 0, 1, ROWS, Cell.solid)
    put(23, 7, 1, 1, Cell.empty)
    put(4, 1, 5, 1, Cell.solid)
    put(12, 1, 3, 1, Cell.ledge)
    put(15, 0, 2, 2, Cell.solid)
    return { w: COLS, h: ROWS, cells }
}

function make(kind: string, text = ''): HTMLElement {
    const it = document.createElement(kind)
    it.textContent = text
    return it
}

interface View {
    readonly canvas: HTMLCanvasElement
    readonly paint: Paint
}

function newView(w: number, h: number, scale: number): View {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    canvas.style.width = `${w * scale}px`
    canvas.style.height = `${h * scale}px`
    const paint = canvas.getContext('2d')
    if (paint === null) {
        throw new Error('This browser gives no canvas.')
    }
    return { canvas, paint }
}

type Tick = (s: number) => void
const ticks: Tick[] = []

function drawOne(paint: Paint, name: SpriteName, anim: string, plain: boolean, s: number, x: number, y: number): void {
    const { anims }: SpriteSpec = SPRITES[name]
    const { fps = 0, frames = 1 } = anims[anim] ?? {}
    // What has no speed of its own is shown a frame at a time.
    const speed = fps === 0 ? 2 : fps
    const now = Math.floor(s * speed) % frames
    if (plain) {
        drawShape(paint, name, { anim, frame: now, s }, { x, y })
        return
    }
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the names come from the list itself
    drawLook(paint, name, anim as never, s % ((frames + 4) / speed), { x, y }, now)
}

function areaSection(area: Area): HTMLElement {
    const section = make('section')
    const back = paintBackdrop(area, true)
    const ground = paintGround(exampleGrid(), area)
    const { canvas, paint } = newView(COLS * TILE, ROWS * TILE * 2 + 6, 2.4)
    ticks.push((s) => {
        for (const [row, plain] of [false, true].entries()) {
            paint.save()
            paint.translate(0, row * (ROWS * TILE + 6))
            paint.beginPath()
            paint.rect(0, 0, COLS * TILE, ROWS * TILE)
            paint.clip()
            paint.fillStyle = PALETTE[`${area}0`]
            paint.fillRect(0, 0, COLS * TILE, ROWS * TILE)
            const far = pictureOf(`back/${area}`)
            for (let x = 0; x < COLS * TILE; x += back.width) {
                paint.drawImage(
                    plain ? back : (far ?? back),
                    x,
                    (ROWS * TILE - (plain ? back : (far ?? back)).height) / 2,
                )
            }
            paint.drawImage(ground, 0, 0)
            for (const [name, anim, x] of CAST) {
                drawOne(paint, name, anim, plain, s, x, FLOOR * TILE - (name === 'flitch' ? 30 : 0))
            }
            paint.restore()
        }
    })
    const wide = make('div')
    wide.className = 'wide'
    wide.append(canvas)
    const has = pictureOf(`tiles/${area}`) === undefined ? 'plain ground' : 'its own tiles'
    section.append(make('h2', `${area}: ${TILESETS[area].what} (${has})`), wide)
    return section
}

function thingSection(name: SpriteName): HTMLElement {
    const section = make('section')
    const { size, anchor, anims } = SPRITES[name]
    const things = make('div')
    things.className = 'things'
    for (const anim of Object.keys(anims)) {
        const { canvas, paint } = newView(size[0] * 2, size[1], size[0] > 32 ? 2 : 4)
        ticks.push((s) => {
            paint.fillStyle = PALETTE.pitch
            paint.fillRect(0, 0, size[0] * 2, size[1])
            drawOne(paint, name, anim, false, s, anchor[0], anchor[1])
            drawOne(paint, name, anim, true, s, size[0] + anchor[0], anchor[1])
        })
        const figure = make('figure')
        const own = pictureOf(`${name}/${anim}`) !== undefined
        const has = own ? 'own frames' : pictureOf(name) === undefined ? 'no picture yet' : 'from its one picture'
        figure.append(canvas, make('figcaption', `${anim}: ${has}`))
        things.append(figure)
    }
    section.append(make('h2', name), things)
    return section
}

const sheet = document.querySelector('#sheet')
await loadPictures(false)
const made = NAMES.filter((name) => pictureOf(name) !== undefined).length
sheet?.append(
    make('h1', 'Does it belong together?'),
    make(
        'p',
        made === 0
            ? 'There are no pictures yet, so everything here is a plain shape, twice.'
            : `${made} of ${NAMES.length} things have a picture. ` +
                  'Above or left: as the game draws it. Below or right: the plain shape.',
    ),
    areaSection('sill'),
    areaSection('cistern'),
    areaSection('kiln'),
    ...NAMES.map((name) => thingSection(name)),
)
function frame(now: number): void {
    requestAnimationFrame(frame)
    for (const tick of ticks) {
        tick(now / 1000)
    }
}
requestAnimationFrame(frame)

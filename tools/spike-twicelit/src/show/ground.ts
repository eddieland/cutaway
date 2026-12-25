/** What a room is made of, painted once when it is entered or when something in it opens for good. */
import { Cell, TILE } from '../play/motion.ts'
import type { Grid } from '../play/motion.ts'
import type { Area } from '../play/rooms.ts'
import { pictureOf } from './looks.ts'
import { PALETTE } from './palette.ts'
import type { Color } from './palette.ts'
import { Pen, fillPoints } from './pen.ts'
import type { Paint } from './pen.ts'

/** From dark to light. */
export const SHADES: Readonly<Record<Area, readonly [Color, Color, Color, Color, Color]>> = {
    sill: ['sill0', 'sill1', 'sill2', 'sill3', 'sill4'],
    cistern: ['cistern0', 'cistern1', 'cistern2', 'cistern3', 'cistern4'],
    kiln: ['kiln0', 'kiln1', 'kiln2', 'kiln3', 'kiln4'],
}

/** The same number for the same place, always. */
export function scramble(a: number, b: number): number {
    let n = Math.imul(a + 101, 374761393) ^ Math.imul(b + 57, 668265263)
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

function newCanvas(w: number, h: number): [HTMLCanvasElement, Paint] {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const paint = canvas.getContext('2d')
    if (paint === null) {
        throw new Error('This browser has no 2D canvas.')
    }
    return [canvas, paint]
}

/** Beyond the room counts as ground, so that a room has no edge where its wall goes on. */
function groundAt(grid: Grid, col: number, row: number): boolean {
    if (col < 0 || row < 0 || col >= grid.w || row >= grid.h) {
        const inCol = Math.max(0, Math.min(grid.w - 1, col))
        const inRow = Math.max(0, Math.min(grid.h - 1, row))
        return grid.cells[inRow * grid.w + inCol] === Cell.solid
    }
    return grid.cells[row * grid.w + col] === Cell.solid
}

/** How many tiles it is to the air, up to 3. */
function depthAt(grid: Grid, col: number, row: number): number {
    for (let far = 1; far <= 2; far++) {
        for (let dy = -far; dy <= far; dy++) {
            for (let dx = -far; dx <= far; dx++) {
                if (!groundAt(grid, col + dx, row + dy)) {
                    return far
                }
            }
        }
    }
    return 3
}

function plainTile(paint: Paint, grid: Grid, area: Area, col: number, row: number): void {
    const shades = SHADES[area]
    const x = col * TILE
    const y = row * TILE
    const depth = depthAt(grid, col, row)
    const put = (color: Color, dx: number, dy: number, w: number, h: number): void => {
        paint.fillStyle = PALETTE[color]
        paint.fillRect(x + dx, y + dy, w, h)
    }
    put(depth === 1 ? shades[1] : shades[0], 0, 0, TILE, TILE)
    if (depth === 1) {
        // Two courses of blocks, and here and there one that caught more light.
        const shift = row % 2 === 0 ? 4 : 11
        put(shades[0], 0, 15, TILE, 1)
        put(shades[0], shift, 8, 1, 7)
        put(shades[0], (shift + 7) % 16, 0, 1, 7)
        put(shades[0], 0, 7, TILE, 1)
        if (scramble(col, row) > 0.72) {
            put(shades[2], shift + 2, 9, 4, 1)
        }
    }
    const up = !groundAt(grid, col, row - 1)
    const down = !groundAt(grid, col, row + 1)
    const left = !groundAt(grid, col - 1, row)
    const right = !groundAt(grid, col + 1, row)
    if (left) {
        put(shades[2], 0, 0, 2, TILE)
    }
    if (right) {
        put(shades[2], 14, 0, 2, TILE)
    }
    if (down) {
        put(shades[0], 0, 13, TILE, 3)
    }
    if (up) {
        put(shades[3], 0, 0, TILE, 4)
        put(shades[4], 0, 0, TILE, 1)
        const tooth = Math.floor(scramble(col, row + 9) * 10)
        put(shades[3], tooth, 4, 5, 2)
        put(shades[2], (tooth + 7) % 14, 4, 2, 1)
    }
}

/** A picture's tiles sit between the cells: each shows where the four cells around a corner are ground. */
function pictureTiles(paint: Paint, grid: Grid, image: HTMLImageElement): void {
    for (let row = 0; row <= grid.h; row++) {
        for (let col = 0; col <= grid.w; col++) {
            const bits =
                (groundAt(grid, col - 1, row - 1) ? 1 : 0) |
                (groundAt(grid, col, row - 1) ? 2 : 0) |
                (groundAt(grid, col - 1, row) ? 4 : 0) |
                (groundAt(grid, col, row) ? 8 : 0)
            if (bits !== 0) {
                const from = [(bits % 4) * TILE, Math.floor(bits / 4) * TILE] as const
                paint.drawImage(image, from[0], from[1], TILE, TILE, col * TILE - 8, row * TILE - 8, TILE, TILE)
            }
        }
    }
    // The inside of a wall goes dark, so that the way through a room is what one sees.
    paint.fillStyle = PALETTE.ink
    for (let row = 0; row < grid.h; row++) {
        for (let col = 0; col < grid.w; col++) {
            if (groundAt(grid, col, row)) {
                paint.globalAlpha = [0, 0.1, 0.5, 0.8][depthAt(grid, col, row)] ?? 0
                paint.fillRect(col * TILE, row * TILE, TILE, TILE)
            }
        }
    }
    paint.globalAlpha = 1
}

/** The red of the Kilns is as dark as the rest once a room's light lies on the glass, so ash lies on its stones. */
const EDGES: Readonly<Record<Area, Color>> = { sill: 'sill4', cistern: 'cistern4', kiln: 'bone' }

export function paintGround(grid: Grid, area: Area): HTMLCanvasElement {
    const [canvas, paint] = newCanvas(grid.w * TILE, grid.h * TILE)
    const image = pictureOf(`tiles/${area}`)
    if (image !== undefined) {
        pictureTiles(paint, grid, image)
    }
    const shades = SHADES[area]
    for (let row = 0; row < grid.h; row++) {
        for (let col = 0; col < grid.w; col++) {
            const cell = grid.cells[row * grid.w + col]
            if (cell === Cell.solid && image === undefined) {
                plainTile(paint, grid, area, col, row)
            } else if (cell === Cell.ledge && image !== undefined) {
                // The worn edge of the ground's own tile, by itself.
                paint.drawImage(image, 0, 3 * TILE + 8, TILE, 6, col * TILE, row * TILE, TILE, 6)
            } else if (cell === Cell.ledge) {
                const [x, y] = [col * TILE, row * TILE]
                paint.fillStyle = PALETTE[shades[2]]
                paint.fillRect(x, y, TILE, 5)
                paint.fillStyle = PALETTE[shades[4]]
                paint.fillRect(x, y, TILE, 1)
                paint.fillStyle = PALETTE[shades[3]]
                paint.fillRect(x, y + 1, TILE, 2)
                paint.fillStyle = PALETTE[shades[1]]
                paint.fillRect(x + 7, y + 5, 2, 3)
            }
            const isFloor = cell === Cell.ledge || (groundAt(grid, col, row) && !groundAt(grid, col, row - 1))
            if (image !== undefined && isFloor && row > 0) {
                // Where one can stand is the lightest line of the stone: it has to show on a phone in a lit room.
                paint.fillStyle = PALETTE[EDGES[area]]
                paint.fillRect(col * TILE, row * TILE, TILE, 1)
                paint.fillStyle = PALETTE[shades[4]]
                paint.fillRect(col * TILE, row * TILE + 1, TILE, 1)
            }
        }
    }
    return canvas
}

/**
 * The picture that is far behind, over all of the view. Every other time it is turned round, so that it meets itself
 * at the edge. A room higher than the picture sees more of its top as one climbs.
 */
export function drawFar(paint: Paint, image: HTMLImageElement, camX: number, climbed: number): void {
    const { width: w, height: h } = paint.canvas
    const from = Math.round(camX * 0.2)
    const y = Math.round((h - image.height) * (h < image.height ? climbed : 0.5))
    for (let i = Math.floor(from / image.width); i * image.width - from < w; i++) {
        const x = i * image.width - from
        paint.save()
        paint.translate(i % 2 === 0 ? x : x + image.width, y)
        paint.scale(i % 2 === 0 ? 1 : -1, 1)
        paint.drawImage(image, 0, 0)
        paint.restore()
    }
}

/** Two sheets behind everything that repeat sideways: the far one and the near one. */
export function paintBackdrop(area: Area, near: boolean): HTMLCanvasElement {
    const w = 384
    const h = 512
    const [canvas, paint] = newCanvas(w, h)
    const shades = SHADES[area]
    const pen = new Pen(paint, { x: 0, y: 0 })
    const color = near ? shades[1] : shades[0]
    if (area === 'sill') {
        // Arches of a gallery, one above the other.
        for (let i = 0; i < (near ? 3 : 4); i++) {
            const span = near ? 128 : 96
            const x = i * span
            pen.box(color, x + (near ? 8 : 0), 0, near ? 20 : 14, h)
            for (let y = near ? 120 : 60; y < h; y += near ? 190 : 130) {
                pen.box(color, x, y, span, near ? 14 : 10)
                pen.poly(color, [x + 14, y, x + 40, y, x + 14, y + 40])
                pen.poly(color, [x + span + 4, y, x + span - 26, y, x + span + 4, y + 40])
            }
        }
    } else if (area === 'cistern') {
        // Round vaults and pipes that drip.
        for (let i = 0; i < (near ? 2 : 4); i++) {
            const span = w / (near ? 2 : 4)
            const x = i * span + (near ? 40 : 10)
            for (let y = 40; y < h; y += near ? 210 : 150) {
                const r = near ? 58 : 38
                for (let turn = 0; turn < 12; turn++) {
                    const a = Math.PI + (turn / 11) * Math.PI
                    pen.round(color, x + 60 + Math.cos(a) * r, y + r + Math.sin(a) * r, near ? 8 : 6, near ? 8 : 6)
                }
                pen.box(color, x + 52 - r, y + r, near ? 16 : 12, 110)
                pen.box(color, x + 52 + r, y + r, near ? 16 : 12, 110)
            }
            if (near) {
                pen.box(shades[0], x + 150, 0, 10, h).box(color, x + 146, (i * 170 + 90) % h, 18, 8)
            }
        }
    } else {
        // Chimneys and hanging chains.
        for (let i = 0; i < (near ? 3 : 5); i++) {
            const span = w / (near ? 3 : 5)
            const x = i * span
            const wide = near ? 34 : 26
            pen.poly(color, [x + 10, h, x + 18, 90 + i * 40, x + 10 + wide, 90 + i * 40, x + 18 + wide, h])
            pen.box(color, x + 12, 82 + i * 40, wide + 4, 10)
            for (let y = 0; y < 300 - i * 50; y += 10) {
                pen.box(color, x + span - 22, y, 4, 7)
            }
        }
    }
    return canvas
}

/** The hazard moves, so it is drawn each frame: thorns, water that puts you out, or hot slag. */
export function drawHazard(paint: Paint, area: Area, x: number, y: number, s: number): void {
    if (area === 'sill') {
        const n = scramble(x, y)
        for (let i = 0; i < 3; i++) {
            const tall = 8 + ((i * 5 + Math.floor(n * 6)) % 6)
            const at = x + 1 + i * 5
            paint.fillStyle = PALETTE.iron
            fillPoints(paint, [at - 1, y + 16, at + 2, y + 16 - tall, at + 5, y + 16])
            paint.fillStyle = PALETTE.harm0
            paint.fillRect(at + 1, y + 16 - tall, 1, 3)
            paint.fillStyle = PALETTE.harm1
            paint.fillRect(at + 2, y + 18 - tall, 1, 5)
        }
        return
    }
    const hot = area === 'kiln'
    paint.fillStyle = hot ? PALETTE.harm2 : PALETTE.ink
    paint.fillRect(x, y + 7, 16, 9)
    for (let i = 0; i < 16; i += 2) {
        const wave = Math.round(Math.sin(s * 2.2 + (x + i) * 0.13) * 1.4)
        paint.fillStyle = PALETTE.harm1
        paint.fillRect(x + i, y + 6 + wave, 2, 2)
        if (i % 8 === 0) {
            paint.fillStyle = PALETTE.harm0
            paint.fillRect(x + i, y + 6 + wave, 2, 1)
        }
    }
}

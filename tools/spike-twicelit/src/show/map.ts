import type { Game } from '../play/game.ts'
/** The map: every room that has been seen, one pixel for each tile, from the same data the rooms are built of. */
import { Cell, Power } from '../play/motion.ts'
import { ALL_ROOMS, roomOf } from '../play/room.ts'
import { SHADES } from './ground.ts'
import { PALETTE } from './palette.ts'

/** The world in tiles. */
export const MAP_W = 280
export const MAP_H = 96

/** Where the story goes on: the room with the next power, then the loft, then the lamp. */
export function nextRoom(game: Game): string {
    for (const { data } of ALL_ROOMS) {
        if (data.power?.gives === 'back' && (game.powers & Power.back) === 0) {
            return data.id
        }
    }
    const order = [
        [Power.weight, 'weight'],
        [Power.burst, 'burst'],
    ] as const
    for (const [bit, gives] of order) {
        const room = ALL_ROOMS.find(({ data }) => data.power?.gives === gives)
        if ((game.powers & bit) === 0 && room !== undefined) {
            return room.data.id
        }
    }
    const last = ALL_ROOMS.find(({ data }) => (game.won ? data.lamp !== undefined : data.boss !== undefined))
    return last?.data.id ?? ''
}

/** `lit` is how many of the rooms seen are full of light: at the end, all of them, one after the other. */
export function drawMap(canvas: HTMLCanvasElement, game: Game, s: number, lit = 0): void {
    canvas.width = MAP_W
    canvas.height = MAP_H
    const paint = canvas.getContext('2d')
    if (paint === null) {
        return
    }
    const blink = s % 1 < 0.6
    for (const [i, id] of [...game.seen].entries()) {
        const room = roomOf(id)
        const shades = SHADES[room.data.area]
        paint.fillStyle = PALETTE[i < lit ? 'light2' : shades[id === game.room.data.id ? 3 : 2]]
        for (let row = 0; row < room.h; row++) {
            for (let col = 0; col < room.w; col++) {
                const cell = room.cells[row * room.w + col]
                if (cell !== Cell.solid) {
                    paint.fillRect(room.left + col, room.top + row, 1, 1)
                }
            }
        }
        for (const exit of room.exits) {
            if (!game.seen.has(exit.to) && blink) {
                // A way not taken yet.
                paint.fillStyle = PALETTE.light0
                const [x, y, w, h] = exit.at
                paint.fillRect(room.left + x, room.top + y, w, h)
                paint.fillStyle = PALETTE[shades[2]]
            }
        }
    }
    for (const { data, left, top } of ALL_ROOMS) {
        for (const [x, y] of game.seen.has(data.id) ? (data.sconces ?? []) : []) {
            paint.fillStyle = PALETTE.light1
            paint.fillRect(left + x - 1, top + y - 4, 3, 4)
        }
    }
    if (!game.done) {
        const { left, top, w, h } = roomOf(nextRoom(game))
        const [x, y] = [left + Math.floor(w / 2), top + Math.floor(h / 2)]
        paint.fillStyle = PALETTE.light3
        const r = blink ? 5 : 4
        for (let i = 0; i < 16; i++) {
            const turn = (i / 16) * Math.PI * 2
            paint.fillRect(Math.round(x + Math.cos(turn) * r), Math.round(y + Math.sin(turn) * r), 1, 1)
        }
    }
    if (blink) {
        paint.fillStyle = PALETTE.light0
        const { left, top } = game.room
        paint.fillRect(left + Math.floor(game.body.x / 16) - 1, top + Math.floor(game.body.y / 16) - 3, 3, 3)
    }
}

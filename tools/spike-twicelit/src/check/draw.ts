/** `--draw`: the rooms as text, to look at them without a browser. */
import { ALL_ROOMS } from '../play/room.ts'
import type { Room } from '../play/room.ts'

const SIGNS = [' ', '#', '=', '^', '%', '|']

/** `mark` can put a sign of its own on a tile, for instance where the hero can stand. */
export function drawRoom(room: Room, mark?: (col: number, row: number) => string | undefined): string {
    const { data } = room
    const rows = Array.from({ length: room.h }, (_, row) =>
        Array.from(
            { length: room.w },
            (__, col) => mark?.(col, row) ?? SIGNS[room.cells[row * room.w + col] ?? 0] ?? '?',
        ),
    )
    const put = (col: number, row: number, sign: string): void => {
        const line = rows[row - 1]
        if (line !== undefined) {
            line[col] = sign
        }
    }
    for (const [kind, x, y] of data.foes ?? []) {
        put(x, y, kind[0] ?? '?')
    }
    for (const [x, y] of data.sconces ?? []) {
        put(x, y, 'S')
    }
    for (const { at } of data.beads ?? []) {
        put(at[0], at[1], 'B')
    }
    for (const { at } of data.levers ?? []) {
        put(at[0], at[1], 'L')
    }
    for (const { at } of data.plates ?? []) {
        for (let i = 0; i < at[2]; i++) {
            put(at[0] + i, at[1], '_')
        }
    }
    if (data.power !== undefined) {
        put(data.power.at[0], data.power.at[1], 'P')
    }
    const ruler = Array.from({ length: room.w }, (_, i) => (i % 10 === 0 ? String((i / 10) % 10) : '.')).join('')
    const body = rows.map((line, i) => `${String(i).padStart(2)} ${line.join('')}`).join('\n')
    return `${data.id} ${data.name}\n   ${ruler}\n${body}\n`
}

export function drawAll(): string {
    return ALL_ROOMS.map((room) => drawRoom(room)).join('\n')
}

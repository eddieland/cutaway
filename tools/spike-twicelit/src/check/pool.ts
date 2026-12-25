/** Questions about rooms, answered by as many workers as the machine has cores. This file is also the worker. */
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort } from 'node:worker_threads'

import { createBody } from '../play/motion.ts'
import type { Body } from '../play/motion.ts'
import { insideExit, roomOf } from '../play/room.ts'
import { START } from '../play/rooms.ts'
import { explore } from './explore.ts'
import type { Found, Quest } from './explore.ts'

/** Where one can come into a room: `start`, `power`, `sconce:0`, or the neighbor's name with the side it is on. */
export type Way = string

export interface Ask {
    readonly room: string
    readonly powers: number
    readonly open: readonly string[]
    readonly ways: readonly Way[]
    readonly coarse: number
    /** Ask instead from where, of all the places one can stand, there is no way out with every gate shut. */
    readonly traps: boolean
}

export interface Answer {
    readonly goals: readonly (readonly [string, number])[]
    readonly places: number
    /** Tiles one can stand on. With `traps`, only those with no way out. */
    readonly standing: readonly (readonly [number, number])[]
}

function bodyFor(room: string, way: Way): Body {
    const { data, exits } = roomOf(room)
    const [kind, name = ''] = way.split(':')
    let at: readonly [number, number] = START.at
    if (kind === 'power' && data.power !== undefined) {
        ;({ at } = data.power)
    } else if (kind === 'sconce') {
        at = data.sconces?.[Number(name)] ?? at
    } else if (kind !== 'start') {
        const exit = exits.find((it) => it.side === kind && it.to === name)
        if (exit === undefined) {
            throw new Error(`${room} has no way in called ${way}.`)
        }
        return insideExit(exit, roomOf(room))
    }
    const body = createBody((at[0] + 0.5) * 16, at[1] * 16)
    body.ground = true
    return body
}

type Spot = readonly [number, number]

/** The tiles one can stand on, and those of them that have no way to a door, a lever or a power. */
export function standingIn(quest: Quest, traps: boolean): { found: Found; standing: readonly Spot[] } {
    const { room } = quest
    const found = explore(quest)
    const tiles = new Map<number, Body>()
    for (let i = 0; i < found.count; i++) {
        const { x, y, ground } = found.place(i)
        const tile = (y / 16) * room.w + Math.floor(x / 16)
        if (ground && !tiles.has(tile)) {
            const body = createBody(x, y)
            body.ground = true
            tiles.set(tile, body)
        }
    }
    const spot = (tile: number): [number, number] => [tile % room.w, Math.floor(tile / room.w)]
    if (!traps) {
        return { found, standing: [...tiles.keys()].map((tile) => spot(tile)) }
    }
    // From each of them: is there a way to a door, a lever or a new power, with every gate shut?
    const free = new Set<number>()
    const stuck: number[] = []
    for (const [tile, body] of tiles) {
        if (free.has(tile)) {
            continue
        }
        const tileOf = (x: number, y: number): number => (y / 16) * room.w + Math.floor(x / 16)
        const out = explore({
            ...quest,
            open: () => false,
            starts: [body],
            enough: (x, y, ground) => ground && free.has(tileOf(x, y)),
            until: (goal) => /^(?:exit|lever|crack|power)/u.test(goal),
        })
        const last = out.stop
        if (last < 0) {
            stuck.push(tile)
            continue
        }
        free.add(tile)
        for (const place of out.wayTo(last)) {
            const { x, y, ground } = out.place(place)
            if (ground) {
                free.add(tileOf(x, y))
            }
        }
    }
    return { found, standing: stuck.map((tile) => spot(tile)) }
}

function answer({ room, powers, open, ways, coarse, traps }: Ask): Answer {
    const starts = ways.map((way) => bodyFor(room, way))
    const quest = { room: roomOf(room), powers, coarse, open: (id: string) => open.includes(id), starts }
    const { found, standing } = standingIn(quest, traps)
    const goals = [...found.goals].map(([goal, place]) => [goal, found.frames(place)] as const)
    return { goals, places: found.count, standing }
}

if (!isMainThread) {
    parentPort?.on('message', ({ id, ask }: { id: number; ask: Ask }) => {
        // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker, not a window
        parentPort?.postMessage({ id, answer: answer(ask) })
    })
}

export class Pool {
    private readonly workers: Worker[] = []
    private readonly idle: Worker[] = []
    private readonly waiting: { id: number; ask: Ask }[] = []
    private readonly done = new Map<number, (answer: Answer) => void>()
    private next = 0
    private readonly known = new Map<string, Promise<Answer>>()

    constructor() {
        for (let i = 0; i < Math.max(1, availableParallelism()); i++) {
            const worker = new Worker(new URL(import.meta.url))
            worker.on('message', ({ id, answer: said }: { id: number; answer: Answer }) => {
                this.done.get(id)?.(said)
                this.done.delete(id)
                this.idle.push(worker)
                this.hand()
            })
            worker.on('error', (error) => {
                throw error
            })
            this.workers.push(worker)
            this.idle.push(worker)
        }
    }

    ask(ask: Ask): Promise<Answer> {
        const key = JSON.stringify({ ...ask, open: ask.open.toSorted(), ways: ask.ways.toSorted() })
        const known = this.known.get(key)
        if (known !== undefined) {
            return known
        }
        const said = new Promise<Answer>((resolve) => {
            this.next += 1
            this.done.set(this.next, resolve)
            this.waiting.push({ id: this.next, ask })
            this.hand()
        })
        this.known.set(key, said)
        return said
    }

    async close(): Promise<void> {
        await Promise.all(this.workers.map((worker) => worker.terminate()))
    }

    private hand(): void {
        while (this.idle.length > 0 && this.waiting.length > 0) {
            this.idle.pop()?.postMessage(this.waiting.shift())
        }
    }
}

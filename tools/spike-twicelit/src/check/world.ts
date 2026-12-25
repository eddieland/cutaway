/** What can be reached in the whole world, with given powers: rooms, doors, levers, powers and the end. */
import { ALL_ROOMS, barriers, roomOf } from '../play/room.ts'
import type { Pool, Way } from './pool.ts'

export interface Reach {
    /** The ways in that were used, by room. */
    readonly ways: ReadonlyMap<string, ReadonlySet<Way>>
    readonly open: ReadonlySet<string>
    readonly beads: ReadonlySet<string>
    readonly sconces: ReadonlySet<string>
    /** Rooms whose power can be touched. */
    readonly powers: ReadonlySet<string>
    readonly end: boolean
}

export interface World {
    readonly pool: Pool
    readonly coarse: number
}

const OTHER = new Map([
    ['left', 'right'],
    ['right', 'left'],
    ['up', 'down'],
    ['down', 'up'],
])

/**
 * From one place, with these powers. Levers and cracks met on the way are opened. `before` is what was in reach with
 * fewer powers: all of it still is, so the search begins there. With `enough` it stops as soon as that is so.
 */
export async function reachFrom(
    { pool, coarse }: World,
    from: readonly [string, Way],
    powers: number,
    before?: Reach,
    enough?: (reach: Reach) => boolean,
): Promise<Reach> {
    const ways = new Map<string, Set<Way>>([...(before?.ways ?? [])].map(([room, had]) => [room, new Set(had)]))
    ways.set(from[0], (ways.get(from[0]) ?? new Set()).add(from[1]))
    const open = new Set(before?.open)
    const beads = new Set<string>()
    const sconces = new Set<string>()
    const met = new Set<string>()
    /** Where one has stood, by room. Coming in there again shows nothing new. */
    const stood = new Map<string, Set<string>>()
    const stoodAt = (room: string, way: Way): boolean => {
        const it = roomOf(room)
        const exit = it.exits.find(({ side, to }) => `${side}:${to}` === way)
        if (exit === undefined || exit.side === 'up') {
            return false
        }
        const [x, y, wide, high] = exit.at
        const at = exit.side === 'down' ? [x + 1, y] : [exit.side === 'left' ? 0 : x + wide - 1, y + high]
        return stood.get(room)?.has(at.join(',')) === true
    }
    let end = false
    let dirty = new Set(ways.keys())
    const comeOut = (room: string, side: string, next: string): void => {
        const way = `${OTHER.get(side) ?? ''}:${room}`
        const known = ways.get(next) ?? new Set()
        if (known.has(way)) {
            return
        }
        ways.set(next, known.add(way))
        if (!stoodAt(next, way)) {
            dirty.add(next)
        }
    }
    const openUp = (name: string): void => {
        if (open.has(name)) {
            return
        }
        open.add(name)
        for (const { data } of ALL_ROOMS) {
            if (ways.has(data.id) && barriers(data).some((it) => it.id === name)) {
                dirty.add(data.id)
            }
        }
    }
    const take = (room: string, goal: string): void => {
        const [kind, name = '', next = ''] = goal.split(':')
        if (kind === 'exit') {
            comeOut(room, name, next)
        } else if (kind === 'lever' || kind === 'crack') {
            openUp(name)
        } else if (kind === 'bead') {
            beads.add(name)
        } else if (kind === 'sconce') {
            sconces.add(`${room}:${name}`)
        } else if (kind === 'power') {
            met.add(room)
        }
        end ||= kind === 'lamp'
    }
    const ownGates = (room: string): string[] =>
        barriers(roomOf(room).data)
            .map((it) => it.id)
            .filter((id) => open.has(id))
    const soFar = (): Reach => ({ ways, open, beads, sconces, powers: met, end })
    while (dirty.size > 0 && enough?.(soFar()) !== true) {
        // One question for each way in: the same few come back in every part of the proof, and are answered once.
        const asked = [...dirty].flatMap((room) => [...(ways.get(room) ?? [])].map((way) => [room, way] as const))
        dirty = new Set()
        // oxlint-disable-next-line no-await-in-loop -- each round needs what the last one found
        const answers = await Promise.all(
            asked.map(([room, way]) =>
                pool.ask({
                    room,
                    powers,
                    open: ownGates(room),
                    ways: [way],
                    coarse,
                    traps: false,
                }),
            ),
        )
        for (const [i, { standing }] of answers.entries()) {
            const [room = ''] = asked[i] ?? []
            const known = stood.get(room) ?? new Set()
            for (const [col, row] of standing) {
                known.add(`${col},${row}`)
            }
            stood.set(room, known)
        }
        for (const [i, { goals }] of answers.entries()) {
            for (const [goal] of goals) {
                take(asked[i]?.[0] ?? '', goal)
            }
        }
    }
    return soFar()
}

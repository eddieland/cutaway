/**
 * What the rooms promise, checked by playing them (`explore.ts`):
 *
 *     node src/check/prove.ts            the order meant, everything reachable, no way to get stuck, other orders
 *     node src/check/prove.ts --fine     the same, looking twice as closely for ways out of order. Minutes
 *     node src/check/prove.ts --write    the same, kept in `proof.json`. A test fails when the rooms or the moves have
 *                                        changed since then
 *     node src/check/prove.ts --draw     the rooms as text
 */
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { isMainThread } from 'node:worker_threads'

import { ALL_ROOMS, POWER_BIT } from '../play/room.ts'
import { DOORS, ROOMS, START } from '../play/rooms.ts'
import type { PowerName, RoomData } from '../play/rooms.ts'
import { drawAll } from './draw.ts'
import { Pool } from './pool.ts'
import { reachFrom } from './world.ts'
import type { Reach, World } from './world.ts'

export const MEANT: readonly PowerName[] = ['back', 'weight', 'burst']
/** The room everything leads back to. */
const HOME = 's3'

export interface Proof {
    /** What each step of the order meant opens: powers in hand, rooms, beads, the powers one can then take. */
    readonly steps: readonly { with: readonly PowerName[]; rooms: string[]; beads: number; next: PowerName[] }[]
    readonly allRooms: boolean
    readonly allBeads: boolean
    readonly allSconces: boolean
    /** Orders in which the powers can be taken, and whether the end can be reached with less than all. */
    readonly orders: readonly string[]
    readonly endWith: readonly string[]
    /** Places from which there is no way out, and ways in from which there is no way home. */
    readonly traps: readonly string[]
    readonly noWayHome: readonly string[]
}

const powerIn = new Map(
    ALL_ROOMS.flatMap(({ data }) => (data.power === undefined ? [] : [[data.id, data.power.gives] as const])),
)
const bitsOf = (names: readonly PowerName[]): number => names.reduce((bits, name) => bits | POWER_BIT[name], 0)
const nameOf = (names: readonly PowerName[]): string => names.join(' + ') || 'nothing'

/**
 * Says of which rooms and moves a proof speaks, and which search made it. Foes and words are not part of it: the search
 * does not know them.
 */
export async function stamp(): Promise<string> {
    const kept = ROOMS.map(({ name: _name, foes: _foes, hints: _hints, ...room }) => room)
    const files = await Promise.all(
        ['../play/motion', '../play/room', './explore'].map((name) =>
            readFile(new URL(`${name}.ts`, import.meta.url), 'utf8'),
        ),
    )
    const all = [JSON.stringify([kept, DOORS, START]), ...files].join('\n')
    return createHash('sha256').update(all).digest('hex').slice(0, 16)
}

/** Every set of powers one can come to hold, with what is in reach then, and every order they can be taken in. */
async function allOrders(world: World): Promise<{ sets: Map<number, [PowerName[], Reach]>; orders: string[] }> {
    const sets = new Map<number, [PowerName[], Reach]>()
    const orders: string[] = []
    const visit = async (had: PowerName[], before?: Reach): Promise<void> => {
        const bits = bitsOf(had)
        const known = sets.get(bits)
        const reach = known?.[1] ?? (await reachFrom(world, [START.room, 'start'], bits, before))
        if (known === undefined) {
            sets.set(bits, [had, reach])
        }
        const next = [...reach.powers].flatMap((room) => {
            const power = powerIn.get(room)
            return power === undefined || had.includes(power) ? [] : [power]
        })
        if (next.length === 0) {
            orders.push(had.join(', '))
        }
        for (const power of next) {
            // oxlint-disable-next-line no-await-in-loop -- the pool is busy with one set at a time as it is
            await visit([...had, power], reach)
        }
    }
    await visit([])
    return { sets, orders }
}

/** From every way in that was used, with every gate shut again: home, or a power not held yet. */
async function strandedIn(world: World, had: readonly PowerName[], reach: Reach): Promise<string[]> {
    const bits = bitsOf(had)
    const fine = (from: Reach): boolean =>
        from.ways.has(HOME) || [...from.powers].some((room) => !had.includes(powerIn.get(room) ?? 'back'))
    const froms: [string, string][] = [...reach.ways].flatMap(([room, ways]) =>
        [...ways].map((way): [string, string] => [room, way]),
    )
    for (const [room, power] of powerIn) {
        if (had.includes(power)) {
            froms.push([room, 'power'])
        }
    }
    const answers = await Promise.all(froms.map((from) => reachFrom(world, from, bits, undefined, fine)))
    return answers.flatMap((from, i) => (fine(from) ? [] : [`${froms[i]?.join(' ')} with ${nameOf(had)}`]))
}

function count(of: (data: RoomData) => number): number {
    return ALL_ROOMS.reduce((sum, { data }) => sum + of(data), 0)
}

async function trapsIn({ pool, coarse }: World, had: readonly PowerName[], reach: Reach): Promise<string[]> {
    const rooms = [...reach.ways]
    const answers = await Promise.all(
        rooms.map(([room, ways]) =>
            pool.ask({ room, powers: bitsOf(had), open: [...reach.open], ways: [...ways], coarse, traps: true }),
        ),
    )
    return answers.flatMap(({ standing }, i) =>
        standing.map(([col, row]) => `${rooms[i]?.[0]} ${col}, ${row} with ${nameOf(had)}`),
    )
}

export async function prove(coarse: number, closely = true): Promise<Proof> {
    const pool = new Pool()
    try {
        const world: World = { pool, coarse }
        const { sets, orders } = await allOrders(world)
        const steps: Proof['steps'][number][] = []
        for (let i = 0; i <= MEANT.length; i++) {
            const had = MEANT.slice(0, i)
            const [, reach] = sets.get(bitsOf(had)) ?? []
            if (reach !== undefined) {
                const next = [...reach.powers].map((room) => powerIn.get(room)).filter((it) => it !== undefined)
                steps.push({
                    with: had,
                    rooms: [...reach.ways.keys()],
                    beads: reach.beads.size,
                    next: next.filter((it) => !had.includes(it)),
                })
            }
        }
        const full = sets.get(bitsOf(MEANT))?.[1]
        const traps: string[] = []
        const noWayHome: string[] = []
        if (closely) {
            for (const [had, reach] of sets.values()) {
                // oxlint-disable-next-line no-await-in-loop -- as above
                traps.push(...(await trapsIn(world, had, reach)))
                // oxlint-disable-next-line no-await-in-loop -- as above
                noWayHome.push(...(await strandedIn(world, had, reach)))
            }
        }
        return {
            steps,
            allRooms: full?.ways.size === ALL_ROOMS.length,
            allBeads: full?.beads.size === count((data) => data.beads?.length ?? 0),
            allSconces: full?.sconces.size === count((data) => data.sconces?.length ?? 0),
            orders,
            endWith: [...sets.values()].filter(([, reach]) => reach.end).map(([had]) => nameOf(had)),
            traps,
            noWayHome,
        }
    } finally {
        await pool.close()
    }
}

if (isMainThread && import.meta.filename === process.argv[1]) {
    if (process.argv.includes('--draw')) {
        console.log(drawAll())
    } else {
        const from = performance.now()
        const coarse = process.argv.includes('--fine') ? 2 : 4
        const proof = await prove(coarse)
        if (process.argv.includes('--write')) {
            const file = new URL('proof.json', import.meta.url)
            await writeFile(file, `${JSON.stringify({ of: await stamp(), coarse, ...proof }, null, 4)}\n`)
        }
        for (const [i, step] of proof.steps.entries()) {
            const before = new Set(proof.steps[i - 1]?.rooms)
            const fresh = step.rooms.filter((room) => !before.has(room))
            console.log(`With ${nameOf(step.with)}: ${step.rooms.length} rooms (new: ${fresh.join(' ')}),`)
            console.log(`    ${step.beads} beads; can take ${step.next.join(' or ') || 'nothing new'}.`)
        }
        console.log(`All rooms ${proof.allRooms}, all beads ${proof.allBeads}, all sconces ${proof.allSconces}.`)
        console.log(`The end can be reached with: ${proof.endWith.join('; ') || 'nothing'}.`)
        console.log(`Orders found: ${proof.orders.map((order) => `[${order}]`).join(' ')}`)
        console.log(`Places to be stuck in: ${proof.traps.join('; ') || 'none'}.`)
        console.log(`Ways in with no way home: ${proof.noWayHome.join('; ') || 'none'}.`)
        console.log(`${Math.round((performance.now() - from) / 1000)} s`)
    }
}

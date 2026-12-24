/** Plays Let One Go without a picture, to tune it. Run: node tools/let-one-go/src/bot.ts [games] */
import { pathToFileURL } from 'node:url'

import { createRng } from '@cutaway/core'

import { NIGHTS, RULES, Raid } from '../../../apps/lab/src/let-one-go/raid.ts'
import type { Kind, Trail } from '../../../apps/lab/src/let-one-go/raid.ts'

/** What a player does in the morning, before each night but the first. */
export type Plan = (raid: Raid) => void

interface Bundle {
    x: number
    y: number
    strength: number
}

/** Where a trail is `far` from the vault: the first point, walking in, that is nearer than that. */
const crossing = (raid: Raid, trail: Trail, far: number) =>
    trail.points.find((p) => Math.hypot(p.x - raid.vault.x, p.y - raid.vault.y) <= far) ?? trail.points[0]

/** The trails to the vault, put together where they run side by side, the strongest first. */
function bundles(raid: Raid, far: number, near = 42): Bundle[] {
    const found: Bundle[] = []
    for (const trail of raid.trails) {
        const at = trail.goal === 'vault' ? crossing(raid, trail, far) : undefined
        if (at) {
            const same = found.find((b) => Math.hypot(b.x - at.x, b.y - at.y) < near)
            if (same) {
                same.strength += trail.strength
            } else {
                found.push({ x: at.x, y: at.y, strength: trail.strength })
            }
        }
    }
    return found.toSorted((a, b) => b.strength - a.strength)
}

const clear = (raid: Raid, kind: Kind): void => {
    for (const piece of raid.pieces.filter((p) => p.kind === kind)) {
        raid.remove(piece)
    }
}

const round = (raid: Raid, kind: Kind, count: number, far: number, turn = 0): void => {
    clear(raid, kind)
    for (let i = 0; i < count; i++) {
        const a = turn + (i / count) * Math.PI * 2
        raid.place(kind, raid.vault.x + Math.cos(a) * far, raid.vault.y + Math.sin(a) * far, a + Math.PI / 2)
    }
}

const SIDES = 24
const apart = (a: number, b: number): number => {
    const steps = Math.abs(a - b) % SIDES
    return (Math.min(steps, SIDES - steps) / SIDES) * 360
}
/** How well one gun close to the vault holds a direction that many degrees away. */
const holds = (degrees: number): number => (degrees < 40 ? 0.8 : degrees < 80 ? 0.45 : 0)

/** From each side, how many to expect at the vault tonight: what a player reads from the trails and the forecast. */
function expected(raid: Raid): number[] {
    const { x, y } = raid.vault
    const all = RULES.raiders[raid.night] ?? 0
    const follow = all * raid.following
    const sum = raid.trails.reduce((total, trail) => total + trail.strength, 0) || 1
    const sides = Array.from<number>({ length: SIDES }).fill(
        ((all - follow) * (RULES.finders[raid.night] ?? 0)) / SIDES,
    )
    const add = (at: { x: number; y: number }, count: number): void => {
        const side = Math.round((Math.atan2(at.y - y, at.x - x) / (Math.PI * 2)) * SIDES + SIDES) % SIDES
        sides[side] = (sides[side] ?? 0) + count
    }
    for (const trail of raid.trails) {
        const at = crossing(raid, trail, 46)
        const share = (follow * trail.strength) / sum
        if (trail.goal === 'vault' && at) {
            add(at, share)
        } else if (raid.shed) {
            add(raid.shed, share * (RULES.wise[raid.night] ?? 0))
        }
    }
    return sides
}

/** The guns close to the vault, where together they hold the most of what is expected. */
function placeGuns(raid: Raid): void {
    clear(raid, 'gun')
    const sides = expected(raid)
    let best = [0, 8, 16]
    let most = 0
    for (let a = 0; a < SIDES; a++) {
        for (let b = a + 1; b < SIDES; b++) {
            for (let c = b + 1; c < SIDES; c++) {
                let held = 0
                for (const [side, count] of sides.entries()) {
                    const open = [a, b, c].reduce((left, gun) => left * (1 - holds(apart(side, gun))), 1)
                    held += count * (1 - open)
                }
                if (held > most) {
                    most = held
                    best = [a, b, c]
                }
            }
        }
    }
    for (const side of best) {
        const angle = (side / SIDES) * Math.PI * 2
        raid.place('gun', raid.vault.x + Math.cos(angle) * 36, raid.vault.y + Math.sin(angle) * 36)
    }
}

/** The guns where they are needed tonight, and the walls: across the trails, or in a ring. */
function guard(raid: Raid, walls: 'none' | 'across' | 'ring'): void {
    placeGuns(raid)
    const { x, y } = raid.vault
    if (walls === 'ring') {
        round(raid, 'wall', RULES.walls, 42)
    }
    if (walls === 'across') {
        clear(raid, 'wall')
        for (const spot of bundles(raid, 74).slice(0, 3)) {
            const a = Math.atan2(spot.y - y, spot.x - x)
            for (const side of [-1, 1]) {
                const wx = spot.x - Math.sin(a) * side * 25
                const wy = spot.y + Math.cos(a) * side * 25
                raid.place('wall', wx, wy, a + Math.PI / 2)
            }
        }
    }
}

/** The shed on a trail, `far` from the vault, and it stays there. Which trail is the strongest unless told. */
function bait(raid: Raid, far: number, which = 0): void {
    if (!raid.shed) {
        const options = bundles(raid, far)
        const spot = options[Math.min(which, options.length - 1)]
        if (spot) {
            raid.place('shed', spot.x, spot.y)
        }
    }
}

export const PLANS: Readonly<Record<string, Plan>> = {
    'nothing at all': (raid) => {
        clear(raid, 'gun')
    },
    'kill all at the vault: a ring': (raid) => {
        round(raid, 'gun', RULES.guns, 34)
        round(raid, 'wall', RULES.walls, 42)
    },
    'kill all at the vault: guns move to the trails': (raid) => {
        guard(raid, 'ring')
    },
    'bait and channel': (raid) => {
        bait(raid, 112)
        guard(raid, 'ring')
    },
    'bait and channel, no walls': (raid) => {
        bait(raid, 112)
        guard(raid, 'none')
    },
    'bait and channel, walls across the trails': (raid) => {
        bait(raid, 112)
        guard(raid, 'across')
    },
    'bait and channel, by a clumsy hand': (raid) => {
        const hand = createRng(raid.seed * 7 + raid.night)
        const first = !raid.shed
        bait(raid, 112)
        guard(raid, 'none')
        for (const piece of raid.pieces) {
            if (piece.kind === 'gun' || first) {
                raid.move(piece, piece.x + hand.range(-22, 22), piece.y + hand.range(-22, 22))
            }
        }
    },
    'bait on the weakest trail': (raid) => {
        bait(raid, 112, 9)
        guard(raid, 'ring')
    },
    'bait, guns never moved': (raid) => {
        if (raid.pieces.length === 0) {
            bait(raid, 112)
            guard(raid, 'ring')
        }
    },
    'bait beside the vault': (raid) => {
        bait(raid, 60)
        guard(raid, 'ring')
    },
    'bait, and a gun that shoots the thieves': (raid) => {
        bait(raid, 112)
        guard(raid, 'ring')
        const { shed } = raid
        const gun = raid.pieces.findLast((piece) => piece.kind === 'gun')
        if (shed && gun) {
            raid.move(gun, shed.x + 14, shed.y + 14)
        }
    },
}

export function play(seed: number, plan: Plan): Raid {
    const raid = new Raid(seed, 360, 520)
    while (raid.phase !== 'over') {
        if (raid.night > 0) {
            plan(raid)
        }
        raid.startNight()
        while (raid.phase === 'night') {
            raid.step()
        }
    }
    return raid
}

const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length)

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const games = Number(process.argv[2] ?? 100)
    const only = process.argv[3] ?? ''
    for (const [name, plan] of Object.entries(PLANS).filter(([key]) => !only || key === only)) {
        const raids = Array.from({ length: games }, (_, i) => play(i + 1, plan))
        const crates = raids.map((raid) => raid.crates).toSorted((a, b) => a - b)
        const out = crates.filter((left) => left === 0).length
        console.log(`\n${name}`)
        console.log(
            `  crates left: mean ${mean(crates).toFixed(1)}, middle ${crates[games >> 1]}, ` +
                `worst ${crates[0]}, best ${crates.at(-1)}; emptied in ${out} of ${games}`,
        )
        for (let night = 0; night < NIGHTS; night++) {
            const rows = raids.flatMap((raid) => raid.reports[night] ?? [])
            const of = (pick: (row: (typeof rows)[number]) => number) => mean(rows.map((row) => pick(row))).toFixed(1)
            console.log(
                `  night ${night + 1} (${rows.length} games): lost ${of((r) => r.cratesLost)}, ` +
                    `shot ${of((r) => r.shot)}, home from vault ${of((r) => r.vaultHome)}, ` +
                    `from shed ${of((r) => r.baitHome)}, fooled ${of((r) => r.fooled)}, wise ${of((r) => r.wise)}`,
            )
        }
    }
}

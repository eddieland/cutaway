import { createRng } from '@cutaway/core'
import type { Rng } from '@cutaway/core'

export const bays = [0, 1, 2] as const
export type Bay = (typeof bays)[number]
export const hands = ['Mallet', 'Coil', 'Brim', 'Pack', 'Hook', 'Lamp', 'Rung'] as const
export type Hand = (typeof hands)[number]
export interface Position {
    bay: Bay
    offset: number
}
export type Crew = Partial<Record<Hand, Position>>

export interface Play {
    crew: Crew
    driver: Hand
    carrier: Bay
    mate: Hand
    other: Bay
    taut: boolean
    bait: boolean
    slack: boolean
    slipped: boolean
    flooded: boolean
}

export interface Scar {
    bay: Bay
    offset: number
    victim: Hand | undefined
}

export interface Hall {
    cuts: Scar[]
    railGone: boolean
    gap: Bay | undefined
    bridge: boolean
    scrap: boolean
    pins: ('solid' | 'scrap')[]
}

function pick<T>(rng: Rng, items: readonly T[]): T {
    const result = items[rng.int(items.length)]
    if (result === undefined) {
        throw new Error('Empty crew')
    }
    return result
}

export function crowd(play: Play, bay: Bay) {
    return hands.filter((hand) => play.crew[hand]?.bay === bay)
}

export const amount = 7

/** A decision starts when the next crew breaks formation. The game and the players use the same deck. */
export class Fight {
    readonly hall: Hall = { cuts: [], railGone: false, gap: undefined, bridge: false, scrap: false, pins: [] }
    readonly rng: Rng
    visit = 1
    stops = 0
    runs = 0
    fallen: Hand[] = []
    play: Play
    last: Bay | undefined
    before: Bay | undefined
    private loose = false

    constructor(seed: number) {
        this.rng = createRng(seed)
        this.play = this.form()
    }

    get over() {
        return this.hall.pins.length === amount
    }
    get drained() {
        return Math.max(this.stops, this.runs) === amount
    }
    get turn() {
        return this.stops + this.runs
    }

    private form(): Play {
        const { rng, visit, hall, last, before } = this
        const opening = visit === 1 && this.turn === 0
        const alive = hands.filter((h) => !this.fallen.includes(h))
        const workers = alive.filter((h) => h !== 'Lamp')
        // Return to the last cut while the sawdust still marks the edge. After the sweep they can read two.
        const chalk = visit >= 4 && rng.chance(0.4) ? before : last

        const returning = visit >= 2 && chalk !== undefined && rng.chance(last === before ? 0.74 : 0.56)
        const gap = hall.gap
        const bridgeRun = visit >= 3 && gap !== undefined && !hall.bridge && workers.includes('Rung')
        const carrier = opening ? 0 : bridgeRun ? gap : returning ? chalk : pick(rng, bays)
        // A ballast pack holds in the flood. Once the rail goes, Hook needs a stone pier.
        const flooded = visit >= 10 && (this.turn % 3 !== 2 || visit === 14)
        const supporters = workers.filter(
            (h) => h === 'Coil' || (visit >= 3 && h === 'Hook') || (visit >= 5 && h === 'Pack'),
        )
        const pull = !bridgeRun && returning && supporters.length > 0 && (hall.gap !== carrier || hall.bridge)
        const others = bays.filter((b) => b !== carrier)
        const mate = pull
            ? pick(rng, supporters)
            : pick(
                  rng,
                  workers.filter((h) => h !== (bridgeRun ? 'Rung' : 'Mallet')),
              )
        const shore = others.filter((b) => !(hall.railGone && mate === 'Hook' && b === 1))
        const other = pull && flooded && mate === 'Pack' && carrier !== 0 ? 0 : pick(rng, shore)
        const drivers = workers.filter((h) => h !== mate)
        let driver = pick(rng, drivers)
        if (opening) {
            driver = 'Mallet'
        } else if (pull && drivers.includes('Brim')) {
            driver = 'Brim'
        } else if (hall.gap === carrier && drivers.includes('Rung')) {
            driver = 'Rung'
        }
        const bait = visit >= 7 && alive.includes('Lamp')
        const third = pick(
            rng,
            others.filter((b) => b !== other),
        )
        const lanes: [Hand[], Hand[], Hand[]] = [[], [], []]
        lanes[carrier].push(driver)
        lanes[other].push(mate)
        if (bait) {
            lanes[third].push('Lamp')
        }
        for (const h of alive) {
            if (h === driver || h === mate || (bait && h === 'Lamp')) {
                continue
            }
            // A missing tread leaves one foothold until the ladder goes down.
            const free = bays.filter((b) => lanes[b].length < (hall.gap === b && !hall.bridge ? 1 : 3))
            const lane =
                lanes[third].length === 0 || (free.includes(third) && rng.chance(0.34)) ? third : pick(rng, free)
            lanes[lane].push(h)
        }
        // Mallet can lead an exposed charge. Brim takes the dry lip, as close to the
        // chalk as a boot can stand. Leave space for a running start on narrow planks.
        const slipped = pull && this.loose
        const taut = pull && !slipped
        const crew: Crew = {}
        for (const bay of bays) {
            const lane = lanes[bay]
            if ((lane[0] === driver && other > bay) || (lane[0] === mate && carrier > bay)) {
                lane.reverse()
            }
            for (const [i, h] of lane.entries()) {
                const offset = (i - (lane.length - 1) / 2) * 0.28
                const dry = taut && h === driver
                crew[h] = { bay, offset: dry ? Math.sign(other - carrier) * 0.28 : offset }
            }
        }
        const slack = slipped || (!pull && visit >= 5 && (mate === 'Coil' || mate === 'Hook' || (bait && visit >= 9)))
        return { crew, driver, carrier, mate, other, taut, bait, flooded, slack, slipped }
    }

    stopsRun(bay: Bay | undefined) {
        return bay === (this.play.taut ? this.play.other : this.play.carrier)
    }

    pinsGate(bay: Bay | undefined) {
        if (this.hall.pins.length !== amount - 1) {
            return false
        }
        return this.stopsRun(bay) ? this.stops === amount - 1 && this.hall.scrap : this.runs === amount - 1
    }

    /** Contact fixes the scar in deck space. A miss on the clock still lets them through. */
    drop(bay: Bay | undefined) {
        if (Math.max(this.stops, this.runs) >= amount) {
            throw new Error('Visit already over')
        }
        const { play, hall } = this
        if (play.slipped) {
            this.loose = false
        }
        const stopped = this.stopsRun(bay)
        if (stopped) {
            this.stops++
        } else {
            this.runs++
        }
        let victim: Hand | undefined
        if (bay !== undefined) {
            const struck = crowd(play, bay)
            const side = bay === 2 ? -1 : bay === 0 ? 1 : play.other > play.carrier ? 1 : -1
            const offset = side * (0.31 + ((hall.cuts.length * 0.0367) % 0.12))
            if (this.fallen.length < 3 && !play.taut && stopped) {
                victim = play.driver
            } else if (
                this.fallen.length < 3 &&
                bay !== play.carrier &&
                !stopped &&
                (!play.bait || bay === play.other)
            ) {
                victim = struck[0]
            }
            if (victim !== undefined) {
                this.fallen.push(victim)
            }
            if (hall.gap === undefined && hall.cuts.some((c) => c.bay === bay)) {
                hall.gap = bay
            }
            if (this.visit >= 4 && bay !== this.last && bay === 1) {
                hall.railGone = true
            }
            hall.cuts.push({ bay, offset, victim })
            this.before = this.last
            this.last = bay
        }
        if (hall.gap !== undefined && this.visit >= 3 && play.crew.Rung?.bay === hall.gap) {
            hall.bridge = true
        }
        if (this.drained) {
            if (this.runs === amount || hall.scrap) {
                // Forcing a second retreat still matters. A pieced-together pin gives way
                // the next time they try to put the rope under load.
                const scrapPin = this.stops === amount
                hall.pins.push(scrapPin ? 'scrap' : 'solid')
                this.loose = scrapPin
                hall.scrap = false
            } else {
                hall.scrap = true
            }
        }
        return { stopped, victim }
    }

    next() {
        if (this.over) {
            throw new Error('Gate pinned open')
        }
        if (this.drained) {
            this.visit++
            this.stops = 0
            this.runs = 0
            this.fallen = []
        }
        this.play = this.form()
    }
}

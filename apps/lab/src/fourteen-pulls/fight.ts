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
    // A low pass, a ladder and a pull can all leave from the same hand.
    catch?: Hand | undefined
    climb?: Bay | undefined
    water?: Bay | undefined
    brace?: boolean
    pier?: Bay | undefined
    swing?: Bay | undefined
    bandage?: Hand | undefined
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

export interface Memory {
    wash?: Bay | undefined
    sore?: Hand | undefined
}

/** Work out which move will beat the tooth. A flooded route needs weight or a second line. */
export function crossing(p: Play) {
    function reach(hand: Hand, move: 'climb' | 'pass' | 'haul' | 'swing') {
        const bay = p.crew[hand]?.bay
        if (bay === undefined || (p.bait && hand === 'Lamp')) {
            return null
        }
        if (bay !== p.water || p.brace) {
            return { bay, hand, move }
        }
        if (p.pier !== undefined) {
            return { bay: p.pier, hand: 'Hook' as const, move: 'anchor' as const }
        }
        return null
    }
    return (
        (p.swing === undefined ? undefined : reach('Mallet', 'swing')) ??
        (p.climb === undefined ? undefined : reach('Rung', 'climb')) ??
        (p.catch ? reach(p.catch, 'pass') : undefined) ??
        (p.taut ? reach(p.mate, 'haul') : undefined) ?? { bay: p.carrier, hand: p.driver, move: 'carry' as const }
    )
}

type Lanes = [Hand[], Hand[], Hand[]]

function position(lanes: Lanes, driver: Hand, mate: Hand, carrier: Bay, other: Bay, taut: boolean) {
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
    return crew
}

function most<T extends Bay | Hand>(hits: Map<T, number>) {
    let high = 0
    let result: T | undefined
    for (const [key, value] of hits) {
        if (value > high) {
            result = key
            high = value
        }
    }
    return result
}

function hit<T extends Bay | Hand>(hits: Map<T, number>, key: T) {
    hits.set(key, (hits.get(key) ?? 0) + 1)
}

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
    private blows = new Map<Bay, number>()
    private bruises = new Map<Hand, number>()
    memory: Memory = {}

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
        if (visit >= 4) {
            return this.relay()
        }
        const opening = visit === 1 && this.turn === 0
        const alive = hands.filter((h) => !this.fallen.includes(h))
        const workers = alive.filter((h) => h !== 'Lamp')
        const chalk = last

        const rescue = visit === 2 && this.turn < 2
        const returning = visit >= 2 && chalk !== undefined && (rescue || rng.chance(last === before ? 0.74 : 0.56))
        const gap = hall.gap
        const bridgeRun = visit >= 3 && gap !== undefined && !hall.bridge && workers.includes('Rung')
        const carrier = opening ? 0 : bridgeRun ? gap : returning ? chalk : pick(rng, bays)
        const supporters = workers.filter((h) => h === 'Coil' || (visit >= 3 && h === 'Hook'))
        const pull = !bridgeRun && returning && supporters.length > 0
        const others = bays.filter((b) => b !== carrier)
        const mate = pull
            ? pick(rng, supporters)
            : pick(
                  rng,
                  workers.filter((h) => h !== (bridgeRun ? 'Rung' : 'Mallet')),
              )
        const other = pick(rng, others)
        const drivers = workers.filter((h) => h !== mate)
        let driver = pick(rng, drivers)
        if (opening) {
            driver = 'Mallet'
        } else if (pull && drivers.includes('Brim')) {
            driver = 'Brim'
        } else if (hall.gap === carrier && drivers.includes('Rung')) {
            driver = 'Rung'
        }
        const third = pick(
            rng,
            others.filter((b) => b !== other),
        )
        const lanes: Lanes = [[], [], []]
        lanes[carrier].push(driver)
        lanes[other].push(mate)
        for (const h of alive) {
            if (h === driver || h === mate) {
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
        const crew = position(lanes, driver, mate, carrier, other, taut)
        return { crew, driver, carrier, mate, other, taut, bait: false, slack: slipped, slipped }
    }

    // Pair a new trick with older ones on the first and fourth runs of its debut.
    // Fill the lanes around those tools before scattering the remaining crew.
    private relay(): Play {
        const { rng, last, before, hall, visit, memory } = this
        const first = this.turn === 0
        const debut = first || this.turn === 3
        const wet = visit >= 10 ? memory.wash : undefined
        const sore = memory.sore
        const anchor =
            visit >= 12 && wet !== undefined && ((visit === 12 && debut) || rng.chance(sore === 'Hook' ? 0.23 : 0.46))
        const brace =
            !anchor && wet !== undefined && ((visit === 10 && debut) || rng.chance(sore === 'Pack' ? 0.2 : 0.43))
        const swing = visit === 14 && (debut || rng.chance(sore === 'Mallet' ? 0.23 : 0.49))
        const ladder =
            visit >= 8 &&
            ((visit === 8 && debut) || (visit === 9 && first) || rng.chance(sore === 'Rung' ? 0.29 : 0.56))
        const feint =
            visit >= 6 && !anchor && !swing && ((debut && visit === 6) || rng.chance(sore === 'Lamp' ? 0.2 : 0.5))
        const chalk = rng.chance(0.4) ? before : last
        const returning = chalk !== undefined && rng.chance(last === before ? 0.84 : 0.61)
        // Approach from the hammered boards. Rung can take the short way across the missing tread.
        const start = returning ? chalk : memory.wash !== undefined && rng.chance(0.6) ? memory.wash : pick(rng, bays)
        const route = ladder && rng.chance(0.48) ? hall.gap : undefined
        const destination = anchor || brace || (wet !== undefined && rng.chance(0.49)) ? wet : route
        const carrier =
            start === destination
                ? pick(
                      rng,
                      bays.filter((b) => b !== start),
                  )
                : start
        const sides = bays.filter((b) => b !== carrier)
        const far = destination ?? pick(rng, sides)
        const near = pick(
            rng,
            sides.filter((b) => b !== far),
        )

        // A raised lamp can imitate either a receiving hand or the end of Coil's line.
        const pull =
            (carrier === last || carrier === before) &&
            (feint || this.loose || rng.chance(sore === 'Coil' ? 0.42 : 0.75))
        const slipped = pull && this.loose
        const taut = pull && !slipped
        const low =
            (debut && visit === 4) ||
            (visit >= 10 && !ladder) ||
            (feint && !taut && !brace) ||
            (!ladder && rng.chance(sore === 'Brim' || sore === 'Hook' ? 0.7 : 0.85)) ||
            (ladder && !anchor && !swing && rng.chance(0.43))
        const fakePass = feint && low && !brace && (!taut || rng.chance(0.21))
        const other = ladder || (low && !fakePass) ? near : far
        const landing = ladder || fakePass ? near : far
        const mate = feint && !fakePass && taut ? 'Lamp' : 'Coil'
        const bait = fakePass || mate === 'Lamp'
        const driver = low || swing ? 'Brim' : 'Mallet'
        const catcher = fakePass ? 'Lamp' : 'Hook'
        const pier = anchor
            ? pick(
                  rng,
                  ([0, 2] as const).filter((b) => b !== wet),
              )
            : undefined
        const lanes: Lanes = [[], [], []]
        const free = new Set<Hand>(hands)
        function set(hand: Hand, bay: Bay) {
            lanes[bay].push(hand)
            free.delete(hand)
        }
        set(driver, carrier)
        set(mate, other)
        if (ladder) {
            set('Rung', far)
        }
        if (pier !== undefined) {
            set('Hook', pier)
        } else if (brace) {
            set('Pack', wet)
        }
        const hammer = lanes[near].length >= 2 || (swing && wet === carrier && !debut) ? carrier : near
        if (swing) {
            set('Mallet', hammer)
        }
        const receiver = low ? (pier === undefined ? catcher : 'Pack') : undefined
        if (receiver) {
            set(receiver, landing)
        }
        // Give the receivers room to stretch. Everyone else crowds the thrower and the spare line.
        const space = ladder || (low && !fakePass) || taut ? far : carrier
        // The hand that took the most blows comes back wrapped, keeping off the hammered planks.
        for (const h of free) {
            const room = bays.filter((b) => lanes[b].length < 3)
            const empty = room.find((b) => lanes[b].length === 0)
            const safe = room.filter((b) => b !== memory.wash)
            const options = h === memory.sore && safe.length > 0 ? safe : room
            const thin = options.filter((b) => lanes[b].length < 2)
            const away = options.filter((b) => b !== space)
            const roomier = thin.length > 0 && rng.chance(0.82) ? thin : options
            set(h, empty ?? pick(rng, away.length > 0 && lanes[space].length >= 2 && rng.chance(0.5) ? away : roomier))
        }
        const crew = position(lanes, driver, mate, carrier, other, false)
        // Keep the hook itself against the pier, clear of the thrower's hands.
        if (pier !== undefined && crew.Hook) {
            for (const h of lanes[pier]) {
                const pos = crew[h]
                if (pos && (pier === 0 ? pos.offset < crew.Hook.offset : pos.offset > crew.Hook.offset)) {
                    const saved = pos.offset
                    pos.offset = crew.Hook.offset
                    crew.Hook.offset = saved
                }
            }
        }
        return {
            crew,
            driver,
            mate,
            carrier,
            other,
            bait,
            slipped,
            taut,
            slack: !taut,
            catch: receiver,
            climb: ladder ? far : undefined,
            swing: swing ? hammer : undefined,
            water: wet,
            pier,
            brace,
            bandage: memory.sore,
        }
    }

    stopsRun(bay: Bay | undefined) {
        return bay === crossing(this.play).bay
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
            hit(this.blows, bay)
            for (const hand of struck) {
                hit(this.bruises, hand)
            }
            // Once they learn to slide they roll clear, even if the wedge is lost.
            const exposed = this.visit < 4 && this.fallen.length < 3
            if (exposed && !play.taut && stopped) {
                victim = play.driver
            } else if (exposed && bay !== play.carrier && !stopped) {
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
            this.memory = { wash: most(this.blows), sore: most(this.bruises) }
            this.blows.clear()
            this.bruises.clear()
            this.visit++
            this.stops = 0
            this.runs = 0
            this.fallen = []
        }
        this.play = this.form()
    }
}

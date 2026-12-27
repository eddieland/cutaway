import { clamp, dice } from '../mesh.ts'

export const arms = {
    Blade: { name: 'Reed knife', speed: 3, reach: 1, low: 3, spread: 5, beats: 'Bow' },
    Bow: { name: 'Rook bow', speed: 4, reach: 5, low: 4, spread: 6, beats: 'Spark' },
    Spark: { name: 'Kiln rod', speed: 5, reach: 3, low: 5, spread: 8, beats: 'Blade' },
    Peck: { name: 'Twin beak', speed: 4, reach: 1, low: 1, spread: 3, beats: '' },
    Claw: { name: 'Latch claw', speed: 4, reach: 1, low: 3, spread: 4, beats: '' },
    Crush: { name: 'Lock slam', speed: 2, reach: 1, low: 14, spread: 7, beats: '' },
    Hoof: { name: 'Stone hoof', speed: 6, reach: 1, low: 9, spread: 9, beats: '' },
} as const
export type Style = 'Blade' | 'Bow' | 'Spark'
export const styles: Style[] = ['Blade', 'Bow', 'Spark']
export type Build = 'Pure' | 'Half' | 'Round'
export type Order = 'wait' | 'eat' | 'answer' | 'back' | 'close' | 'flare' | Style
export type Stance = 'Practice' | 'Guard'
export const builds = {
    Pure: { skill: 30, defense: 0, bells: 2, other: 0 },
    Half: { skill: 25, defense: 10, bells: 1, other: 0 },
    Round: { skill: 18, defense: 20, bells: 0, other: 18 },
}
export const rivals = {
    mudPie: { style: 'Bow', build: 'Round', smart: false, role: 'Clicker' },
    MrsKnife: { style: 'Blade', build: 'Round', smart: true, role: 'Timer' },
    SirSock: { style: 'Blade', build: 'Pure', smart: true, role: 'Blade pure' },
    teaTax: { style: 'Bow', build: 'Pure', smart: true, role: 'Bow pure' },
    oldMoss: { style: 'Spark', build: 'Pure', smart: true, role: 'Spark pure' },
    'Malt rook': { style: 'Peck', build: 'Round', smart: false, role: 'Twin pecks' },
    'Kiln ram': { style: 'Hoof', build: 'Round', smart: false, role: 'Stomp' },
    'Fen latch': { style: 'Claw', build: 'Round', smart: false, role: 'Shell' },
    'Prize bout': { style: 'Hoof', build: 'Round', smart: false, role: 'Contested' },
} as const
export type Rival = keyof typeof rivals

export function edge(a: keyof typeof arms, b: keyof typeof arms) {
    return arms[a].beats === b ? 1 : arms[b].beats === a ? -1 : 0
}
// Road opponents can change striking distance and weight between windups.
export interface Stroke {
    reach: number
    low: number
    spread: number
    speed: number
    minimum?: number
    blindSpot?: number
    planted?: boolean
    sure?: boolean
    // A bucket wheel settles its own contacts after both orders and swings.
    ratchet?: boolean
    // A running blow crosses the lane until it meets a bank or a boot.
    bank?: number
}
export const readyRolls = 2
export const rollHealth = 8
export const flareCharge = 3
const flareBonus = 5
export const health = (build: Build) => 30 + builds[build].defense / 2

export function maxDamage(a: Fighter) {
    return baseDamage(a) + stroke(a).spread - 1 + (a.armed ? flareBonus : 0)
}
export function baseDamage(a: Fighter) {
    return stroke(a).low + Math.floor(skill(a) / 10)
}
export function fighter(home: keyof typeof arms, build: Build, tile: number) {
    const beast = arms[home].beats === ''
    const stats = builds[build]
    const max = home === 'Peck' ? 23 : home === 'Claw' ? 44 : beast ? 55 : health(build)
    return {
        home,
        beast,
        stroke: undefined as Stroke | undefined,
        level: stats.skill,
        second: false,
        openUntil: 0,
        build,
        weapon: home,
        tile,
        max,
        hp: max,
        defense: home === 'Peck' ? 0 : beast ? 6 : stats.defense,
        due: home === 'Peck' ? 3 : home === 'Claw' ? 4 : beast ? 5 : 2,
        bells: stats.bells,
        muted: false,
        chase: false,
        food: beast ? 0 : readyRolls,
        charge: 0,
        armed: false,
        stance: 'Practice' as Stance,
        practice: { Blade: 0, Bow: 0, Spark: 0, Defense: 0 },
        used: { Blade: 0, Bow: 0, Spark: 0, Hoof: 0, Peck: 0, Claw: 0, Crush: 0 },
        hits: 0,
    }
}
export type Fighter = ReturnType<typeof fighter>

export function skill(a: Fighter) {
    if (a.beast) {
        return a.home === 'Peck' ? 10 : 30
    }
    return a.weapon === a.home ? a.level : builds[a.build].other
}
export function accuracy(a: Fighter, b: Fighter) {
    return clamp(
        0.69 + 0.004 * (skill(a) - b.defense) + 0.115 * edge(a.weapon, b.weapon) + (a.armed ? 0.12 : 0),
        0.25,
        0.96,
    )
}
export function distance(a: Fighter, b: Fighter) {
    return Math.abs(a.tile - b.tile)
}
export function stroke(a: Fighter): Stroke {
    return a.stroke ?? arms[a.weapon]
}
export function until(a: Fighter, b: Fighter, beat: number) {
    return Math.max(1, a.due - beat, distance(a, b) - stroke(a).reach)
}
export function counter(weapon: keyof typeof arms): Style {
    return weapon === 'Blade' ? 'Spark' : weapon === 'Spark' ? 'Bow' : 'Blade'
}
export function timer(a: Fighter, b: Fighter, beat: number): Order {
    const incoming = until(b, a, beat) === 1
    const ready = until(a, b, beat) === 1
    if (a.food && a.hp <= a.max - rollHealth && (a.hp <= 13 || (!ready && !incoming))) {
        return 'eat'
    }
    if (ready && a.chase && a.weapon === 'Blade') {
        return 'close'
    }
    if (incoming && !a.muted && a.bells && a.weapon === a.home && distance(a, b) <= stroke(a).reach + 1) {
        return 'answer'
    }
    if (!a.armed && a.charge === flareCharge) {
        return 'flare'
    }
    if (a.build === 'Round' && !b.beast && edge(a.weapon, b.weapon) !== 1 && (ready || incoming)) {
        return counter(b.weapon)
    }
    if (incoming && b.weapon === 'Hoof' && a.tile > 0 && !ready) {
        return 'back'
    }
    return 'wait'
}

export function spendRoll(a: Fighter, beat: number) {
    a.food--
    a.hp = Math.min(a.max, a.hp + rollHealth)
    a.due = Math.max(beat, a.due) + 1
}

function prepare(a: Fighter, order: Order, beat: number) {
    if (order === 'eat' && a.food && a.hp < a.max) {
        spendRoll(a, beat)
    } else if (order === 'flare' && a.charge === flareCharge) {
        a.armed = true
    } else if (order === 'Blade' || order === 'Spark' || order === 'Bow') {
        a.weapon = order
    }
}
function movement(a: Fighter, b: Fighter, gap: number, order: Order) {
    if (order === 'back') {
        return -1
    }
    if (order === 'close') {
        return 1
    }
    // Explicit steps still work when planted or standing in a safe gap.
    if (a.stroke?.planted || gap === b.stroke?.blindSpot) return 0
    return gap > stroke(a).reach ? 1 : 0
}
export type Contact = 'Parry' | 'Dodge' | 'Clang' | 'Hit' | 'Short' | 'Hush' | ''
function swing(a: Fighter, b: Fighter, beat: number, order: Order, gap: number) {
    const ready = a.due <= beat
    const reach = stroke(a).reach
    const ringing = order === 'answer' && a.bells > 0 && !a.muted && a.weapon === a.home
    if (ringing) {
        a.bells--
        a.muted = true
    }
    const span = distance(a, b)
    const bank = a.stroke?.bank
    const blocked = bank !== undefined && b.tile < bank && bank <= a.tile
    const inside = !blocked && span <= reach && span >= (a.stroke?.minimum ?? 0) && span !== a.stroke?.blindSpot
    const attempt = ready && (gap <= reach || inside || Boolean(a.stroke))
    return { attempt, ringing, inside, first: false, flare: false, damage: 0, contact: '' as Contact }
}
export type Blow = ReturnType<typeof swing>
function strike(a: Fighter, b: Fighter, beat: number, own: Blow, other: Blow, hit: number, weight: number) {
    const spec = stroke(a)
    if (own.ringing && !own.first) {
        own.contact = 'Hush'
    }
    if (!own.first && !own.attempt) {
        return
    }
    a.due = own.first ? Math.max(beat + 1, a.due) : beat + spec.speed
    a.chase = !own.inside
    if (!own.ringing) {
        a.muted = false
    }
    a.used[a.weapon]++
    own.flare = a.armed
    // Resolve the current stroke before the latch changes from Claw to Crush or back.
    const low = baseDamage(a)
    const chance = accuracy(a, b)
    if (a.weapon === 'Peck') {
        a.due = beat + (a.second ? 4 : 1)
        a.second = !a.second
    } else if (a.weapon === 'Claw') {
        // The little pincer uncovers the hinge. A bell wedges it open through the recovery.
        a.openUntil = beat + (other.first ? 5 : 2)
        a.due = beat + 2
        a.weapon = 'Crush'
    } else if (a.weapon === 'Crush') {
        a.weapon = 'Claw'
        a.due = beat + 4
    } else if (!a.beast) {
        a.charge = a.armed ? 0 : Math.min(flareCharge, a.charge + 1)
        a.armed = false
    }
    const exposed = b.home === 'Hoof' && beat <= b.openUntil
    if (!own.inside) {
        own.contact = 'Short'
    } else if (a.stroke?.ratchet || b.stroke?.ratchet) {
        own.contact = 'Clang'
    } else if (b.home === 'Claw' && beat > b.openUntil && !other.attempt && !own.flare) {
        own.contact = 'Clang'
    } else if (!spec.sure && !exposed && !other.first && hit >= chance) {
        own.contact = b.weapon === 'Blade' ? 'Parry' : b.defense > 0 ? 'Clang' : 'Dodge'
    } else {
        own.contact = 'Hit'
        own.damage = low + Math.floor(weight * spec.spread) + (own.flare ? flareBonus : 0) + (exposed ? 5 : 0)
        a.hits++
        if (a.stance === 'Guard' && a.build === 'Round') {
            a.practice.Defense++
        } else if (
            (a.weapon === 'Blade' || a.weapon === 'Bow' || a.weapon === 'Spark') &&
            (a.build === 'Round' || a.weapon === a.home)
        ) {
            a.practice[a.weapon]++
        }
    }
}
// Both the preview and the resolver use these orders. Only resolution advances the dice.
function declare(left: Fighter, right: Fighter, one: Order, two: Order, beat: number, yielded: boolean) {
    prepare(left, one, beat)
    prepare(right, two, beat)
    const gap = distance(left, right)
    const l = movement(left, right, gap, one)
    const r = movement(right, left, gap, two)
    // A pursuing boot can take a stone vacated on the very same tick.
    const concede = gap === 2 && l === 1 && r === 1 && yielded
    left.tile = clamp(left.tile + (concede ? 0 : l), 0, Math.min(6, right.tile - 1 + Number(r < 0)))
    right.tile = clamp(right.tile - r, left.tile + 1, 7)

    // Contact is after both steps, also in the forecast. Standing ON the bank is too close.
    const bank = right.stroke?.bank
    if (bank !== undefined && right.due === beat) {
        right.tile = Math.min(right.tile, Math.max(left.tile + 1, bank))
    }
    const a = swing(left, right, beat, one, gap)
    const b = swing(right, left, beat, two, gap)
    a.first = a.ringing && a.inside && b.attempt && b.inside
    b.first = b.ringing && b.inside && a.attempt && a.inside
    return { a, b, yielded: l < 0, left, right }
}
export function bout(style: Style, build: Build, name: Rival, seed: number) {
    const foe = rivals[name]
    const left = fighter(style, build, 2)
    const right = fighter(foe.style, foe.build, 5)
    // A second archer at the rail races for the same prize. Separate rolls preserve the solo fight's dice.
    const guest = name === 'Prize bout' ? fighter('Bow', 'Round', 3) : undefined
    return exchange(left, right, seed, guest)
}
export function exchange(left: Fighter, right: Fighter, seed: number, guest?: Fighter) {
    // Four draws per tick, even on quiet ticks. A changed order cannot shift the opponent's dice.
    const random = dice(seed)
    const outsider = dice(seed ^ 0x71dc)
    let points = 0
    let beat = 0
    let yielded = false
    function step(one: Order, two: Order) {
        beat++
        const intent = declare(left, right, one, two, beat, yielded)
        const { a, b } = intent
        yielded = intent.yielded
        const lh = random()
        const lw = random()
        const rh = random()
        const rw = random()
        if (!b.first || a.first) {
            strike(left, right, beat, a, b, lh, lw)
        }
        if (!a.first || b.first || a.damage < right.hp) {
            strike(right, left, beat, b, a, rh, rw)
        }
        if (b.first && !a.first && b.damage < left.hp) {
            strike(left, right, beat, a, b, lh, lw)
        }
        left.hp = Math.max(0, left.hp - b.damage)
        right.hp = Math.max(0, right.hp - a.damage)
        let shot: Blow | undefined
        if (guest && guest.due <= beat && right.hp) {
            shot = swing(guest, right, beat, 'wait', 1)
            strike(guest, right, beat, shot, { ...b, first: false }, outsider(), outsider())
            points += Math.min(shot.damage, right.hp)
            right.hp = Math.max(0, right.hp - shot.damage)
        }
        return { a, b, beat, tick: beat, shot }
    }
    return {
        left,
        right,
        guest,
        get points() {
            return points
        },
        step,
        preview(one: Order, two: Order) {
            return declare({ ...left }, { ...right }, one, two, beat + 1, yielded)
        },
        get tick() {
            return beat
        },
        get beat() {
            return beat
        },
    }
}
export type Bout = ReturnType<typeof bout>

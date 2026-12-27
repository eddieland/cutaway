import type { Hands, Style } from './surfer.ts'

/** The seven, from the first try to the one that is not from here. */
export type PersonId = 'pip' | 'moss' | 'dozer' | 'juno' | 'vex' | 'sable' | 'alien'

/** What a person is good at, each from 0 (never held a mouse) to 1 (as good as people get). */
export type Gifts = Record<'eyes' | 'aim' | 'turn' | 'keys' | 'line' | 'plan' | 'calm', number>

export interface Person {
    id: PersonId
    name: string
    /** Said on the board. */
    about: string
    /** On the first day. */
    start: Gifts
    /** The most they will ever have. Practice comes closer to it, always slower, and never gets there. */
    talent: Gifts
    /** Runs of practice until half of the way from one to the other. Who has little to find finds it soon. */
    halfway: number
    /** How much of a run on one course helps on another. */
    carry: number
    /** Runs they practice in a day, and for each run the player makes. */
    perDay: number
    perRun: number
    style: Style
    /** 0 to 1: the things a first-timer does. They fade with practice, down to `habitLeft` of what they were. */
    habit: number
    habitLeft: number
}

const gifts = (all: number, but: Partial<Gifts> = {}): Gifts => ({
    eyes: all,
    aim: all,
    turn: all,
    keys: all,
    line: all,
    plan: all,
    calm: all,
    ...but,
})

export const PEOPLE: readonly Person[] = [
    {
        id: 'pip',
        name: 'Pip',
        about: 'First time. Holds forward, stares at the ramp, lets go when it gets fast.',
        start: gifts(0.12),
        talent: gifts(0.5, { calm: 0.3 }),
        halfway: 25,
        carry: 0.2,
        perDay: 2,
        perRun: 0.5,
        style: { ride: 0, overturn: 1.1, greed: 0.3 },
        habit: 1,
        habitLeft: 0.05,
    },
    {
        id: 'moss',
        name: 'Moss',
        about: 'Slow to learn, and nowhere near done learning. Rides high, to be safe.',
        start: gifts(0.22, { calm: 0.7 }),
        talent: gifts(0.97),
        halfway: 90,
        carry: 0.5,
        perDay: 5,
        perRun: 1,
        style: { ride: 24, overturn: 0.95, greed: 0.8 },
        habit: 0.35,
        habitLeft: 0,
    },
    {
        id: 'dozer',
        name: 'Dozer',
        about: 'Yanks the view around and saves it late. As good now as ever.',
        start: gifts(0.38, { turn: 0.75, aim: 0.36 }),
        talent: gifts(0.62, { turn: 0.85, aim: 0.55 }),
        halfway: 8,
        carry: 0.2,
        perDay: 2,
        perRun: 0.5,
        style: { ride: -8, overturn: 1.12, greed: 0.6 },
        habit: 0.1,
        habitLeft: 0.6,
    },
    {
        id: 'juno',
        name: 'Juno',
        about: 'Sees the whole course ahead. The fingers come late, and are catching up.',
        start: gifts(0.32, { plan: 0.7, keys: 0.12 }),
        talent: gifts(0.94, { plan: 1, keys: 0.7 }),
        halfway: 70,
        carry: 0.45,
        perDay: 3,
        perRun: 0.8,
        style: { ride: 6, overturn: 1, greed: 0.6 },
        habit: 0,
        habitLeft: 0,
    },
    {
        id: 'vex',
        name: 'Vex',
        about: 'Takes the greedy line. Shakes when a record is on.',
        start: gifts(0.6, { calm: 0.05 }),
        talent: gifts(0.9, { calm: 0.25 }),
        halfway: 40,
        carry: 0.35,
        perDay: 4,
        perRun: 1,
        style: { ride: -6, overturn: 1, greed: 1.7 },
        habit: 0,
        habitLeft: 0,
    },
    {
        id: 'sable',
        name: 'Sable',
        about: 'The same clean run, again and again, a hair faster each week.',
        start: gifts(0.8, { calm: 0.9 }),
        talent: gifts(0.98),
        halfway: 60,
        carry: 0.5,
        perDay: 4,
        perRun: 1,
        style: { ride: 0, overturn: 1, greed: 1.15 },
        habit: 0,
        habitLeft: 0,
    },
    {
        id: 'alien',
        name: 'Alien',
        about: 'Same keys, same physics. Works the whole run out before the first step.',
        start: gifts(1),
        talent: gifts(1),
        halfway: 10,
        carry: 0,
        perDay: 1,
        perRun: 0.5,
        style: { ride: 0, overturn: 1, greed: 1 },
        habit: 0,
        habitLeft: 0,
    },
]

/** From a hand that never held a mouse to the best there is: a gift moves each number by equal shares. */
const between = (worst: number, best: number, gift: number): number => worst * (best / worst) ** gift

export const handsFrom = (g: Gifts): Hands => ({
    reactionMs: between(420, 165, g.eyes),
    wobbleDeg: between(8, 0.6, g.aim),
    turnDegPerS: between(110, 650, g.turn),
    keyDelayMs: between(380, 20, g.keys),
    lineUnits: between(75, 6, g.line),
    planS: between(0.14, 0.42, g.plan),
    runUp: Math.min(g.keys, g.aim),
    recoverS: between(4, 0.4, g.calm),
    nerves: between(2.4, 0.04, g.calm),
})

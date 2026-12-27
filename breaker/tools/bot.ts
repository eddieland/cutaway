/**
 * Riders without eyes: they show what the wave asks for, and how hard it is. Run: npm run bot, npm run bot -- crowd, or
 * npm run bot -- tilt.
 */
import { createRider, dropFirst, dropIn, stepRider } from '../src/core/rider.ts'
import type { Hands, Rider } from '../src/core/rider.ts'
import { eyesAhead, steerToward } from '../src/core/steady.ts'
import { DROPS, GAPS } from '../src/core/wave.ts'
import { CARVER, CLUMSY, HOLDS, STEADY, rideByMouse, rideByTilt } from './phone.ts'

export type Mind = (rider: Rider, hands: Hands, i: number) => void

export const MINDS: Readonly<Record<string, Mind>> = {
    'does nothing': (_, hands) => {
        hands.side = 0
    },
    'holds the key, never looks': (_, hands) => {
        hands.side = 1
        hands.yaw = 0
    },
    'holds the key, looks where it goes': (rider, hands) => {
        hands.side = 1
        hands.yaw = eyesAhead(rider)
    },
    'keeps to the middle': (rider, hands) => {
        steerToward(rider, hands, 0.62, 0.8)
    },
    'climbs before the gaps': (rider, hands) => {
        const gap = GAPS.find(([x]) => x > rider.x - 10)?.[0] ?? 9e9
        const near = gap - rider.x
        steerToward(rider, hands, near < 170 ? (near < 95 ? 1.3 : 0.35) : 0.62, near < 95 ? 1.4 : 1)
    },
    'clumsy: late eyes, lets go now and then': (rider, hands, i) => {
        // Eyes that lag and wander, and a hand that comes off the key for a third of a second every few seconds.
        const wander = Math.sin(i / 97) * 0.16 + Math.sin(i / 41 + 2) * 0.1
        hands.yaw += (eyesAhead(rider) + wander + (0.6 - rider.up) * 0.3 - hands.yaw) * 0.025
        hands.side = i % 560 < 40 ? 0 : 1
    },
    pumps: (rider, hands) => {
        const gap = GAPS.find(([x]) => x > rider.x - 10)?.[0] ?? 9e9
        const near = gap - rider.x
        const swing = Math.sin(rider.x / 38) > 0 ? 0.8 : 0.3
        steerToward(rider, hands, near < 170 ? (near < 95 ? 1.3 : 0.35) : swing, 1.3)
    },
}

export interface Ride {
    readonly timeS: number
    readonly falls: readonly string[]
    readonly home: boolean
}

/** The same mind with eyes that wander a little, differently for each person. */
export function nearly(mind: Mind, person: number): Mind {
    return (rider, hands, i) => {
        mind(rider, hands, i)
        hands.yaw += Math.sin(i / 53 + person * 1.7) * 0.05 + Math.sin(i / 131 + person * 2.9) * 0.05
    }
}

export function ride(mind: Mind, note?: (rider: Rider, i: number) => void): Ride {
    const rider = createRider()
    dropFirst(rider)
    const hands: Hands = { side: 0, ahead: 0, yaw: 0 }
    const falls: string[] = []
    for (let i = 0; i < 240 * 120 && rider.state !== 'home' && falls.length < 12; i++) {
        mind(rider, hands, i)
        stepRider(rider, hands)
        note?.(rider, i)
        if (rider.state === 'swallowed' || rider.state === 'lost') {
            falls.push(`${rider.state} at ${Math.round(rider.x)}`)
            dropIn(rider, DROPS.findLast((x) => x <= rider.x) ?? 0)
        }
    }
    return { timeS: rider.timeS, falls, home: rider.state === 'home' }
}

/** Many slightly different people of each skill: how many get home, how many without a fall, and how often they fall. */
function crowd(people: number): void {
    for (const [name, mind] of Object.entries(MINDS)) {
        // Clumsy eyes lag behind themselves, so a wobble added to them would pile up: these people differ in when.
        const lags = name.startsWith('clumsy')
        const rides = Array.from({ length: people }, (_, person) => {
            const own = lags ? mind : nearly(mind, person)
            return ride((rider, hands, i) => {
                own(rider, hands, lags ? i + person * 37 : i)
            })
        })
        say(name, rides)
    }
}

function say(name: string, rides: readonly Ride[]): void {
    const home = rides.filter((each) => each.home)
    const clean = home.filter((each) => each.falls.length === 0).length
    const falls = home.reduce((sum, each) => sum + each.falls.length, 0) / Math.max(1, home.length)
    const times = home.map((each) => each.timeS)
    const span = `${Math.min(...times).toFixed(1)} to ${Math.max(...times).toFixed(1)} s`
    const how = home.length === 0 ? '' : `, ${clean} without a fall, ${falls.toFixed(1)} falls a ride, ${span}`
    console.log(`${name}: ${home.length} of ${rides.length} home${how}`)
}

/** The same late and shaky hands on a mouse and on a phone, every way to hold one, and phones that nobody moves. */
function tilts(people: number): void {
    const each = (by: (person: number) => Ride): Ride[] => Array.from({ length: people }, (_, person) => by(person))
    const hands = { steady: STEADY, 'carves up and down': CARVER, clumsy: CLUMSY }
    const sitting = HOLDS['sitting, sideways'] ?? { pitch: 50 }
    for (const [name, hand] of Object.entries(hands)) {
        const mouse = each((person) => rideByMouse(hand, person))
        const tilt = each((person) => rideByTilt(hand, sitting, person))
        say(`${name}, with a mouse`, mouse)
        say(`${name}, by tilt`, tilt)
    }
    for (const [name, hold] of Object.entries(HOLDS)) {
        const rides = each((person) => rideByTilt(CLUMSY, hold, person))
        say(`clumsy, by tilt, ${name}`, rides)
    }
    for (const deg of [0, 3, 4, 5, 6, 8, 10, 14, 25]) {
        say(`by tilt, held at ${deg} degrees and never moved`, [rideByTilt(deg, sitting)])
    }
}

if (process.argv[1]?.endsWith('bot.ts') === true) {
    const only = process.argv[2]
    if (only === 'crowd') {
        crowd(24)
    } else if (only === 'tilt') {
        tilts(24)
    }
    for (const [name, mind] of Object.entries(MINDS)) {
        if (only === undefined) {
            const { timeS, falls, home } = ride(mind)
            console.log(`${home ? 'home' : 'LOST'} ${timeS.toFixed(1)} s  ${name}  ${falls.join(', ')}`)
        } else if (only !== 'crowd' && only !== 'tilt' && name.includes(only)) {
            ride(mind, (r, i) => {
                if (i % 30 === 0 && i < 120 * Number(process.argv[3] ?? 30)) {
                    console.log(
                        (i / 120).toFixed(2),
                        `x ${r.x.toFixed(0)} y ${r.y.toFixed(1)} z ${r.z.toFixed(1)} up ${r.up.toFixed(2)}`,
                        `v ${Math.hypot(r.vx, r.vy, r.vz).toFixed(1)}`,
                        `(${[r.vx, r.vy, r.vz].map((v) => v.toFixed(0)).join(',')})`,
                        `c ${r.contact.toFixed(1)} ahead ${(r.x - r.breakX).toFixed(0)} ${r.state}`,
                    )
                }
            })
        }
    }
}

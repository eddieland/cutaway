/** Riders without eyes: they show what the wave asks for, and how hard it is. Run: node tools/breaker/src/bot.ts */
import { createRider, dropFirst, dropIn, stepRider } from '../../../apps/lab/src/breaker/rider.ts'
import type { Hands, Rider } from '../../../apps/lab/src/breaker/rider.ts'
import { eyesAhead, steerToward } from '../../../apps/lab/src/breaker/steady.ts'
import { DROPS } from '../../../apps/lab/src/breaker/wave.ts'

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
        const gap = [1205, 2450, 2785].find((x) => x > rider.x - 10) ?? 9e9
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
        const gap = [1205, 2450, 2785].find((x) => x > rider.x - 10) ?? 9e9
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

if (process.argv[1]?.endsWith('bot.ts') === true) {
    const only = process.argv[2]
    for (const [name, mind] of Object.entries(MINDS)) {
        if (only === undefined) {
            const { timeS, falls, home } = ride(mind)
            console.log(`${home ? 'home' : 'LOST'} ${timeS.toFixed(1)} s  ${name}  ${falls.join(', ')}`)
        } else if (name.includes(only)) {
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

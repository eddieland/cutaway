import { measure, nellBody } from '../bodies.ts'
import { beatSec } from '../clock.ts'
import type { Town } from '../life.ts'
import { lampPose } from '../motion.ts'
import { clamp } from '../mesh.ts'
import type { Land } from '../land.ts'
import { braid, logs, truffle, wick } from './cargo.ts'
import { evening, keeper } from './lodge.ts'
import type { Lodgings } from './lodge.ts'
import { floor, foot } from './places.ts'

export const needs = [
    { name: 'Nell', budget: 14, line: 'I’ve oil for the night carts, but no wick. Will you cut me one on the roof?' },
    { name: 'Pell', budget: 6, line: 'Two more mouths up at the lodge tonight. Can you spare two logs for my oven?' },
] as const

// Show exactly the exchange the person will accept. A longer burn earns the rest of Nell’s purse.
const timber = { item: logs, amount: 2, price: 6, label: 'two logs' }
const plain = { item: wick, amount: 1, price: 9, label: 'wick' }
const twisted = { item: braid, amount: 1, price: 14, label: 'braid' }

export function offer(buyer: number, bag: number[]) {
    const bid = buyer === 1 ? timber : bag[braid] ? twisted : plain
    return (bag[bid.item] ?? 0) >= bid.amount ? bid : undefined
}

export function neighbors(state: Town['state'], land: Land) {
    const { hero } = state
    for (const [i, need] of needs.entries()) {
        const person = state.people[i]
        if (person) {
            person.target.name = need.name
            person.coat = i ? 0xa84328 : 0xffac24
            if (i === 0) {
                person.style = person.hat = 1
                person.body = nellBody
                person.pants = 0x11685f
                person.hair = 0x803618
                person.target.h = 2.41
                person.target.w = 0.45
            }
        }
    }
    const mira = state.people[keeper]
    if (mira) {
        mira.style = 4
        mira.body = measure(keeper + 1, 4)
        mira.coat = 0x208174
        mira.pants = 0x155052
        mira.hair = 0x612a17
        mira.target.name = 'Mira'
        mira.target.note = 'Keeper of the west lodge.'
    }
    for (const i of [keeper + 1, keeper + 2]) {
        const guest = state.people[i]
        if (!guest) continue
        guest.style = i === keeper + 1 ? 0 : 6
        guest.body = measure(i + 1, guest.style)
        guest.coat = i === keeper + 1 ? 0xe3912b : 0x406fc7
    }
    return (data: { open: boolean; roof: boolean; filled: boolean[]; inn: Lodgings }, lit: number, calling: boolean, opening: number, tending: boolean) => {
        const time = state.time
        const nell = state.people[0]
        const pell = state.people[1]
        if (nell) {
            nell.line = data.open ? data.filled[0] ? 'mind the flame' : 'any wick up there?' : 'no lamp out west'
            // Lift the lamp by its bail, rub the glass twice, put it back on the cloth.
            const lift = clamp(0.45 - 0.76 * Math.cos(time * 1.56))
            nell.load = lampPose
            nell.left = data.filled[0] ? 0 : 0.325 * lift * lift * (3 - 2 * lift)
            nell.right = Math.sin(time * 6.24) * 0.13
            nell.angle = 0.975
        }
        if (pell) {
            pell.line = state.bag[truffle] ? 'A truffle for my oven?' : calling ? 'Nell, still no light?' : data.filled[1] ? 'bread’s in' : 'keep it dry'
            if (calling) {
                const turn = Math.cos(time * 1.56)
                pell.angle = -1.08 + turn * 0.19
                if (turn < -0.64) pell.speech = time
            }
        }
        if (hero.x > -13 && !data.open) return
        const sky = (time + state.shift) % 180
        const first = time - opening
        const guests = data.inn.stage === 3 && (evening(sky) || first < 24)
        // Leave room for the projecting rail. The porters take the steps in opposite shifts.
        for (let i = 36; i < state.count; i++) {
            const p = state.people[i]
            if (!p) continue
            const o = p.target
            if (data.open && i === keeper) {
                // From the roadside to the sill as the road lamp catches.
                const walk = clamp(1 - (time - lit) / 1.8)
                o.x = foot - 0.36 + walk * 1.48
                o.z = 2.05 + walk * 1.28
                o.y = land.height(o.x, o.z)
                p.angle = walk ? -2.1 : 2.75 + 0.13 * Math.sin(time * 1.3)
                p.moving = walk > 0
                p.step = walk ? Math.sin(time * Math.PI / beatSec) * 0.56 : 0
                p.left = -p.step - 0.24
                p.right = p.step - 0.19 + 0.08 * Math.sin(time * 2)
                p.tool = p.load = 0
                p.activity = data.inn.stage < 3 ? 'Making ready' : 'Serving supper'
                p.line = 'come in, come in'
            } else if (guests && (i === keeper + 1 || i === keeper + 2)) {
                const second = i === keeper + 2
                const age = first < 24 ? first : sky - 45
                const leaving = first < 24 ? !evening(sky) && first > 18 : sky >= 129
                const away = leaving ? clamp((first < 24 ? first - 18 : sky - 129) / 6) :
                    clamp(1 - (age - Number(second) * 1.3) / 5)
                o.x = foot + (second ? 1.36 : 0.27) + away * 8
                o.z = (second ? -3.06 : -2.24) + away * 1.6
                o.y = land.height(o.x, o.z)
                p.moving = away > 0
                p.angle = away ? (leaving ? 1.38 : -1.77) : second ? -0.7 : -0.21
                p.step = away ? Math.sin(time * Math.PI / beatSec + i) * 0.54 : 0
                p.tool = 0
                p.left = -p.step - 0.2
                p.right = p.step - (away ? 0 : clamp(Math.sin(time * 1.4 + i)) * 1.16)
                p.load = second ? 2 : 1
                p.activity = 'Stopping for supper'
                p.line = second ? 'one for the road' : 'saw your smoke'
            } else if (data.open && (i === 42 || i === 43)) {
                if (tending || guests || (time - lit > 15 && Math.abs(hero.x - foot) < 2 && !data.roof)) {
                    o.x = foot - (tending ? 5.84 : 4.4)
                    o.z = i === 42 ? 1.69 : tending ? 0.64 : -0.66
                    o.y = land.height(foot, 0) + floor
                    p.angle = i === 42 ? -0.24 : 0.51
                    p.moving = false
                    p.tool = p.load = p.step = p.right = p.left = 0
                    p.activity = 'On watch'
                    p.line = 'lamp’s holding'
                    continue
                }
                const age = (time - Math.max(lit, 0)) / beatSec
                const t = Math.max(0, age - (i - 42) * 22) % 44
                const d = Math.min(t, 44 - t)
                const climb = clamp((d - 9) / 6)
                o.x = foot + Math.max(0, 9 - d) - climb - 2 * clamp((d - 15) / 3)
                o.z = (i === 42 ? 1 : -1) * 1.6 * (clamp((8 - d) / 3) + clamp((d - 15) / 3))
                o.y = land.height(o.x, o.z) + climb * floor
                p.moving = d > 0 && d < 18
                p.angle = t < 15 ? -Math.PI / 2 : t < 18 ? (i === 42 ? 0 : Math.PI) : Math.PI / 2
                p.step = p.moving ? 0.52 * Math.sin(t * Math.PI) : 0
                p.tool = 0
                p.load = d < 9 ? 1 : 0
                p.left = climb > 0 && climb < 1 ? -2 + p.step : -p.step
                p.right = climb > 0 && climb < 1 ? -2 - p.step : p.step
                p.activity = d < 9 ? 'Bringing oil' : d < 15 ? 'Climbing' : 'On watch'
                p.line = 'lamp’s holding'
            } else if (o.x < -20 && o.x > -59 && Math.abs(o.z) < 2.5) {
                o.z += (o.z < 0 ? -1 : 1) * (2.7 + (i % 4) * 0.5)
                o.y = land.height(o.x, o.z)
            }
        }
    }
}

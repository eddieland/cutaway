import { index } from '../land.ts'
import type { Land } from '../land.ts'
import type { Game } from '../life.ts'
import { clamp, TAU } from '../mesh.ts'
import { truffle } from '../west/cargo.ts'
import { thing } from '../world.ts'
import type { World } from '../world.ts'
import type { Action } from './pose.ts'
import { sow } from './road.ts'
import type { Finish } from './road.ts'
import { habits } from './rutsow.ts'

export const tileX = (tile: number) => sow.x - 7 + tile
export const hollow = { x: 34, z: -4.8 }
export const carter = 47
// Two posts and a low cart lamp by the near wheel rut.
export const lamps = [
    [-6.4, -2.11, 2.29],
    [6.4, -2.11, 2.29],
    [-0.83, 2.4, 0.48],
] as const

// Only the nine cells fenced for the sow belong to this encounter.
function clearRuts(land: Land) {
    for (let x = sow.x - 1; x <= sow.x + 1; x++) {
        for (let z = -1; z <= 1; z++) land.blocked[index(x, z)] = 0
    }
}

// The carter walks between the shafts. Both follow the tangent at each bend.
export function cartTrack(time: number, open: boolean, cart = { x: 0, z: 0, angle: 0 }) {
    const phase = (time + 4.15) % 32
    const sign = phase < 16 ? 1 : -1
    cart.x = sow.x + ((phase % 16) - 8) * 1.42 * sign
    const turn = clamp((9 - Math.abs(cart.x - sow.x)) / 4)
    cart.z = open ? -0.65 : -3.1 * turn * turn * (3 - 2 * turn)
    const slope = open ? 0 : 4.65 * turn * (1 - turn) * Math.sign(cart.x - sow.x)
    cart.angle = Math.atan2(sign, sign * slope)
    return cart
}

export function eastRoad(world: World, play: Game, a: Action) {
    const { state, west } = play
    const { data } = west
    const { land, objects } = world
    const hole = thing(
        31,
        land.height(31, 0),
        0.68,
        0.94,
        0.52,
        'Root hole',
        'Search',
        'Something orange under the lip.',
    )
    const body = a.body
    const cart = cartTrack(0, false)
    const driver = state.people[carter]
    if (driver) driver.target.name = 'Hobb'
    let leaving = data.east === 'ruts' ? undefined : -100
    let open = false
    let lastHabit = ''
    let straight = data.east !== 'ruts'

    function settle(result: Exclude<Finish, 'ruts'>) {
        if (data.east !== 'ruts') return
        data.east = result
    }
    function search() {
        if (data.east === 'ruts' || data.dug) return
        if (!state.pack.add(truffle, 1, true)) {
            play.tell('Make one place in the satchel. The truffle can wait.')
            return
        }
        const i = objects.indexOf(hole)
        if (i >= 0) objects.splice(i, 1)
        data.dug = true
        state.sound('ring')
        play.tell('A cap truffle. Pell wants one for the oven.')
    }
    // A scoop starts coming up just after the snout reaches the dirt.
    function scoop() {
        if (a.still || a.travelling || a.active || data.east === 'mended' || lastHabit !== 'Rooting') return -1
        return (((state.time * 2.3) % TAU) - Math.PI) / 2.3
    }
    function update(t: number, fighting: boolean) {
        if (!open && !fighting && data.east !== 'ruts') {
            open = true
            leaving ??= t
            clearRuts(land)
            if (!data.dug) objects.push(hole)
            if (data.east === 'mended') {
                const i = objects.indexOf(body)
                if (i >= 0) objects.splice(i, 1)
            }
            lastHabit = ''
        }
        if (!fighting && data.east !== 'mended') {
            const u = leaving === undefined ? 0 : a.still ? 1 : clamp((t - leaving) / 3)
            body.z = sow.z + (hollow.z - sow.z) * u
            body.x = sow.x + (hollow.x - sow.x) * u
            body.y = land.height(body.x, body.z)
            const habit = habits(t)
            if (habit !== lastHabit) {
                body.note = habit + (open ? ' in the hollow.' : ' in the cart ruts.')
                lastHabit = habit
            }
            a.travelling = u > 0 && u < 1
            a.stride = a.travelling ? Math.sin(t * 10) : 0
            a.heading = -1.61 - 1.56 * Math.sin(u * Math.PI) + 0.18 * u
        }
        // Finish a detour already in progress before taking the new wheel track.
        if (open && Math.abs(cart.x - sow.x) > 9) straight = true
        cartTrack(t, straight, cart)
        if (!driver) return
        const o = driver.target
        o.x = cart.x + Math.sin(cart.angle) * 1.53
        o.z = cart.z + Math.cos(cart.angle) * 1.53
        o.y = land.height(o.x, o.z)
        driver.line = driver.activity = open ? 'A straight run all the way to the oven.' : sow.note
        driver.moving = true
        driver.angle = cart.angle
        driver.step = 0.59 * Math.sin(9 * t)
        driver.left = driver.right = 0.27
        driver.load = driver.tool = 0
    }
    return { update, hole, settle, search, cart, scoop, actor: a }
}

import { clamp } from '../mesh.ts'
import type { Game } from '../life.ts'
import { bush } from '../west/cargo.ts'
import type { Action } from './pose.ts'
import type { Contest } from './road.ts'
import { pitch } from './wheel.ts'

export function pump(play: Game, actor: Action) {
    const { data } = play.west
    const { state } = play
    let reversed = data.well === 'dry' ? Infinity : -100
    let contact = -100
    actor.flow = data.well === 'dry' ? 0 : 1
    let speed = actor.flow ? -0.28 : 0.13
    let clack = 0
    let zero = 0
    let engaged = false
    function take() {
        if (data.well !== 'water' || !play.west.near(actor.body.x, actor.body.z, 7)) return
        if (!state.pack.add(bush, 1, true)) {
            play.tell('The axle bush will wait by the trough. Free one place.')
            return
        }
        data.well = 'carried'
    }
    function reverse() {
        if (data.well !== 'dry') return
        data.well = 'water'
        reversed = state.time
        state.sound('rail')
        take()
    }
    function update(t: number, dt: number, fight: Contest | undefined, fraction: number) {
        const age = t - reversed
        const strike = t - contact
        const shock = Math.max(0, 1 - strike * 2.8)
        // One spoke per bucket, even when there are two catches. The
        // loaded side creeps, drops into the pawl and slips back on error.
        if (fight?.wheel && fight.left.hp && age < 0) {
            const w = fight.wheel
            if (!engaged) zero = actor.rotation - w.stage * 8 * pitch
            engaged = true
            const remaining = fight.right.due - fight.tick - fraction
            const u = clamp(1 - remaining / w.stroke.ticks)
            const drop = u * (0.53 + 0.47 * u ** 3)
            const part = (w.part + drop) / (w.count + Number(w.stage === 2))
            const angle = zero + (w.stage * 8 + w.seated + part) * pitch
            actor.rotation += (angle - actor.rotation) * (1 - Math.exp(-dt * 9))
            speed = 0.2
        } else {
            engaged = false
            // Brake almost to rest before the first rush of water.
            const target = age < 0 ? 0.17 : age < 0.78 ? 0 : -0.28 - 0.63 * clamp(2.57 - age)
            speed += (target - speed) * (1 - Math.exp(-dt * 7))
            actor.rotation += dt * speed
        }
        if (age > 0.74 && !actor.flow && play.west.near(actor.body.x, actor.body.z, 10)) state.sound('water')
        actor.flow = clamp((age - 0.74) * 1.24)
        actor.shake = actor.still ? 0 : shock ** 2 * Math.cos(strike * 38)
        // Even unattended, the pawl drops once as each bucket passes.
        const tooth = Math.floor((actor.rotation + pitch / 2) / pitch)
        if (clack !== tooth && !fight && play.west.near(actor.body.x, actor.body.z, 10)) {
            state.sound(age < 0 ? 'rail' : 'water')
        }
        clack = tooth
        if (!actor.active) {
            actor.hit = 0
            actor.move = 'roll'
        }
        if (age >= 0) {
            actor.wind = 0
            actor.hit = 0
            actor.body.note = 'The trough runs clear all the way to the road.'
        }
    }
    return {
        actor, update, take, reverse,
        strike() { contact = state.time },
        get since() { return state.time - contact },
        get age() { return state.time - reversed },
    }
}

// Ferrowind 42752ea0 src/game/api.ts 76 and main.ts 145–195,330–346.
// Keep the world swap and ordered systems. Feed the local command from the kit and replace the gym world.
import { STEP_S } from '../breaker/core/rider.ts'
import { Eye } from '../breaker/eye.ts'
import { deck } from '../breaker/hud.ts'
import { paint, SAVE, Ride, blocks, strike } from '../breaker/room.ts'
import { water } from '../breaker/three.ts'
import { mount } from '../kit/loop.ts'
import { record } from '../kit/score.ts'
import { manual, ready } from '../probe.ts'

interface Frame {
    dt: number
    paused: boolean
    axis: number
}
interface System {
    onEvent?: (block: number) => void
    onTick?: () => void
    onWorld?: () => void
    frame?: (f: Frame) => void
}

const ui = deck()
const renderer = await water(ui.canvas, paint)
const score = record(SAVE, blocks.length)
const game = { world: new Ride(), audio: null as AudioContext | null }
const frame: Frame = { dt: 0, paused: true, axis: 0 }
let eye = new Eye()
const camera: System = {
    onWorld() {
        eye = new Eye()
        eye.move(game.world)
    },
    onTick() {
        eye.move(game.world)
    },
}
const fx: System = {
    onEvent(block) {
        game.world.color = paint(block)
    },
}
const audio: System = {
    onEvent(block) {
        if (game.audio) {
            strike(game.audio, block)
        }
    },
}
const hud: System = {
    onEvent() {
        score.offer(game.world.score)
    },
    frame(f) {
        ui.show(game.world, f.paused, score.best, f.axis)
    },
}
const systems: System[] = [camera, fx, audio, hud]

function setWorld(world: Ride) {
    game.world = world
    for (const system of systems) {
        system.onWorld?.()
    }
}

function tick(axis: number, context: AudioContext | null) {
    game.audio = context
    const event = game.world.step(axis)
    if (event !== -1) {
        for (const system of systems) {
            system.onEvent?.(event)
        }
    }
    for (const system of systems) {
        system.onTick?.()
    }
    return !game.world.done
}

function present(dt: number, paused: boolean, axis: number) {
    frame.dt = dt
    frame.paused = paused
    frame.axis = axis
    for (const system of systems) {
        system.frame?.(frame)
    }
    renderer.draw(game.world, eye, frame.dt)
}

setWorld(game.world)
const loop = mount(
    ui,
    { stepS: STEP_S, step: tick, draw: present, reset: () => setWorld(new Ride()), resize: renderer.resize },
    manual,
)
ready(ui.canvas, loop.frame, () => game.world, loop.paused)

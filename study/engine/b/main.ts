import { STEP_S } from '../breaker/core/rider.ts'
import { Eye } from '../breaker/eye.ts'
import { deck } from '../breaker/hud.ts'
import { paint, SAVE, Ride, blocks, strike } from '../breaker/room.ts'
import { water } from '../breaker/three.ts'
import { mount } from '../kit/loop.ts'
import { record } from '../kit/score.ts'
import { manual, ready } from '../probe.ts'

const ui = deck()
const sea = await water(ui.canvas, paint)
const score = record(SAVE, blocks.length)
let ride = new Ride()
let eye = new Eye()
eye.move(ride)
const game = mount(
    ui,
    {
        stepS: STEP_S,
        resize: sea.resize,
        reset() {
            ride = new Ride()
            eye = new Eye()
            eye.move(ride)
        },
        step(axis, ctx) {
            const hit = ride.step(axis)
            eye.move(ride)
            if (hit !== -1) {
                ride.color = paint(hit)
                if (ctx) {
                    strike(ctx, hit)
                }
                score.offer(ride.score)
            }
            return !ride.done
        },
        draw(dt, paused, axis) {
            ui.show(ride, paused, score.best, axis)
            sea.draw(ride, eye, dt)
        },
    },
    manual,
)
ready(ui.canvas, game.frame, () => ride, game.paused)

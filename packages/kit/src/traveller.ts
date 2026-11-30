import { WalkRig } from '@cutaway/gfx'

import type { ExhibitContext } from './types.ts'

/**
 * The traveller the streaming exhibits share: a low-flying camera that the stick or the
 * keyboard steers, and that flies itself in a slow weave until the viewer takes over.
 *
 * It also answers the streamer's question each frame: where are you, which way are you
 * going, and how fast?
 */
export class Traveller {
    readonly walk = new WalkRig()
    /** True until the viewer steers. Captures never fly themselves. */
    autopilot: boolean
    /** Unit vector the camera faces along the ground. */
    faceX = 0
    faceZ = -1
    /** Unit direction of travel: the facing, or its opposite when reversing. */
    dirX = 0
    dirZ = -1
    speedMPerS = 0

    readonly #ctx: ExhibitContext
    readonly #cruiseYaw: number
    #sign = 1

    constructor(ctx: ExhibitContext, x: number, z: number, yawRad: number) {
        this.#ctx = ctx
        this.#cruiseYaw = yawRad
        this.autopilot = ctx.mode !== 'shot'
        const walk = this.walk
        walk.eyeHeightM = 3.2
        walk.pitchRad = -0.2
        walk.turnRadPerS = 1.2
        walk.x = x
        walk.z = z
        walk.yawRad = yawRad
        ctx.bindPose(
            'cam',
            4,
            () => walk.getPose(),
            (pose) => {
                walk.setPose(pose)
                this.autopilot = false
            },
        )
        ctx.useStick()
        this.#face()
    }

    /** One fixed simulation step at `cruiseMPerS`, the travel-speed slider. */
    step(dtS: number, cruiseMPerS: number): void {
        const { intents, clock } = this.#ctx
        const steering = intents.moveX !== 0 || intents.moveY !== 0
        if (steering || (intents.touched && intents.lookDxPx !== 0)) {
            this.autopilot = false
        }
        const walk = this.walk
        walk.speedMPerS = cruiseMPerS
        if (this.autopilot) {
            // Forward, with a slow weave from side to side. Driven by the simulation clock.
            walk.yawRad = this.#cruiseYaw + Math.sin(clock.timeS * 0.35) * 0.9
            walk.update(0, 1, 0, 0, dtS)
            this.speedMPerS = cruiseMPerS
            this.#sign = 1
        } else {
            walk.update(intents.moveX, intents.moveY, 0, 0, dtS)
            this.speedMPerS = Math.abs(intents.moveY) * cruiseMPerS
            if (intents.moveY !== 0) {
                this.#sign = Math.sign(intents.moveY)
            }
        }
        this.#face()
    }

    /**
     * Once per display frame: a drag turns the head (unless another camera owns the drag),
     * and the pose is written to the culling camera.
     */
    frame(dragLooks: boolean): void {
        const { intents, gfx } = this.#ctx
        if (dragLooks && !this.autopilot) {
            this.walk.update(0, 0, intents.lookDxPx, intents.lookDyPx, 0)
        }
        this.#face()
        this.walk.apply(gfx.cameras.cull)
    }

    #face(): void {
        this.faceX = -Math.sin(this.walk.yawRad)
        this.faceZ = -Math.cos(this.walk.yawRad)
        this.dirX = this.faceX * this.#sign
        this.dirZ = this.faceZ * this.#sign
    }
}

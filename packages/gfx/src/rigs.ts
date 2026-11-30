import { Quaternion, Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'

import type { Intents } from '@cutaway/core'

const scratch = new Vector3()

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value))
}

/**
 * Orbit: one finger or a mouse drag turns around a target, two fingers or a right-drag pan
 * it, pinch or wheel zooms. Also the observer rig: it can glide in from another camera's pose.
 */
export class OrbitRig {
    readonly target = new Vector3()
    yawRad = 0.6
    pitchRad = 0.5
    distanceM = 10
    minDistanceM = 1
    maxDistanceM = 500
    minPitchRad = 0.05
    maxPitchRad = 1.5
    /** Radians per second of idle turning. A hook should never be still. */
    autoRotateRadPerS = 0
    /** Exhibits that give the second finger another job switch panning off. */
    panEnabled = true

    #glide = 1
    #glideSeconds = 1
    readonly #fromPosition = new Vector3()
    readonly #fromQuaternion = new Quaternion()

    update(intents: Intents, dtS: number): void {
        this.yawRad -= intents.lookDxPx * 0.006
        this.pitchRad = clamp(this.pitchRad + intents.lookDyPx * 0.006, this.minPitchRad, this.maxPitchRad)
        this.distanceM = clamp(this.distanceM * 0.88 ** intents.zoomSteps, this.minDistanceM, this.maxDistanceM)
        if (this.panEnabled && (intents.panDxPx !== 0 || intents.panDyPx !== 0)) {
            // Pan along the ground plane, scaled so the world follows the fingers.
            const k = this.distanceM * 0.0016
            const sin = Math.sin(this.yawRad)
            const cos = Math.cos(this.yawRad)
            this.target.x -= (cos * intents.panDxPx + sin * intents.panDyPx) * k
            this.target.z -= (-sin * intents.panDxPx + cos * intents.panDyPx) * k
        }
        this.yawRad += this.autoRotateRadPerS * dtS
        if (this.#glide < 1) {
            this.#glide = Math.min(1, this.#glide + dtS / this.#glideSeconds)
        }
    }

    /** Start a glide from wherever `camera` is now to this rig's own pose. */
    glideFrom(camera: PerspectiveCamera, seconds = 1.1): void {
        camera.updateMatrixWorld()
        this.#fromPosition.setFromMatrixPosition(camera.matrixWorld)
        this.#fromQuaternion.setFromRotationMatrix(camera.matrixWorld)
        this.#glide = 0
        this.#glideSeconds = seconds
    }

    /** Skip any glide in progress. Capture tests want the final pose immediately. */
    settle(): void {
        this.#glide = 1
    }

    get gliding(): boolean {
        return this.#glide < 1
    }

    apply(camera: PerspectiveCamera): void {
        const cosPitch = Math.cos(this.pitchRad)
        scratch.set(Math.sin(this.yawRad) * cosPitch, Math.sin(this.pitchRad), Math.cos(this.yawRad) * cosPitch)
        camera.position.copy(this.target).addScaledVector(scratch, this.distanceM)
        camera.lookAt(this.target)
        if (this.#glide < 1) {
            // Smoothstep: ease out of the player's eyes and into the overview.
            const t = this.#glide * this.#glide * (3 - 2 * this.#glide)
            camera.position.lerpVectors(this.#fromPosition, camera.position, t)
            camera.quaternion.slerpQuaternions(this.#fromQuaternion, camera.quaternion, t)
        }
    }

    getPose(): number[] {
        return [this.target.x, this.target.y, this.target.z, this.yawRad, this.pitchRad, this.distanceM]
    }

    setPose(pose: readonly number[]): void {
        const [x = 0, y = 0, z = 0, yaw = this.yawRad, pitch = this.pitchRad, d = this.distanceM] = pose
        this.target.set(x, y, z)
        this.yawRad = yaw
        this.pitchRad = clamp(pitch, this.minPitchRad, this.maxPitchRad)
        this.distanceM = clamp(d, this.minDistanceM, this.maxDistanceM)
    }
}

/**
 * Walk: a camera at eye height. The stick (or W and S) walks, its sideways axis (or A and D)
 * turns, so one thumb is enough. Dragging looks around.
 */
export class WalkRig {
    x = 0
    z = 0
    eyeHeightM = 0.42
    yawRad = 0
    pitchRad = 0
    speedMPerS = 1.6
    turnRadPerS = 1.5
    /** Half extents of the area the walker may not leave. */
    limitX = 1e6
    limitZ = 1e6

    /** `moveX` turns, `moveY` walks (each -1..1); the look deltas are a drag in CSS pixels. */
    update(moveX: number, moveY: number, lookDxPx: number, lookDyPx: number, dtS: number): void {
        this.yawRad -= moveX * this.turnRadPerS * dtS - lookDxPx * 0.005
        this.pitchRad = clamp(this.pitchRad + lookDyPx * 0.004, -1.2, 1.2)
        const step = moveY * this.speedMPerS * dtS
        this.x = clamp(this.x - Math.sin(this.yawRad) * step, -this.limitX, this.limitX)
        this.z = clamp(this.z - Math.cos(this.yawRad) * step, -this.limitZ, this.limitZ)
    }

    apply(camera: PerspectiveCamera): void {
        camera.position.set(this.x, this.eyeHeightM, this.z)
        camera.rotation.set(this.pitchRad, this.yawRad, 0, 'YXZ')
    }

    getPose(): number[] {
        return [this.x, this.z, this.yawRad, this.pitchRad]
    }

    setPose(pose: readonly number[]): void {
        const [x = 0, z = 0, yaw = 0, pitch = 0] = pose
        this.x = x
        this.z = z
        this.yawRad = yaw
        this.pitchRad = clamp(pitch, -1.2, 1.2)
    }
}

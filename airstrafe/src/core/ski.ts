import type { Course, LinePoint, Section, Terrain } from './course.ts'
import { copyInto, cosSteps, dot, flatLength, horizontalSpeed, sinSteps, sinTurns, vec } from './math.ts'
import type { Vec3 } from './math.ts'
import { clip, JET, pushToward, readWish, SKI } from './move.ts'
import type { Input, Mover } from './move.ts'
import { steppingOf } from './settings.ts'
import type { Settings, Ski } from './settings.ts'

/** Speed at which carving has half its strength. */
const CARVE_HALF_SPEED = 700
/** The jetpack coughs: once empty, it wants this much back before it lights again. */
const RELIGHT = 12

/** The step for skis and a jetpack. It shares the push, the clip, the input and the run with surfing. */
export const createSkier = (terrain: Terrain, settings: Settings, ski: Ski): ((mover: Mover, input: Input) => void) => {
    const { engine, difficulty } = settings
    const dt = steppingOf(settings).stepMs / 1000
    const wish = vec(0, 0, 0)
    const normal = vec(0, 1, 0)
    const out = vec(0, 0, 0)

    const jet = (mover: Mover, wanted: boolean, steered: boolean): void => {
        const lit = wanted && mover.energy > (mover.jetting ? 0 : RELIGHT)
        mover.jetting = lit
        if (!lit) {
            mover.energy = Math.min(ski.energy, mover.energy + ski.rechargePerS * dt)
            return
        }
        mover.energy = Math.max(0, mover.energy - ski.drainPerS * dt)
        mover.velocity.y += ski.jetLift * dt
        if (steered) {
            pushToward(mover.velocity, wish, ski.jetPushSpeed, ski.jetPush * dt)
        }
    }

    /** Skis hold the edge you look along, well at a crawl and hardly at all at speed. Speed is kept. */
    const carve = (v: Vec3, yaw: number): void => {
        const speed = horizontalSpeed(v)
        if (speed < 1) {
            return
        }
        const lookX = -sinSteps(yaw)
        const lookZ = -cosSteps(yaw)
        const across = (v.x * lookZ - v.z * lookX) / speed
        const most = ((ski.carveDegPerS * Math.PI) / 180) * dt * (CARVE_HALF_SPEED / (CARVE_HALF_SPEED + speed))
        const bend = Math.min(most, Math.max(-most, across))
        const { x, z } = v
        v.x = x - z * bend
        v.z = z + x * bend
        const keep = speed / horizontalSpeed(v)
        v.x *= keep
        v.z *= keep
    }

    const walk = (v: Vec3, steered: boolean): void => {
        const speed = Math.sqrt(dot(v, v))
        if (speed > 0) {
            const keep = Math.max(0, speed - Math.max(speed, engine.stopSpeed) * engine.friction * dt) / speed
            v.x *= keep
            v.y *= keep
            v.z *= keep
        }
        if (steered) {
            pushToward(v, wish, engine.runSpeed, engine.groundAccelerate * engine.runSpeed * dt)
        }
    }

    return (mover, input) => {
        const v = mover.velocity
        const wasOnGround = mover.onGround
        const speedBefore = Math.sqrt(dot(v, v))
        mover.event = 'none'
        const steered = readWish(input, wish)
        const skiing = (input.keys & SKI) !== 0
        if (mover.onGround) {
            if (skiing) {
                carve(v, input.yaw)
            } else {
                walk(v, steered)
            }
        }
        jet(mover, (input.keys & JET) !== 0, steered)
        const halfFall = difficulty.gravity * dt * 0.5
        v.y -= halfFall
        mover.position.x += v.x * dt
        mover.position.y += v.y * dt
        mover.position.z += v.z * dt
        v.y -= halfFall
        const floor = terrain.height(mover.position.x, mover.position.z)
        mover.onGround = mover.position.y <= floor
        mover.impact = 0
        if (mover.onGround) {
            mover.position.y = floor
            terrain.normal(mover.position.x, mover.position.z, normal)
            const fell = Math.sqrt(dot(v, v))
            clip(v, normal, out)
            copyInto(v, out)
            copyInto(mover.rampNormal, normal)
            mover.impact = Math.max(0, fell - Math.sqrt(dot(v, v)))
            if (!wasOnGround && speedBefore > 0) {
                mover.event = 'land'
            }
        }
        mover.onRamp = mover.onGround && skiing
    }
}

/** Rolling hills: long ridges across the way, a slower roll along it, and a little roughness. */
const hillHeight = (x: number, z: number): number =>
    0.035 * z +
    290 * sinTurns(z / 2700 + 0.12 * sinTurns(x / 5200) + 0.2) +
    120 * sinTurns(x / 3400 + z / 7100) +
    26 * sinTurns(z / 1130 + x / 1900)

const PROBE = 4
export const HILLS: Terrain = {
    height: hillHeight,
    normal(x, z, out) {
        out.x = (hillHeight(x - PROBE, z) - hillHeight(x + PROBE, z)) / (2 * PROBE)
        out.z = (hillHeight(x, z - PROBE) - hillHeight(x, z + PROBE)) / (2 * PROBE)
        out.y = 1
        const length = Math.sqrt(dot(out, out))
        out.x /= length
        out.y /= length
        out.z /= length
    },
}

const GATES = 9
const GATE_GAP = 3400
const START_LINE = 400

/** One open course over the hills: gates to pass in order, and any way you like between them. */
export const buildHills = (): Course => {
    const gateAt = (i: number): Vec3 => {
        const z = -START_LINE - i * GATE_GAP
        const x = 1100 * sinTurns(i / 7.3)
        return vec(x, hillHeight(x, z), z)
    }
    const line: LinePoint[] = []
    const sections: Section[] = []
    let s = 0
    const start = vec(0, hillHeight(0, 0), 0)
    const stops = [start, ...Array.from({ length: GATES }, (_, i) => gateAt(i + 1))]
    for (const [i, from] of stops.entries()) {
        const to = stops[i + 1]
        const before = stops[i - 1] ?? from
        const way =
            to === undefined ? vec(from.x - before.x, 0, from.z - before.z) : vec(to.x - from.x, 0, to.z - from.z)
        const heading = Math.atan2(-way.x, -way.z)
        if (to === undefined) {
            line.push({ at: from, s, heading, side: 0, section: i - 1, floor: -Infinity })
        } else {
            const long = flatLength(way.x, way.z)
            sections.push({
                name: `gate ${i + 1}`,
                hint: SKI_HINTS[i] ?? '',
                s,
                spawn: vec(from.x, from.y + 30, from.z),
                heading,
                speed: 500,
            })
            const parts = 12
            for (let j = 0; j < parts; j += 1) {
                const x = from.x + (way.x * j) / parts
                const z = from.z + (way.z * j) / parts
                line.push({
                    at: vec(x, hillHeight(x, z), z),
                    s: s + (long * j) / parts,
                    heading,
                    side: 0,
                    section: i,
                    floor: -Infinity,
                })
            }
            s += long
        }
    }
    return {
        spec: {
            id: 'open-hills',
            title: 'Open Hills',
            about: 'Skis and a jetpack: nine gates, and any way you like between them.',
            startHint: 'Hold Space to ski and look down the hill.',
        },
        terrain: HILLS,
        corridor: 1500,
        brushes: [],
        ramps: [],
        line,
        sections,
        spawn: vec(0, hillHeight(0, 60) + 1, 60),
        spawnHeading: 0,
        startZone: 100,
        length: s,
    }
}

const SKI_HINTS = [
    'Hold Space to ski: no friction. Downhill is speed.',
    'Hold Shift, or the right button, to jet up the rise. Let go at the top.',
    'Land on a slope that falls away, never on one that faces you.',
    'Energy comes back while the jet is off. Coast down, jet up.',
]

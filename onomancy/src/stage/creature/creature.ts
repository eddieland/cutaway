import type { Object3D } from 'three'
import { Group, Vector3 } from 'three'

import { Rng, clamp, clamp01, damp, lerp, smoothstep } from '../core/rng.ts'
import type { Looks } from '../looks/looks.ts'
import type { Moment, Move, MoveId } from './acting.ts'
import type { Body, BodyOptions } from './body.ts'
import { buildBody } from './body.ts'
import type { Stride } from './feet.ts'
import { Feet } from './feet.ts'
import { FOLK_MOVES } from './folk-moves.ts'
import type { Going, Rhythm } from './gaits.ts'
import { GAITS } from './gaits.ts'
import type { Now } from './idle.ts'
import { Idle } from './idle.ts'
import { addMood } from './mood.ts'
import { MOVES } from './moves.ts'
import { PLAN } from './plans.ts'
import type { Channel } from './pose.ts'
import { PoseSpring, Spring, addPose, clearPose, newPose } from './pose.ts'
import type { Carriage } from './rig.ts'
import { Rig } from './rig.ts'
import { Touch } from './touch.ts'
import { Trailing } from './trailing.ts'
import type { ActionId, BodyState, Creature, Feeling } from './types.ts'

export interface CreatureOptions extends BodyOptions {
    /** Height of the ground at a point, meters. Without it, the ground is where `root` is. */
    heightAt?: (x: number, z: number) => number
    /** Two animals with the same looks behave differently with different seeds. */
    seed?: number
}

export interface Lively extends Creature {
    /** Seconds from the start of the last `act` to its blow, bite or landing. */
    beatS: number
    /** The rig, for tools. Rebuilt by `setBody`. */
    readonly body: Body
}

/** The fidgets of an animal that a person has too. */
const MANNERED: ReadonlySet<MoveId> = new Set(['shift', 'tilt', 'air', 'away', 'huff', 'stretch'])

/** One move, while it plays and while it fades. */
interface Layer {
    id: MoveId | null
    move: Move
    asked: boolean
    delayS: number
    lengthS: number
    timeS: number
    weight: number
    leaving: boolean
    moment: Moment
    before: number
}

const TAU = Math.PI * 2
const wrap = (a: number): number => a - TAU * Math.round(a / TAU)

const SHARED_MOVES: Record<MoveId, Move> = { ...MOVES, ...FOLK_MOVES }

/**
 * Brings a body to life. Put `root` where it stands (`root.position`, `root.rotation.y`) and call `update` each frame.
 * Each frame it adds up a target pose (mood, idle, moves), lets a spring follow it, adds the walk, and then places the
 * feet, which stay where they were put down. Ears, tail and skirts come last and trail behind it all.
 */
export function createCreature(looks: Looks, state: BodyState, options: CreatureOptions = {}): Lively {
    const rng = new Rng((looks.seed ^ Math.imul(options.seed ?? 1, 0x9e3779b1)) >>> 0)
    const { temperament: temper, plan, gait } = looks
    const { manner, moves: ownMoves } = PLAN[plan]
    const mien = Object.entries(manner.mien ?? {}) as [Channel, number][]
    const upInAir = manner.airborne
    const root = new Group()
    root.name = 'creature-root'
    const tip = new Group()
    tip.name = 'creature-tip'
    tip.rotation.order = 'YXZ'
    root.add(tip)

    let body = buildBody(looks, state, options)
    tip.add(body.group)
    let rig = new Rig(body, manner)
    let age = state.age

    const target = newPose()
    const scratch = newPose()
    const out = newPose()
    const spring = new PoseSpring()
    const feet = new Feet()
    const trailing = new Trailing(looks.seed)
    const idle = new Idle(rng.fork('idle'), temper)
    // A person at work stays on their feet.
    idle.sits = !looks.dress
    const lookYaw = new Spring()
    const lookPitch = new Spring()
    const grow = new Spring()
    grow.x = 1
    const carriage: Carriage = { lookYaw: 0, lookPitch: 0, waveRad: 0, wavePhase: 0, riseM: 0, breath: 1 }
    const feeling: Feeling = { joy: 0, fear: 0, anger: 0, sad: 0, tired: 0, dirt: 0 }
    const wanted: Feeling = { ...feeling }

    let timeS = 0
    let heading = 0
    let turnRate = 0
    let speed = 0
    const rhythm: Rhythm = { cycle: rng.next(), swim: 0, roll: 0, rollV: 0, dizzy: 0 }
    let breathAt = rng.next()
    rhythm.swim = rng.next() * TAU
    const rolls = manner.gait === 'roll'
    if (rolls) {
        rhythm.swim = 0
    }
    let lean = 0
    let slope = 0
    let hump = 0
    let goal = false
    let goalX = 0
    let goalZ = 0
    let pace = 1
    let faceTo: number | null = null
    let looking = false
    let started = false
    let carried: Object3D | null = null
    let worn: Object3D | null = null
    const touched = new Touch()
    let asleep = false
    let snoreIn = 0
    let sinceBlinkGaze = 0
    let speedWas = 0
    const lookPoint = new Vector3()
    const lastAt = new Vector3(Infinity, 0, 0)
    const at = new Vector3()

    const going: Going = {
        dtS: 0,
        pose: out,
        carriage,
        rig,
        gait,
        feeling,
        speed: 0,
        walkM: 0,
        turnRate: 0,
        lean: 0,
    }
    const now: Now = { feeling, moving: false, busy: false }
    const groundAt = (x: number, z: number): number => options.heightAt?.(x, z) ?? root.position.y
    const stride: Stride = {
        pose: out,
        root,
        tip,
        heading: 0,
        speed: 0,
        turnRate: 0,
        cycle: 0,
        pace: 0,
        stomp: gait.stomp,
        groundAt,
        onStep: null,
    }

    const newLayer = (): Layer => {
        const layer: Layer = {
            id: null,
            move: MOVES.greet,
            asked: false,
            delayS: 0,
            lengthS: 1,
            timeS: 0,
            weight: 0,
            leaving: true,
            before: -1,
            moment: {
                u: 0,
                t: 0,
                pose: scratch,
                big: 1,
                side: 1,
                temper,
                age,
                upright: manner.upright,
                handy: manner.scratch === 'hand',
                voice: (when, kind, strength) => {
                    if (!layer.leaving && layer.before < when && layer.moment.u >= when) {
                        creature.onVoice?.(kind, strength * (layer.asked ? 1 : 0.6))
                    }
                },
                thud: (when, foot, weight) => {
                    if (!layer.leaving && layer.before < when && layer.moment.u >= when) {
                        if (foot >= 0) {
                            creature.onStep?.(foot, weight)
                        } else {
                            for (let i = 0; i < Math.max(1, feet.count); i++) {
                                creature.onStep?.(i, weight)
                            }
                        }
                    }
                },
            },
        }
        return layer
    }
    const layers = [newLayer(), newLayer(), newLayer(), newLayer()]
    let current: Layer | null = null

    const leave = (): void => {
        for (const layer of layers) {
            layer.leaving = true
        }
        current = null
        asleep = false
        creature.acting = null
    }

    const start = (id: MoveId, asked: boolean): Layer => {
        leave()
        // Whichever is most nearly gone.
        let layer = layers[0]
        for (const other of layers) {
            if (other.weight < layer.weight) {
                layer = other
            }
        }
        const move = ownMoves?.[id] ?? SHARED_MOVES[id]
        const quick = clamp(1 + temper.busy * 0.16 - feeling.tired * 0.2 - feeling.sad * 0.12, 0.72, 1.25)
        const slowToStart = Math.max(0, temper.stubborn) * 0.22 + Math.max(0, -temper.busy) * 0.16
        const reflex = id === 'startle' || id === 'hit' || id === 'dodge' || id === 'guard' || id === 'fall'
        layer.id = id
        layer.move = move
        layer.asked = asked
        layer.delayS = asked && !reflex ? slowToStart : 0
        layer.lengthS = move.lengthS / quick
        layer.timeS = 0
        layer.weight = 0
        layer.leaving = false
        layer.before = -1
        layer.moment.big =
            clamp(1 + temper.bold * 0.2 + temper.busy * 0.12 - feeling.tired * 0.25, 0.7, 1.3) *
            clamp(1 + (rng.next() - 0.5) * 0.16, 0.9, 1.1)
        layer.moment.age = age
        layer.moment.side = rng.chance(0.5) ? 1 : -1
        layer.moment.t = rng.next()
        current = layer
        return layer
    }

    const creature: Lively = {
        looks,
        root,
        heightM: body.size.heightM,
        radiusM: body.size.radiusM,
        face: new Vector3(),
        beatS: 0,
        moving: false,
        acting: null,
        onStep: null,
        onVoice: null,
        get body() {
            return body
        },
        setBody: (next) => {
            const before = body.size.heightM * grow.x
            carried?.removeFromParent()
            worn?.removeFromParent()
            body.dispose()
            body = buildBody(looks, next, options)
            ;({ age } = next)
            tip.add(body.group)
            rig = new Rig(body, manner)
            creature.heightM = body.size.heightM
            creature.radiusM = body.size.radiusM
            // It starts at the size it had, and springs past the new one.
            grow.x = clamp(before / body.size.heightM, 0.6, 1.4)
            grow.v += 1.5
            spring.kick('squash', 1.6)
            feet.bind(rig)
            trailing.bind(body)
            if (carried) {
                hang(carried)
            }
            if (worn) {
                crown(worn)
            }
        },
        feel: (next) => {
            Object.assign(wanted, next)
        },
        lookAt: (point) => {
            looking = point !== null
            if (point) {
                lookPoint.copy(point)
            }
        },
        walkTo: (x, z, atPace = 1) => {
            goal = true
            goalX = x
            goalZ = z
            pace = clamp(atPace, 0.2, 2.6)
            faceTo = null
            creature.moving = true
            idle.stand()
            if (creature.acting === null) {
                leave()
            }
        },
        stop: () => {
            goal = false
            faceTo = null
            creature.moving = false
        },
        turnTo: (rad) => {
            goal = false
            creature.moving = false
            faceTo = rad
            idle.stand()
            if (creature.acting === null) {
                leave()
            }
        },
        act: (id) => {
            idle.stand()
            const layer = start(id, true)
            creature.acting = id
            creature.beatS = layer.delayS + layer.lengthS * layer.move.beat
            asleep = id === 'nap'
            snoreIn = layer.lengthS + 2.4
            idle.lookAhead()
            return layer.delayS + layer.lengthS
        },
        carry: (thing) => {
            carried?.removeFromParent()
            carried = thing
            if (thing) {
                hang(thing)
            }
        },
        wear: (thing) => {
            worn?.removeFromParent()
            worn = thing
            if (thing) {
                crown(thing)
            }
        },
        touched,
        feeling,
        get asleep() {
            return asleep
        },
        nudge: () => {
            spring.kick('squash', 3)
            spring.kick('headP', -3)
            spring.kick('earL', 9)
            spring.kick('earR', 6)
        },
        update,
        dispose: () => {
            carried?.removeFromParent()
            worn?.removeFromParent()
            body.dispose()
            root.removeFromParent()
        },
    }

    function hang(thing: Object3D): void {
        body.jaw.add(thing)
        const inJaw = body.rest.get(body.jaw)
        thing.position.copy(rig.mouthInHead)
        if (inJaw) {
            thing.position.sub(inJaw)
        }
        thing.position.y += body.size.headM * 0.04
    }

    function crown(thing: Object3D): void {
        body.head.add(thing)
        thing.position.copy(rig.mouthInHead).sub(body.size.mouth).add(body.size.crown)
    }

    function update(dtRaw: number): void {
        const dtS = clamp(dtRaw, 0, 0.1)
        if (dtS === 0) {
            return
        }
        timeS += dtS
        if (
            !started ||
            lastAt.distanceToSquared(root.position) > 1e-6 ||
            Math.abs(wrap(root.rotation.y - heading)) > 1e-4
        ) {
            // Somebody put it here.
            heading = root.rotation.y
            root.position.y = groundAt(root.position.x, root.position.z)
            root.updateWorldMatrix(true, true)
            feet.bind(rig)
            if (!started) {
                trailing.bind(body)
            }
            started = true
        }
        for (const key of FEELINGS) {
            // Fright comes at once. Everything else takes its time.
            feeling[key] = damp(feeling[key], clamp01(wanted[key]), key === 'fear' ? 7 : 3, dtS)
        }

        travelOn(dtS)
        clearPose(target)
        addMood(target, feeling, temper, timeS)
        for (const [channel, by] of mien) {
            target[channel] += by
        }
        playLayers(dtS)
        const busy = creature.acting !== null
        now.moving = goal || speed > 0.05
        now.busy = busy || asleep || touched.patted
        if (touched.update(dtS, target, asleep)) {
            creature.onVoice?.('purr', 0.7)
        }
        idle.update(dtS, target, now)
        const free = !busy && !asleep && !goal && current === null
        if (idle.wants !== null && free && (!looks.dress || MANNERED.has(idle.wants))) {
            start(idle.wants, false)
        }
        idle.wants = null
        if (asleep && !busy) {
            snoreIn -= dtS
            if (snoreIn < 0) {
                snoreIn = 3.3
                creature.onVoice?.('snore', 0.45)
            }
        }
        spring.update(target, dtS)

        clearPose(out)
        addPose(out, spring.now, 1)
        walk(dtS)
        lieOnGround(dtS)
        breathe(dtS)
        gaze(dtS)
        const { shiver } = out
        if (shiver > 0.01) {
            out.roll += Math.sin(timeS * 71) * shiver * 0.014
            out.headR += Math.sin(timeS * 83 + 1) * shiver * 0.03
            out.shiftX += Math.sin(timeS * 67) * shiver * 0.0025
            out.jaw += Math.max(0, Math.sin(timeS * 78)) * shiver * 0.06
        }

        placeWhole(dtS)
        rig.apply(out, carriage)
        root.updateWorldMatrix(true, true)
        stride.heading = heading
        stride.speed = speed
        stride.turnRate = turnRate
        stride.cycle = rhythm.cycle
        stride.pace = speed / Math.max(0.01, topSpeed(1))
        stride.onStep = creature.onStep
        feet.update(dtS, stride)
        trailing.update(dtS, out, timeS, heading, speed, root.position.y)
        showFace(dtS)
        body.root.updateWorldMatrix(false, true)
        rig.headPoint(rig.faceInHead, creature.face)
        lastAt.copy(root.position)
    }

    function topSpeed(atPace: number): number {
        const size = lerp(0.45, 1, clamp01(body.size.heightM / 1.3))
        const { sad, tired, joy, fear, anger } = feeling
        const mood = 1 - sad * 0.35 - tired * 0.35 + joy * 0.12 + fear * 0.2 + anger * 0.1
        return manner.speedM * size * mood * gait.tempo * atPace
    }

    /** Where it goes: it turns first with the head, then with the body, and it leans into starting and stopping. */
    function travelOn(dtS: number): void {
        const held = creature.acting !== null || grow.x < 0.7
        const dx = goalX - root.position.x
        const dz = goalZ - root.position.z
        const far = Math.hypot(dx, dz)
        let toGo = 0
        let want = 0
        if (goal && !held) {
            toGo = wrap(Math.atan2(dx, dz) - heading)
            const top = topSpeed(pace)
            want = Math.min(top, Math.sqrt(2 * top * 1.6 * far)) * smoothstep(1.25, 0.35, Math.abs(toGo))
            if (far < 0.05 || (far < 0.3 && Math.abs(toGo) > 1)) {
                goal = false
                creature.moving = false
                want = 0
            }
        } else if (faceTo !== null && !held) {
            toGo = wrap(faceTo - heading)
            if (Math.abs(toGo) < 0.02 && Math.abs(turnRate) < 0.1) {
                faceTo = null
            }
        }
        const quick = manner.turnRadS * (0.75 + 0.25 * Math.max(1, pace)) * lerp(1, 0.7, feeling.tired)
        turnRate = damp(turnRate, clamp(toGo * 4.5, -quick, quick), 7, dtS)
        heading += turnRate * dtS
        speed = damp(speed, want, want > speed ? 3.2 : 7, dtS)
        if (speed < 0.004) {
            speed = 0
        }
        root.position.x += Math.sin(heading) * speed * dtS
        root.position.z += Math.cos(heading) * speed * dtS
        root.position.y = damp(root.position.y, groundAt(root.position.x, root.position.z), 14, dtS)
        root.rotation.y = heading
        idle.heading(clamp(toGo, -1.1, 1.1), Math.abs(toGo) > 0.12 && (goal || faceTo !== null))
        const push = (speed - speedWas) / dtS
        speedWas = speed
        lean = damp(lean, clamp(push * 0.055, -0.16, 0.14), 6, dtS)
    }

    function playLayers(dtS: number): void {
        for (const layer of layers) {
            if (layer.id === null) {
                continue
            }
            const { move, moment } = layer
            layer.timeS += dtS
            const inS = layer.timeS - layer.delayS
            if (inS < 0) {
                // It has heard you, and it is thinking about it.
                target.browL += 0.35
                target.earL += 0.3
                continue
            }
            if (inS > layer.lengthS && !layer.leaving && finish(layer, inS - layer.lengthS)) {
                continue
            }
            layer.weight = layer.leaving
                ? layer.weight - dtS / 0.24
                : Math.min(1, layer.weight + dtS / Math.min(0.16, layer.lengthS * 0.1))
            if (layer.weight <= 0) {
                layer.id = null
                layer.weight = 0
                continue
            }
            moment.u = Math.min(1, inS / layer.lengthS)
            moment.t += dtS
            clearPose(scratch)
            move.play(moment)
            layer.before = moment.u
            const w = layer.weight
            addPose(target, scratch, w * w * (3 - 2 * w))
        }
    }

    /** A move is over. It may stay as it is for a while. True if another took its place. */
    function finish(layer: Layer, pastS: number): boolean {
        if (layer === current && creature.acting === layer.id) {
            creature.acting = null
        }
        if (pastS <= (layer.move.staysS ?? 0)) {
            return false
        }
        layer.leaving = true
        if (layer === current) {
            current = null
        }
        if (!asleep) {
            return false
        }
        start('wake', false)
        return true
    }

    function walk(dtS: number): void {
        going.dtS = dtS
        going.rig = rig
        going.speed = speed
        going.walkM = topSpeed(1)
        going.turnRate = turnRate
        going.lean = lean
        GAITS[manner.gait](going, rhythm)
    }

    /** On a slope it pitches with the ground, and over a hump it stands a little higher or lower. */
    function lieOnGround(dtS: number): void {
        if (!options.heightAt || upInAir) {
            return
        }
        const { x, y, z } = root.position
        const half = body.size.radiusM * 0.6
        const dx = Math.sin(heading) * half
        const dz = Math.cos(heading) * half
        const front = groundAt(x + dx, z + dz)
        const back = groundAt(x - dx, z - dz)
        slope = damp(slope, clamp(Math.atan2(front - back, half * 2), -0.5, 0.5), 8, dtS)
        hump = damp(hump, (front + back) / 2 - y, 8, dtS)
        out.pitch -= slope * (manner.upright ? 0.25 : 0.9)
        carriage.riseM += hump * 0.6
    }

    function breathe(dtS: number): void {
        const small = clamp01(1.4 - body.size.heightM)
        const hz = 0.27 + small * 0.14 + feeling.fear * 0.7 + clamp01(speed) * 0.25 - feeling.tired * 0.05
        breathAt = (breathAt + dtS * (asleep ? 0.17 : hz)) % 1
        // In is quicker than out, with a rest between breaths.
        const chest = smoothstep(0, 0.36, breathAt) * (1 - smoothstep(0.42, 0.88, breathAt))
        const deep = 0.028 + feeling.tired * 0.014 + (asleep ? 0.024 : 0) + clamp01(speed) * 0.01
        carriage.breath = 1 + (chest - 0.35) * deep * 1.6
        out.headP -= (chest - 0.35) * deep * 1.1
        out.crouch -= (chest - 0.35) * deep * 0.8
        out.earDroop += (chest - 0.35) * 0.05
    }

    /** Eyes first. The head follows, and the eyes settle back as it arrives. */
    function gaze(dtS: number): void {
        let { yaw, pitch } = idle
        const listening = looking && !asleep
        if (listening && !idle.glancing) {
            rig.headPoint(rig.faceInHead, at)
            const dx = lookPoint.x - at.x
            const dz = lookPoint.z - at.z
            yaw = clamp(wrap(Math.atan2(dx, dz) - heading), -1.7, 1.7)
            pitch = clamp(-Math.atan2(lookPoint.y - at.y, Math.max(0.3, Math.hypot(dx, dz))), -0.8, 0.8)
        }
        const own = 1 - clamp01(out.gazeOn)
        const follow = Math.abs(yaw) > 0.3 || listening ? 0.82 : 0.4
        lookYaw.update(yaw * follow * own, 1.9, 0.8, dtS)
        lookPitch.update(pitch * 0.75 * own, 1.9, 0.8, dtS)
        carriage.lookYaw = lookYaw.x
        carriage.lookPitch = lookPitch.x
        const { face } = body
        const eyeX = lerp(out.gazeX, clamp(yaw - lookYaw.x, -0.5, 0.5), own)
        const eyeY = lerp(out.gazeY, clamp(lookPitch.x - pitch, -0.42, 0.42), own)
        sinceBlinkGaze += dtS
        if (Math.abs(eyeX - face.gaze.x) > 0.42 && sinceBlinkGaze > 1.2) {
            sinceBlinkGaze = 0
            idle.blink()
        }
        face.gaze.x = clamp(damp(face.gaze.x, eyeX, 32, dtS), -0.55, 0.55)
        face.gaze.y = clamp(damp(face.gaze.y, eyeY, 32, dtS), -0.45, 0.45)
    }

    /** Jumps, spins, falls and squash, which move the feet too. */
    function placeWhole(dtS: number): void {
        const tall = body.size.heightM
        grow.update(1, 2.6, 0.32, dtS)
        const squash = clamp(out.squash, -0.3, 0.35)
        const { x: size } = grow
        tip.scale.set(size * (1 + squash * 0.55), size * (1 - squash), size * (1 + squash * 0.55))
        tip.rotation.set(out.tipPitch, out.spin, out.tipRoll)
        const { ball } = body.size
        if (ball) {
            // About its own middle, whichever way it turns.
            const low = ball.y - clamp(out.crouch, 0, 1.04) * rig.clearM
            const pivot = turned.set(0, low, 0).applyEuler(tip.rotation)
            const [px, py, pz] = [pivot.x, pivot.y, pivot.z]
            // Its face and its belly are bare. On any other side it lies on its burrs.
            const bare = turned.set(0, -0.6, 0.8).applyEuler(tip.rotation).y
            const burrs = body.size.burrM * smoothstep(-0.55, 0.3, bare)
            tip.position.set(out.hopX * tall - px, Math.max(0, out.hop) * tall + low - py + burrs, out.hopZ * tall - pz)
            return
        }
        // A thing that rolls over rests on its side and not on its middle.
        const s = Math.abs(Math.sin(out.tipRoll))
        const c = Math.cos(out.tipRoll)
        const drop = Math.max(0, body.size.sideM * 0.92 * s, body.size.sideM * 0.92 * s - tall * 0.8 * c)
        const backM = body.size.backM * smoothstep(0.9, 1.4, -out.tipPitch)
        const sinkM = upInAir ? rig.clearM * s * 0.3 : 0
        tip.position.set(
            out.hopX * tall - Math.sin(out.tipRoll) * body.size.sideM * -0.4,
            Math.max(0, out.hop) * tall + drop + backM - sinkM,
            out.hopZ * tall,
        )
    }

    function showFace(dtS: number): void {
        const { face } = body
        const shut = idle.lid(dtS)
        const over = clamp01(asleep ? 0 : shut)
        face.lidUpper[0] = lerp(clamp(out.lidL, -0.4, 1.02), 1.02, over)
        face.lidUpper[1] = lerp(clamp(out.lidR, -0.4, 1.02), 1.02, over)
        face.lidLower[0] = clamp(out.lowL + over * 0.4, -0.4, 1.02)
        face.lidLower[1] = clamp(out.lowR + over * 0.4, -0.4, 1.02)
        face.browRaise[0] = clamp(out.browL - over * 0.12, -1, 1)
        face.browRaise[1] = clamp(out.browR - over * 0.12, -1, 1)
        face.browAngle[0] = clamp(out.angle, -1, 1)
        face.browAngle[1] = clamp(out.angle, -1, 1)
        face.smile[0] = clamp(out.smile + out.smirk, -1, 1)
        face.smile[1] = clamp(out.smile - out.smirk, -1, 1)
        face.jaw = clamp(Math.max(out.jaw, carried ? 0.16 : 0), 0, 1.1)
        face.pupil = clamp(0.5 + out.pupil + idle.pupil, 0.04, 1)
        face.blush = clamp01(out.blush)
        face.dirt = feeling.dirt
        face.grey = smoothstep(0.68, 1, age)
        const long = clamp01(out.tongue)
        body.tongue.rotation.x = long * 0.35
        const from = body.rest.get(body.tongue)
        if (from) {
            body.tongue.position.set(
                from.x,
                from.y + long * 0.04 * body.size.headM,
                from.z + long * 0.42 * body.size.headM,
            )
        }
        face.apply()
    }

    return creature
}

const turned = new Vector3()
const FEELINGS: readonly (keyof Feeling)[] = ['joy', 'fear', 'anger', 'sad', 'tired', 'dirt']

export type { ActionId }

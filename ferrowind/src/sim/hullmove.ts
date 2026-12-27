// The last part of a tick: carry a box hull through the level by its velocity, sliding on what it meets.
//
// The idea. Everything that holds the hull this tick is a half-space of allowed velocities, "do not go against this
// normal": the surface underfoot, the direction the tick started in (a slide should not turn back), and each surface
// met on the way. After a contact we want the allowed velocity nearest to the present one. In three dimensions there
// are only four places it can be: where it is already, on the boundary plane of one half-space, on the line where
// two boundaries cross, or at the corner of three, which is rest. `redirect` tries those in that order. It makes one
// pass and does not search every combination, so with several limits at work it can miss the nearest one.
//
// Around it, `slide` spends the tick's time, one sweep per stretch of straight motion, and `moveHull` compares the
// slide from where the hull stands with the same slide from as high as it could step, and keeps whichever got
// farther.
//
// Nothing here allocates: the scratch objects below are reused by every call, so a move cannot run inside another.

import type { CollisionWorld } from './collide.ts'
import { makeTrace, traceBox } from './collide.ts'
import type { Vec3 } from './math.ts'
import { v3, v3addScaled, v3copy, v3cross, v3dot, v3lenSq, v3normalize, v3scale, v3set } from './math.ts'
import { MOVE } from './tuning.ts'
import type { Actor } from './types.ts'
import { DT, EYE_HEIGHT, EYE_HEIGHT_LOW, HULL_HEIGHT, HULL_HEIGHT_LOW, HULL_RADIUS } from './types.ts'

const MAX_SWEEPS = 4
const MAX_LIMITS = 5
const REST_MPS = 1e-9
const FREE_MPS = 0.0025 // a velocity leaving a surface this fast is not held by it
const LEAN = 0.001 // share of the blocked speed handed back outward, so rounding cannot aim the hull at the surface
const SAME_SURFACE_DOT = 0.99
const UNSTICK_MPS = 0.03
const MIN_RISE_M = 0.01 // less headroom than this is no step, and less climb than this does not move the eye
const FARTHER_M2 = 1e-12 // rounding between two equal slides is not progress

// limits[0 .. limitCount - 1] are the unit normals of the half-spaces that apply now: the surface underfoot if there
// is one, the direction of travel, then the contacts in the order they were met.
const limits: Vec3[] = Array.from({ length: MAX_LIMITS }, () => v3())
let limitCount = 0

const boxMin = v3(-HULL_RADIUS, 0, -HULL_RADIUS)
const boxMax = v3(HULL_RADIUS, HULL_HEIGHT, HULL_RADIUS)
const sweep = makeTrace()
const probe = makeTrace()
const target = v3()
const arriving = v3()
const crease = v3()
const steppedPos = v3()
const steppedVel = v3()
const startPos = v3()
const startVel = v3()

/** The first limit at or after `from` that vel presses on, leaving out two that are already dealt with, or -1. */
function nextPressed(vel: Vec3, from: number, skipA: number, skipB: number): number {
    for (let i = from; i < limitCount; i++) {
        if (i !== skipA && i !== skipB && v3dot(vel, limits[i]) < FREE_MPS) return i
    }
    return -1
}

/** Puts vel on the boundary of one limit, a trace to the allowed side. */
function layOnPlane(vel: Vec3, n: Vec3): void {
    const out = v3dot(vel, n)
    v3addScaled(vel, vel, n, LEAN * Math.abs(out) - out)
}

/** Puts vel on the line two limits share, or at rest when they share none or a third limit forbids that line. */
function layOnCrease(vel: Vec3, a: number, b: number): void {
    // Opposed normals give a zero direction here, and so a zero velocity.
    v3cross(crease, limits[a], limits[b])
    v3normalize(crease, crease)
    v3scale(vel, crease, v3dot(arriving, crease))
    if (nextPressed(vel, 0, a, b) >= 0) v3set(vel, 0, 0, 0)
}

/** Moves vel toward what the limits allow. Returns the limit that did it alone, or -1 when none or several acted. */
function redirect(vel: Vec3): number {
    v3copy(arriving, vel)
    const main = nextPressed(vel, 0, -1, -1)
    if (main < 0) return -1
    layOnPlane(vel, limits[main])
    let other = nextPressed(vel, 0, main, -1)
    if (other < 0) return main
    // One pass over the further limits. After acting on one, only the main limit is checked again: if it broke, the two
    // form a crease, and that checks all the others. A limit passed earlier is not checked again, so with three
    // surfaces in one tick the result can press on one of them, or turn back. That is accepted: it is rare, the next
    // sweep still stops at any surface, and the feel of the game is tuned with it.
    while (other >= 0) {
        layOnPlane(vel, limits[other])
        if (v3dot(vel, limits[main]) < 0) {
            layOnCrease(vel, main, other)
            break
        }
        other = nextPressed(vel, other + 1, main, -1)
    }
    return -1
}

function isKnownSurface(n: Vec3): boolean {
    for (let i = 0; i < limitCount; i++) {
        if (v3dot(n, limits[i]) > SAME_SURFACE_DOT) return true
    }
    return false
}

/** Takes up a contact: changes vel to suit it. False when the hull is wedged and the move is over. */
function meet(vel: Vec3, n: Vec3, grounded: boolean): boolean {
    if (limitCount === MAX_LIMITS) {
        v3set(vel, 0, 0, 0)
        return false
    }
    if (isKnownSurface(n)) {
        // Already allowed for, so only rounding or a shallow bend brought the hull here: ease it off and go on.
        v3addScaled(vel, vel, n, UNSTICK_MPS)
        return true
    }
    const added = limitCount++
    v3copy(limits[added], n)
    const alone = redirect(vel) === added
    const speedSq = v3lenSq(vel)
    if (speedSq === 0) return false
    // From one walkable surface to the next the ground turns the hull, it does not brake it. Running flat along the
    // ground presses on it, so an ordinary ramp foot has two limits at work and does cost speed.
    if (alone && grounded && n.y >= MOVE.walkNormalY) v3scale(vel, vel, Math.sqrt(v3lenSq(arriving) / speedSq))
    return true
}

/** Moves pos by one tick of vel, changing both. Returns whether anything was touched. */
function slide(col: CollisionWorld, pos: Vec3, vel: Vec3, grounded: boolean, groundNormal: Vec3): boolean {
    limitCount = 0
    if (grounded) v3copy(limits[limitCount++], groundNormal)
    v3normalize(limits[limitCount++], vel)

    let timeLeft = DT
    for (let sweeps = 0; sweeps < MAX_SWEEPS; sweeps++) {
        v3addScaled(target, pos, vel, timeLeft)
        traceBox(col, sweep, pos, target, boxMin, boxMax)
        if (sweep.allSolid) {
            // Gravity must not pile up while the hull is stuck.
            vel.y = 0
            return true
        }
        if (sweep.fraction > 0) v3copy(pos, sweep.endpos)
        if (sweep.fraction === 1) return sweeps > 0
        timeLeft -= timeLeft * sweep.fraction
        if (!meet(vel, sweep.normal, grounded)) return true
    }
    return true
}

/**
 * Tries the tick from as high as the hull can step, into steppedPos and steppedVel, then sets it down again.
 * False when there is no room to rise or nothing to stand on below.
 */
function slideRaised(col: CollisionWorld, grounded: boolean, groundNormal: Vec3): boolean {
    v3copy(target, startPos)
    target.y += MOVE.stepHeightM
    traceBox(col, probe, startPos, target, boxMin, boxMax)
    if (probe.allSolid) return false
    const rise = probe.fraction > 0 ? probe.endpos.y - startPos.y : 0
    if (rise < MIN_RISE_M) return false

    v3copy(steppedPos, probe.endpos)
    v3copy(steppedVel, startVel)
    slide(col, steppedPos, steppedVel, grounded, groundNormal)

    v3copy(target, steppedPos)
    target.y -= rise
    traceBox(col, probe, steppedPos, target, boxMin, boxMax)
    if (probe.allSolid) return false
    if (probe.fraction > 0) v3copy(steppedPos, probe.endpos)
    if (probe.fraction === 1) return true
    if (probe.normal.y < MOVE.walkNormalY) return false
    // Set down, not run into: only the inward part goes, so a flat step costs nothing.
    const out = v3dot(steppedVel, probe.normal)
    if (out < 0) v3addScaled(steppedVel, steppedVel, probe.normal, -out)
    return true
}

/** Whether the raised slide got farther over the ground than the plain one, which ended at pos. */
function steppedFarther(pos: Vec3): boolean {
    const px = pos.x - startPos.x
    const pz = pos.z - startPos.z
    const sx = steppedPos.x - startPos.x
    const sz = steppedPos.z - startPos.z
    return sx * sx + sz * sz - (px * px + pz * pz) > FARTHER_M2
}

/** Moves the actor by one tick of its velocity: slides along surfaces and climbs steps. Writes pos, vel, eyeHeight. */
export function moveHull(col: CollisionWorld, a: Actor): void {
    if (v3lenSq(a.vel) < REST_MPS * REST_MPS) return
    boxMax.y = a.crouched ? HULL_HEIGHT_LOW : HULL_HEIGHT
    v3copy(startPos, a.pos)
    v3copy(startVel, a.vel)

    if (!slide(col, a.pos, a.vel, a.onGround, a.groundNormal)) return
    if (!slideRaised(col, a.onGround, a.groundNormal) || !steppedFarther(a.pos)) return
    v3copy(a.pos, steppedPos)
    v3copy(a.vel, steppedVel)

    // The eye stays where it was in the world and catches up later, but never sinks too far into the body. One that
    // is already lower than that is left alone.
    const climbed = a.pos.y - startPos.y
    if (climbed > MIN_RISE_M) {
        const lowest = (a.crouched ? EYE_HEIGHT_LOW : EYE_HEIGHT) - MOVE.eyeMaxLagM
        a.eyeHeight = Math.min(a.eyeHeight, Math.max(a.eyeHeight - climbed, lowest))
    }
}

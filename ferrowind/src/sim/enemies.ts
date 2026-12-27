// Enemies. Phase 1 has one kind: the practice Target, a hovering drone that never fights back. It exists to be shot,
// so everything here serves the shot: it drifts slowly enough to track but never sits still, a hit shoves it and it
// swims back, and three seconds after it dies a fresh one takes its place.
//
// The drone is a damped spring chasing a point that wanders around its home on a few slow sine waves. Because it is
// a body with a velocity and not a position read off a curve, weapon knockback (weapons.ts adds it to `vel`) works
// with no special case: a Thumper shell punts it a meter and a half, a Stitch burst leans it back.

import type { CollisionWorld } from './collide.ts'
import { makeTrace, traceBox } from './collide.ts'
import type { Vec3 } from './math.ts'
import { angleDelta, clamp, v3, v3clone, v3copy, v3dot, v3set, wrapAngle, yawOf } from './math.ts'
import { rngNext } from './math.ts'
import type { Enemy, World } from './types.ts'
import { DT, ENEMY_TARGET, TICK_HZ } from './types.ts'

/** Enemy.state for a Target. `stateTicks` counts ticks in the state: time since it appeared, or since it died. */
export const ENEMY_ACTIVE = 0
export const ENEMY_DOWN = 1

export const TARGET = {
    radiusM: 0.5,
    heightM: 1.0,
    health: 100,
    respawnTicks: 3 * TICK_HZ,
    // The wander: a slow drift you have to track, a quicker sway on top so it is never a straight line, and a bob.
    // It tops out near 0.6 m/s: at 8 m that is 4 degrees a second, a warm-up and not a fight.
    driftM: 0.5,
    swayM: 0.2,
    bobM: 0.16,
    // The spring. Damping ratio 0.7: one soft overshoot on the way home, so a shove reads as a wobble.
    springPerS2: 10,
    dampPerS: 4.4,
    // While it flinches the spring goes slack, so the shove of a hit carries before the drone fights back.
    flinchSpring: 0.3,
    turnRadPerS: 2.5, // it keeps its face on whoever is nearest
    bounce: 0.3, // speed kept when it is knocked into a wall
}

const TAU = Math.PI * 2

const goal = v3()
const end = v3()
const hullMins = v3()
const hullMaxs = v3()
const tr = makeTrace()

/**
 * Where a Target wants to be at `tick`. Frequencies with no common period, each phase a different multiple of the
 * seed: no two drones move alike, and the path is a function of the tick, so every run of a seed sees the same one.
 */
function targetGoal(out: Vec3, home: Vec3, seed: number, tick: number): Vec3 {
    const t = tick * DT
    const drift = TARGET.driftM
    const sway = TARGET.swayM
    out.x = home.x + drift * Math.sin(TAU * (0.061 * t + seed)) + sway * Math.sin(TAU * (0.173 * t + seed * 3.7))
    out.z = home.z + drift * Math.sin(TAU * (0.047 * t + seed * 2.3)) + sway * Math.sin(TAU * (0.139 * t + seed * 5.9))
    out.y = home.y + TARGET.bobM * Math.sin(TAU * (0.31 * t + seed * 7.3))
    return out
}

/**
 * Adds an enemy and announces it. `pos` is its home (for a flying kind, the bottom of its hit capsule): a Target
 * appears on its wander around that point, not on the point itself, so it never starts with a lunge.
 */
export function spawnEnemy(w: World, kind: number, pos: Vec3): Enemy {
    if (kind !== ENEMY_TARGET) throw new Error(`spawnEnemy: enemy kind ${kind} is not in the game yet`)
    const seed = rngNext(w.rng)
    const yaw = wrapAngle(seed * TAU)
    const at = targetGoal(v3(), pos, seed, w.tick)
    const e: Enemy = {
        id: w.nextId++,
        kind,
        alive: true,
        pos: at,
        prevPos: v3clone(at),
        vel: v3(),
        yaw,
        prevYaw: yaw,
        health: TARGET.health,
        maxHealth: TARGET.health,
        radius: TARGET.radiusM,
        height: TARGET.heightM,
        state: ENEMY_ACTIVE,
        stateTicks: 0,
        flinchTicks: 0,
        home: v3clone(pos),
        seed,
    }
    w.enemies.push(e)
    w.events.push({ type: 'enemySpawn', enemy: e.id, kind, pos: v3clone(at) })
    return e
}

/**
 * A dead Target comes back as a new enemy in the old one's slot. The id is new on purpose: anything still holding
 * the old id (a grapple hook, a death effect) is holding a corpse, and must not wake up attached to the newcomer.
 */
function reviveTarget(w: World, e: Enemy): void {
    e.id = w.nextId++
    e.alive = true
    e.health = e.maxHealth
    e.state = ENEMY_ACTIVE
    e.stateTicks = 0
    e.flinchTicks = 0
    targetGoal(e.pos, e.home, e.seed, w.tick)
    v3copy(e.prevPos, e.pos)
    v3set(e.vel, 0, 0, 0)
    e.prevYaw = e.yaw
    w.events.push({ type: 'enemySpawn', enemy: e.id, kind: e.kind, pos: v3clone(e.pos) })
}

function stepTarget(w: World, e: Enemy, col: CollisionWorld): void {
    if (!e.alive) {
        // weapons.ts only clears `alive`; the countdown starts on the first tick we see the body.
        if (e.state !== ENEMY_DOWN) {
            e.state = ENEMY_DOWN
            e.stateTicks = 0
        }
        if (++e.stateTicks >= TARGET.respawnTicks) reviveTarget(w, e)
        return
    }
    e.stateTicks++
    const flinching = e.flinchTicks > 0
    if (flinching) e.flinchTicks--

    targetGoal(goal, e.home, e.seed, w.tick)

    const k = flinching ? TARGET.springPerS2 * TARGET.flinchSpring : TARGET.springPerS2
    const c = TARGET.dampPerS
    const vel = e.vel
    const pos = e.pos
    vel.x += ((goal.x - pos.x) * k - vel.x * c) * DT
    vel.y += ((goal.y - pos.y) * k - vel.y * c) * DT
    vel.z += ((goal.z - pos.z) * k - vel.z * c) * DT

    // Swept, so a blast cannot put a drone through a wall or the floor: it thuds off and drifts home.
    v3set(hullMins, -e.radius, 0, -e.radius)
    v3set(hullMaxs, e.radius, e.height, e.radius)
    v3set(end, pos.x + vel.x * DT, pos.y + vel.y * DT, pos.z + vel.z * DT)
    traceBox(col, tr, pos, end, hullMins, hullMaxs)
    v3copy(pos, tr.endpos)
    if (tr.fraction < 1) {
        const into = v3dot(vel, tr.normal)
        if (into < 0) {
            const off = into * (1 + TARGET.bounce)
            vel.x -= tr.normal.x * off
            vel.y -= tr.normal.y * off
            vel.z -= tr.normal.z * off
        }
    }

    if (flinching) return
    let nearest = Infinity
    let faceX = 0
    let faceZ = 0
    const actors = w.actors
    for (let i = 0; i < actors.length; i++) {
        const a = actors[i]
        if (!a.alive) continue
        const dx = a.pos.x - pos.x
        const dy = a.pos.y - pos.y
        const dz = a.pos.z - pos.z
        const d = dx * dx + dy * dy + dz * dz
        if (d < nearest) {
            nearest = d
            faceX = dx
            faceZ = dz
        }
    }
    if (nearest < Infinity && faceX * faceX + faceZ * faceZ > 1e-6) {
        const step = TARGET.turnRadPerS * DT
        e.yaw = wrapAngle(e.yaw + clamp(angleDelta(e.yaw, yawOf(faceX, faceZ)), -step, step))
    }
}

/** One tick for every enemy. Runs after the actors have moved and fired, before projectiles fly. */
export function stepEnemies(w: World): void {
    const col = w.level.col as CollisionWorld
    const list = w.enemies
    for (let i = 0; i < list.length; i++) {
        const e = list[i]
        v3copy(e.prevPos, e.pos)
        e.prevYaw = e.yaw
        if (e.kind === ENEMY_TARGET) stepTarget(w, e, col)
    }
}

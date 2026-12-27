// The world: what exists, and the one function that moves it forward a tick. Everything that plays the game (the
// browser loop, a bot match, a replay, a metric run) calls stepWorld with one InputCmd per actor and reads the state
// and the events afterwards. Same seed and same commands give the same world, tick for tick: hashWorld proves it.

import { spawnEnemy, stepEnemies } from './enemies.ts'
import { buildGym } from './level.ts'
import { hashMix, rngMake, v3copy, v3set } from './math.ts'
import { createActor, spawnActor, stepActorMove } from './player.ts'
import type { Actor, InputCmd, Level, SpawnPoint, World } from './types.ts'
import { ENEMY_TARGET, GRAPPLE_IDLE, TICK_HZ } from './types.ts'
import { stepActorWeapons, stepProjectiles } from './weapons.ts'

/** Ticks a dead actor waits before it is put back on a spawn point: 1.5 s. */
export const RESPAWN_TICKS = Math.round(1.5 * TICK_HZ)

export type WorldOptions = {
    seed: number
    level?: Level
    actors?: { name: string; team: number }[]
}

export function makeCmd(): InputCmd {
    return { moveX: 0, moveZ: 0, yaw: 0, pitch: 0, buttons: 0, select: -1 }
}

/**
 * A new world at tick 0: actors on the level's spawn points in order, one practice Target per target spawn. With no
 * level it is the gym, and with no actors it is one Runner. The spawn events of this setup are in `events` until
 * the first step clears them.
 */
export function createWorld(opts: WorldOptions): World {
    const level = opts.level ?? buildGym()
    const w: World = {
        tick: 0,
        rng: rngMake(opts.seed),
        level,
        actors: [],
        enemies: [],
        projectiles: [],
        nextId: 1,
        events: [],
    }
    const roster = opts.actors ?? [{ name: 'Runner', team: 0 }]
    for (let i = 0; i < roster.length; i++) {
        const a = createActor(i, roster[i].name, roster[i].team)
        w.actors.push(a)
        spawnActor(w, a, level.spawns[i % level.spawns.length])
    }
    for (let i = 0; i < level.targetSpawns.length; i++) spawnEnemy(w, ENEMY_TARGET, level.targetSpawns[i])
    return w
}

// An actor with no command this tick stands still and keeps looking where it looked.
const neutral = makeCmd()

/** Advances the world one tick. cmds[i] drives actors[i]; a missing entry is neutral. */
export function stepWorld(w: World, cmds: InputCmd[]): void {
    w.events.length = 0
    w.tick++
    const actors = w.actors
    for (let i = 0; i < actors.length; i++) {
        const a = actors[i]
        v3copy(a.prevPos, a.pos)
        a.prevYaw = a.yaw
        a.prevPitch = a.pitch
        a.prevEyeHeight = a.eyeHeight
        if (!a.alive) continue
        let cmd = cmds[i]
        if (cmd === undefined) {
            cmd = neutral
            cmd.yaw = a.yaw
            cmd.pitch = a.pitch
        }
        stepActorMove(w, a, cmd)
        stepActorWeapons(w, a, cmd)
        a.prevButtons = cmd.buttons
    }
    stepEnemies(w)
    stepProjectiles(w)
    for (let i = 0; i < actors.length; i++) stepLifecycle(w, actors[i])
}

/** The kill plane, then the respawn clock. Last in the tick, so a death and its cause share one set of events. */
function stepLifecycle(w: World, a: Actor): void {
    if (a.alive) {
        if (a.pos.y >= w.level.killY) return
        a.alive = false
        a.health = 0
        a.deaths++
        // The fall is nobody's kill: no killer, no weapon.
        w.events.push({ type: 'actorDie', actor: a.id, killer: -1, weapon: -1 })
    }
    if (a.respawnTicks <= 0) {
        // First tick dead, whoever killed it: weapons.ts only clears `alive`. A body does not keep falling, and it
        // lets go of its rope.
        a.respawnTicks = RESPAWN_TICKS
        a.grapple = GRAPPLE_IDLE
        v3set(a.vel, 0, 0, 0)
        return
    }
    if (--a.respawnTicks > 0) return
    spawnActor(w, a, pickSpawn(w, a))
}

/**
 * Alone, an actor comes back where it started: after a fall the gym puts you on the same mark every time. With
 * rivals alive it is the spawn farthest from the nearest of them, so nobody appears in a line of fire.
 */
function pickSpawn(w: World, a: Actor): SpawnPoint {
    const spawns = w.level.spawns
    let best = -1
    let bestDistSq = -1
    for (let s = 0; s < spawns.length; s++) {
        const p = spawns[s].pos
        let nearestSq = Infinity
        for (let i = 0; i < w.actors.length; i++) {
            const o = w.actors[i]
            if (o === a || !o.alive || o.team === a.team) continue
            const dx = o.pos.x - p.x
            const dy = o.pos.y - p.y
            const dz = o.pos.z - p.z
            const d = dx * dx + dy * dy + dz * dz
            if (d < nearestSq) nearestSq = d
        }
        if (nearestSq === Infinity) return spawns[a.id % spawns.length]
        if (nearestSq > bestDistSq) {
            bestDistSq = nearestSq
            best = s
        }
    }
    return spawns[best]
}

const hashInt = (h: number, n: number): number => hashMix(h, n / 1024)
const hashBool = (h: number, b: boolean): number => hashMix(h, b ? 1 : 0)

/**
 * A 32-bit digest of everything that moves: the tick, the generator, every actor, enemy and projectile. Two runs
 * that agree on it after thousands of ticks took the same path; one bit of drift anywhere changes it.
 */
export function hashWorld(w: World): number {
    let h = 2166136261
    h = hashInt(h, w.tick)
    h = hashInt(h, w.rng.s & 0xffff)
    h = hashInt(h, w.rng.s >>> 16)
    h = hashInt(h, w.nextId)
    for (let i = 0; i < w.actors.length; i++) {
        const a = w.actors[i]
        h = hashBool(h, a.alive)
        h = hashMix(h, a.health)
        h = hashMix(h, a.pos.x)
        h = hashMix(h, a.pos.y)
        h = hashMix(h, a.pos.z)
        h = hashMix(h, a.vel.x)
        h = hashMix(h, a.vel.y)
        h = hashMix(h, a.vel.z)
        h = hashMix(h, a.yaw)
        h = hashMix(h, a.pitch)
        h = hashMix(h, a.eyeHeight)
        h = hashBool(h, a.onGround)
        h = hashBool(h, a.crouched)
        h = hashBool(h, a.sliding)
        h = hashBool(h, a.wallRunning)
        h = hashBool(h, a.mantling)
        h = hashInt(h, a.airJumps)
        h = hashInt(h, a.grapple)
        h = hashMix(h, a.grapplePoint.x)
        h = hashMix(h, a.grapplePoint.y)
        h = hashMix(h, a.grapplePoint.z)
        h = hashInt(h, a.weapon)
        for (let k = 0; k < a.ammo.length; k++) h = hashInt(h, a.ammo[k])
        h = hashInt(h, a.refireTicks)
        h = hashMix(h, a.charge)
        h = hashMix(h, a.bloom)
        h = hashInt(h, a.respawnTicks)
        h = hashInt(h, a.kills)
        h = hashInt(h, a.deaths)
        h = hashInt(h, a.score)
    }
    for (let i = 0; i < w.enemies.length; i++) {
        const e = w.enemies[i]
        h = hashInt(h, e.id)
        h = hashInt(h, e.kind)
        h = hashBool(h, e.alive)
        h = hashMix(h, e.health)
        h = hashMix(h, e.pos.x)
        h = hashMix(h, e.pos.y)
        h = hashMix(h, e.pos.z)
        h = hashMix(h, e.vel.x)
        h = hashMix(h, e.vel.y)
        h = hashMix(h, e.vel.z)
        h = hashMix(h, e.yaw)
        h = hashInt(h, e.state)
        h = hashInt(h, e.stateTicks)
        h = hashInt(h, e.flinchTicks)
    }
    for (let i = 0; i < w.projectiles.length; i++) {
        const p = w.projectiles[i]
        h = hashInt(h, p.id)
        h = hashInt(h, p.kind)
        h = hashBool(h, p.alive)
        h = hashMix(h, p.pos.x)
        h = hashMix(h, p.pos.y)
        h = hashMix(h, p.pos.z)
        h = hashMix(h, p.vel.x)
        h = hashMix(h, p.vel.y)
        h = hashMix(h, p.vel.z)
        h = hashInt(h, p.lifeTicks)
    }
    return h >>> 0
}

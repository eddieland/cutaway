import assert from 'node:assert/strict'
import { test } from 'node:test'

import { makeMasher, makeScriptPlayer, nextScriptCmd, RUN_STRAIGHT, runScript, scriptTicks } from '../bots/scripted.ts'
import type { CollisionWorld } from './collide.ts'
import { makeTrace, traceBox, traceRay } from './collide.ts'
import { ENEMY_ACTIVE, ENEMY_DOWN, TARGET } from './enemies.ts'
import { buildGym, GYM_SPAWN_RANGE, MAT_BEAM, MAT_PANEL } from './level.ts'
import { v3, v3addScaled, v3dist, v3lenXZ, v3sub, viewDir, yawForward } from './math.ts'
import type { InputCmd, SimEvent, World } from './types.ts'
import { BTN_FIRE, BTN_JUMP, ENEMY_TARGET, HULL_HEIGHT, HULL_RADIUS, SURF_NOWALLRUN, WEAPON_THUMPER } from './types.ts'
import { damageActor, damageEnemy } from './weapons.ts'
import { createWorld, hashWorld, makeCmd, RESPAWN_TICKS, stepWorld } from './world.ts'

const HULL_MINS = v3(-HULL_RADIUS, 0, -HULL_RADIUS)
const HULL_MAXS = v3(HULL_RADIUS, HULL_HEIGHT, HULL_RADIUS)

/** Steps `w` for `ticks` under a masher and returns the hash at every 500th tick, the last one included. */
function mash(w: World, inputSeed: number, ticks: number, also?: World): number[] {
    const next = makeMasher(inputSeed)
    const cmd = makeCmd()
    cmd.yaw = w.actors[0].yaw
    const cmds = [cmd]
    const hashes: number[] = []
    for (let i = 1; i <= ticks; i++) {
        next(cmd)
        stepWorld(w, cmds)
        // A second world stepped in between shares every module-level scratch object with the first.
        if (also !== undefined) stepWorld(also, cmds)
        if (i % 500 === 0) hashes.push(hashWorld(w))
    }
    return hashes
}

function eventsOf<T extends SimEvent['type']>(w: World, type: T): Extract<SimEvent, { type: T }>[] {
    return w.events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type)
}

// ---- determinism ---------------------------------------------------------------------------------------------------

test('two worlds with the same seed and inputs hash the same after 5,000 ticks', () => {
    const a = mash(createWorld({ seed: 7 }), 99, 5000)
    const b = mash(createWorld({ seed: 7 }), 99, 5000)
    assert.equal(a.length, 10)
    assert.deepEqual(b, a)
})

test('a world does not depend on another world stepped in between', () => {
    const alone = mash(createWorld({ seed: 7 }), 99, 2000)
    const interleaved = mash(createWorld({ seed: 7 }), 99, 2000, createWorld({ seed: 1234 }))
    assert.deepEqual(interleaved, alone)
})

test('a different seed gives a different world', () => {
    const a = mash(createWorld({ seed: 7 }), 99, 1000)
    const b = mash(createWorld({ seed: 8 }), 99, 1000)
    assert.notEqual(b[b.length - 1], a[a.length - 1])
})

test('the masher really plays: it moves, jumps, fires and switches weapons', () => {
    const w = createWorld({ seed: 7 })
    const next = makeMasher(99)
    const cmd = makeCmd()
    cmd.yaw = w.actors[0].yaw
    const seen = new Set<string>()
    let top = 0
    for (let i = 0; i < 5000; i++) {
        next(cmd)
        stepWorld(w, [cmd])
        for (const e of w.events) seen.add(e.type)
        top = Math.max(top, v3lenXZ(w.actors[0].vel))
    }
    for (const type of ['jump', 'land', 'fire', 'weaponSwitch']) assert.ok(seen.has(type), `no ${type} event`)
    assert.ok(top > 8, `top speed ${top}`)
})

// ---- stepWorld -----------------------------------------------------------------------------------------------------

test('createWorld: one Runner on the first spawn and a Target on every target spawn', () => {
    const w = createWorld({ seed: 1 })
    assert.equal(w.tick, 0)
    assert.equal(w.actors.length, 1)
    const a = w.actors[0]
    assert.equal(a.id, 0)
    assert.equal(a.alive, true)
    assert.equal(v3dist(a.pos, w.level.spawns[0].pos), 0)
    assert.equal(a.yaw, w.level.spawns[0].yaw)
    assert.equal(w.enemies.length, w.level.targetSpawns.length)
    const ids = new Set(w.enemies.map((e) => e.id))
    assert.equal(ids.size, w.enemies.length)
    for (const e of w.enemies) {
        assert.equal(e.kind, ENEMY_TARGET)
        assert.equal(e.health, 100)
        assert.equal(e.radius, 0.5)
        assert.equal(e.height, 1)
    }
    assert.equal(eventsOf(w, 'enemySpawn').length, w.enemies.length)
    assert.equal(eventsOf(w, 'actorSpawn').length, 1)
})

test('createWorld: several actors take the spawns in order', () => {
    const roster = [0, 1, 2, 3, 4].map((i) => ({ name: `bot${i}`, team: i }))
    const w = createWorld({ seed: 1, actors: roster })
    const n = w.level.spawns.length
    for (let i = 0; i < roster.length; i++) {
        assert.equal(w.actors[i].id, i)
        assert.equal(w.actors[i].name, `bot${i}`)
        assert.equal(v3dist(w.actors[i].pos, w.level.spawns[i % n].pos), 0)
    }
})

test('stepWorld: clears events, counts ticks, keeps the previous state for interpolation', () => {
    const w = createWorld({ seed: 1 })
    const a = w.actors[0]
    const cmd = makeCmd()
    cmd.yaw = a.yaw
    cmd.moveZ = 1
    for (let i = 0; i < 30; i++) stepWorld(w, [cmd])
    assert.equal(w.tick, 30)
    assert.equal(eventsOf(w, 'enemySpawn').length, 0)
    const before = { x: a.pos.x, y: a.pos.y, z: a.pos.z }
    cmd.buttons = BTN_JUMP
    stepWorld(w, [cmd])
    assert.deepEqual({ ...a.prevPos }, before)
    assert.ok(v3dist(a.prevPos, a.pos) > 0.03)
    assert.equal(a.prevButtons, BTN_JUMP)
    assert.equal(eventsOf(w, 'jump').length, 1)
    stepWorld(w, [cmd])
    assert.equal(eventsOf(w, 'jump').length, 0)
})

test('stepWorld: an actor with no command stands still and keeps its view', () => {
    const w = createWorld({
        seed: 1,
        actors: [
            { name: 'a', team: 0 },
            { name: 'b', team: 1 },
        ],
    })
    const b = w.actors[1]
    const yaw = b.yaw
    const start = { ...b.pos }
    const cmd = makeCmd()
    cmd.yaw = 1
    cmd.moveZ = 1
    for (let i = 0; i < 60; i++) stepWorld(w, [cmd])
    assert.equal(b.yaw, yaw)
    assert.ok(Math.hypot(b.pos.x - start.x, b.pos.z - start.z) < 1e-6)
    assert.ok(v3lenXZ(w.actors[0].vel) > 5)
})

// ---- death and respawn ---------------------------------------------------------------------------------------------

test('falling below killY kills, and the actor is back on its spawn 1.5 s later', () => {
    const w = createWorld({ seed: 3 })
    const a = w.actors[0]
    const cmds: InputCmd[] = []
    a.pos.y = w.level.killY - 0.5
    a.pos.x = 28
    a.pos.z = 10
    stepWorld(w, cmds)
    assert.equal(a.alive, false)
    assert.equal(a.deaths, 1)
    const die = eventsOf(w, 'actorDie')
    assert.equal(die.length, 1)
    assert.equal(die[0].actor, 0)
    assert.equal(die[0].killer, -1)
    const diedAt = w.tick
    while (!a.alive) {
        const y = a.pos.y
        stepWorld(w, cmds)
        assert.ok(w.tick - diedAt <= RESPAWN_TICKS, 'never respawned')
        if (!a.alive) assert.equal(a.pos.y, y, 'a body keeps falling')
    }
    assert.equal(w.tick - diedAt, RESPAWN_TICKS)
    assert.equal(RESPAWN_TICKS, 180)
    assert.equal(eventsOf(w, 'actorSpawn').length, 1)
    assert.equal(a.health, 100)
    assert.equal(v3dist(a.pos, w.level.spawns[0].pos), 0)
    assert.equal(v3dist(a.prevPos, a.pos), 0, 'a respawn must not interpolate from the grave')
    assert.equal(a.deaths, 1)
    // And it lives: the clock is clear, so the next tick does not kill or move it again.
    for (let i = 0; i < 400; i++) stepWorld(w, cmds)
    assert.equal(a.alive, true)
    assert.equal(a.deaths, 1)
})

test('an actor killed by damage respawns the same way', () => {
    const w = createWorld({ seed: 3 })
    const a = w.actors[0]
    const cmds: InputCmd[] = []
    stepWorld(w, cmds)
    damageActor(w, a, 500, v3(1, 0, 0), WEAPON_THUMPER, -1)
    assert.equal(a.alive, false)
    let ticks = 0
    while (!a.alive) {
        stepWorld(w, cmds)
        assert.ok(++ticks <= RESPAWN_TICKS + 1, 'never respawned')
    }
    assert.ok(ticks === RESPAWN_TICKS || ticks === RESPAWN_TICKS + 1, `respawned after ${ticks} ticks`)
    assert.equal(a.health, 100)
})

test('with a rival alive, the respawn is the spawn farthest from it', () => {
    const w = createWorld({
        seed: 3,
        actors: [
            { name: 'a', team: 0 },
            { name: 'b', team: 1 },
        ],
    })
    const [a, b] = w.actors
    const cmds: InputCmd[] = []
    a.pos.y = w.level.killY - 1
    for (let i = 0; i <= RESPAWN_TICKS; i++) stepWorld(w, cmds)
    assert.equal(a.alive, true)
    let far = 0
    for (const s of w.level.spawns) far = Math.max(far, v3dist(s.pos, b.pos))
    assert.ok(Math.abs(v3dist(a.pos, b.pos) - far) < 0.5, 'not the farthest spawn')
})

// ---- the practice target -------------------------------------------------------------------------------------------

test('a Target drifts but never strays, and never sits still', () => {
    const w = createWorld({ seed: 11 })
    const cmds: InputCmd[] = []
    const side = TARGET.driftM + TARGET.swayM
    const reach = Math.hypot(side, side, TARGET.bobM)
    const start = w.enemies.map((e) => ({ ...e.pos }))
    let fastest = 0
    for (let i = 0; i < 3600; i++) {
        stepWorld(w, cmds)
        for (const e of w.enemies) {
            const out = v3dist(e.pos, e.home)
            assert.ok(out <= reach + 0.05, `strayed ${out} m`)
            fastest = Math.max(fastest, Math.hypot(e.vel.x, e.vel.y, e.vel.z))
        }
    }
    assert.ok(fastest > 0.15 && fastest < 0.8, `fastest drift ${fastest} m/s`)
    w.enemies.forEach((e, i) => assert.ok(v3dist(e.pos, start[i]) > 0.01 || e.stateTicks > 0))
    // No two drones share a pattern.
    const [e0, e1] = w.enemies
    const d0 = v3sub(v3(), e0.pos, e0.home)
    const d1 = v3sub(v3(), e1.pos, e1.home)
    assert.ok(v3dist(d0, d1) > 0.01)
})

test('a Target is shoved by a hit, flinches, and swims home', () => {
    const w = createWorld({ seed: 11 })
    const cmds: InputCmd[] = []
    for (let i = 0; i < 10; i++) stepWorld(w, cmds)
    const e = w.enemies[0]
    const dir = v3(1, 0, 0)
    damageEnemy(w, e, 10, dir, e.pos, WEAPON_THUMPER, 0, false)
    e.vel.x += 10
    assert.ok(e.flinchTicks > 0)
    let far = 0
    for (let i = 0; i < 60; i++) {
        stepWorld(w, cmds)
        far = Math.max(far, e.pos.x - e.home.x)
    }
    assert.ok(far > 1.0 && far < 3.0, `shoved ${far} m`)
    assert.equal(e.flinchTicks, 0)
    for (let i = 0; i < 480; i++) stepWorld(w, cmds)
    assert.ok(v3dist(e.pos, e.home) < 1.0, `still ${v3dist(e.pos, e.home)} m out`)
    assert.equal(e.health, 90)
})

test('a Target knocked at a wall stops on it', () => {
    const w = createWorld({ seed: 11 })
    const cmds: InputCmd[] = []
    const e = w.enemies[3] // the one by the south wall
    e.vel.z = 60
    for (let i = 0; i < 30; i++) {
        stepWorld(w, cmds)
        assert.ok(e.pos.z + e.radius <= 25, `through the wall: z ${e.pos.z}`)
    }
})

test('a dead Target is replaced 3 s later, by its home, under a new id', () => {
    const w = createWorld({ seed: 11 })
    const cmds: InputCmd[] = []
    for (let i = 0; i < 100; i++) stepWorld(w, cmds)
    const e = w.enemies[1]
    const oldId = e.id
    damageEnemy(w, e, 150, v3(0, 0, -1), e.pos, WEAPON_THUMPER, 0, true)
    assert.equal(e.alive, false)
    assert.equal(eventsOf(w, 'enemyDie').length, 1)
    assert.equal(w.actors[0].kills, 1)
    const count = w.enemies.length
    let ticks = 0
    while (!e.alive) {
        stepWorld(w, cmds)
        ticks++
        if (!e.alive) {
            assert.equal(e.state, ENEMY_DOWN)
            assert.equal(eventsOf(w, 'enemySpawn').length, 0)
        }
        assert.ok(ticks <= 400, 'never respawned')
    }
    assert.equal(ticks, TARGET.respawnTicks)
    assert.equal(ticks, 360)
    const spawn = eventsOf(w, 'enemySpawn')
    assert.equal(spawn.length, 1)
    assert.equal(spawn[0].enemy, e.id)
    assert.notEqual(e.id, oldId)
    assert.equal(e.state, ENEMY_ACTIVE)
    assert.equal(e.health, 100)
    assert.ok(v3dist(e.pos, e.home) < 1.05, 'not back on its wander')
    assert.equal(v3dist(e.prevPos, e.pos), 0)
    assert.equal(w.enemies.length, count, 'the slot is reused')
    assert.equal(new Set(w.enemies.map((x) => x.id)).size, count)
})

// ---- the gym -------------------------------------------------------------------------------------------------------

test('gym: about 90 x 50 m under a 26 m ceiling, and the same every time', () => {
    const gym = buildGym()
    const col = gym.col as CollisionWorld
    const tr = makeTrace()
    const width = (from: number, x: number, z: number, dx: number, dz: number): number => {
        const a = traceRay(col, tr, v3(x, from, z), v3(x + dx * 200, from, z + dz * 200)).fraction * 200
        return a + traceRay(col, tr, v3(x, from, z), v3(x - dx * 200, from, z - dz * 200)).fraction * 200
    }
    assert.ok(Math.abs(width(24, 0, 0, 1, 0) - 90) < 0.01)
    assert.ok(Math.abs(width(24, 0, 0, 0, 1) - 50) < 0.01)
    traceRay(col, tr, v3(10, 1, 20), v3(10, 100, 20))
    assert.ok(Math.abs(tr.endpos.y - 26) < 0.01)
    const again = buildGym()
    assert.equal(again.brushes.length, gym.brushes.length)
    assert.deepEqual(again.brushes, gym.brushes)
    assert.deepEqual(again.targetSpawns, gym.targetSpawns)
    for (const b of gym.brushes) {
        assert.ok(b.mins.x >= gym.mins.x && b.mins.y >= gym.mins.y && b.mins.z >= gym.mins.z)
        assert.ok(b.maxs.x <= gym.maxs.x && b.maxs.y <= gym.maxs.y && b.maxs.z <= gym.maxs.z)
        assert.ok(b.mat >= 0 && b.mat <= 5)
    }
    assert.ok(gym.killY > gym.mins.y && gym.killY < -4)
})

test('gym: four spawns on open floor, the first looking down 60 m of clear straight', () => {
    const gym = buildGym()
    const col = gym.col as CollisionWorld
    const tr = makeTrace()
    assert.equal(gym.spawns.length, 4)
    for (const s of gym.spawns) {
        traceBox(col, tr, s.pos, v3(s.pos.x, s.pos.y - 0.2, s.pos.z), HULL_MINS, HULL_MAXS)
        assert.equal(tr.startSolid, false)
        assert.ok(tr.fraction < 0.01 && tr.normal.y === 1, 'a spawn floats')
        // Room to start moving: two meters clear in the direction it faces.
        const f = yawForward(v3(), s.yaw)
        traceBox(col, tr, s.pos, v3(s.pos.x + f.x * 2, s.pos.y, s.pos.z + f.z * 2), HULL_MINS, HULL_MAXS)
        assert.equal(tr.fraction, 1)
    }
    const s0 = gym.spawns[0]
    const f = yawForward(v3(), s0.yaw)
    traceBox(col, tr, s0.pos, v3(s0.pos.x + f.x * 200, s0.pos.y, s0.pos.z + f.z * 200), HULL_MINS, HULL_MAXS)
    assert.ok(tr.fraction * 200 > 60, `the straight is ${tr.fraction * 200} m`)
    // It ends at the first mantle ledge.
    assert.ok(Math.abs(gym.brushes[tr.brush].maxs.y - 1.4) < 1e-9)
})

test('gym: range targets at 8, 20 and 45 m from the firing line, each in plain sight', () => {
    const gym = buildGym()
    const col = gym.col as CollisionWorld
    const tr = makeTrace()
    const s = gym.spawns[GYM_SPAWN_RANGE].pos
    const eye = v3(s.x, s.y + 1.62, s.z)
    const want = [8, 20, 45]
    for (let i = 0; i < 3; i++) {
        const t = gym.targetSpawns[i]
        const center = v3(t.x, t.y + TARGET.heightM / 2, t.z)
        assert.ok(Math.abs(v3dist(eye, center) - want[i]) < 0.02, `target ${i} at ${v3dist(eye, center)} m`)
        assert.equal(traceRay(col, tr, eye, center).fraction, 1)
    }
    assert.ok(gym.targetSpawns.length >= 6, 'a few more along the lap')
    // Every drone has room for its whole wander, and a blast's worth more.
    const reach = TARGET.driftM + TARGET.swayM + 0.5
    for (const t of gym.targetSpawns) {
        const mins = v3(-TARGET.radiusM - reach, -0.5, -TARGET.radiusM - reach)
        const maxs = v3(TARGET.radiusM + reach, TARGET.heightM + 0.5, TARGET.radiusM + reach)
        traceBox(col, tr, t, v3(t.x, t.y + 0.01, t.z), mins, maxs)
        assert.ok(!tr.startSolid && tr.fraction === 1, `target at ${t.x}, ${t.y}, ${t.z} is cramped`)
    }
})

test('gym: the apparatus is where the brief says', () => {
    const gym = buildGym()
    const col = gym.col as CollisionWorld
    const tr = makeTrace()
    const topAt = (x: number, z: number): number => traceRay(col, tr, v3(x, 12, z), v3(x, -40, z)).endpos.y
    const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.01
    // Mantle ledges: 1.4 m, then 2.3 m more, then the deck.
    assert.ok(near(topAt(28, 20), 1.4))
    assert.ok(near(topAt(34, 20) - topAt(28, 20), 2.3))
    assert.ok(near(topAt(41, 20), 5))
    // The rocket-jump ledge: 5 m of sheer face rising from the field.
    assert.ok(near(topAt(35, 0), 5) && near(topAt(32, 0), 0))
    // The slide ramp: walkable, 18 to 22 degrees, 5 m of drop.
    traceRay(col, tr, v3(30, 12, -20), v3(30, -1, -20))
    const rampDeg = (Math.acos(tr.normal.y) * 180) / Math.PI
    assert.ok(rampDeg > 18 && rampDeg < 22 && tr.normal.x < 0, `ramp ${rampDeg}`)
    assert.ok(near(topAt(22, -20), 0) && near(topAt(37.3, -20), 5))
    // The surf pair: 55 degrees each, facing each other.
    traceRay(col, tr, v3(-43, 12, 2), v3(-43, -1, 2))
    assert.ok(Math.abs((Math.acos(tr.normal.y) * 180) / Math.PI - 55) < 0.01 && tr.normal.x > 0)
    traceRay(col, tr, v3(-36, 12, 2), v3(-36, -1, 2))
    assert.ok(Math.abs((Math.acos(tr.normal.y) * 180) / Math.PI - 55) < 0.01 && tr.normal.x < 0)
    // The trench: 3 m deep, three panels on alternating sides with faces 8 m apart, bare wall that cannot be run.
    assert.ok(near(topAt(0, -20), -3))
    const faceZ = (x: number, dz: number): number => traceRay(col, tr, v3(x, 2, -21), v3(x, 2, -21 + dz * 9)).endpos.z
    const matAt = (x: number, dz: number): number => {
        traceRay(col, tr, v3(x, 2, -21), v3(x, 2, -21 + dz * 9))
        return tr.brush < 0 ? -1 : gym.brushes[tr.brush].mat
    }
    assert.ok(near(faceZ(0, 1) - faceZ(12, -1), 8) && near(faceZ(0, 1) - faceZ(-20, -1), 8))
    assert.equal(matAt(12, -1), MAT_PANEL)
    assert.equal(matAt(0, 1), MAT_PANEL)
    assert.equal(matAt(-20, -1), MAT_PANEL)
    assert.notEqual(matAt(12, 1), MAT_PANEL)
    assert.notEqual(matAt(-20, 1), MAT_PANEL)
    traceRay(col, tr, v3(-2, 2, -21), v3(-2, 2, -30))
    assert.equal(gym.brushes[tr.brush].flags & SURF_NOWALLRUN, SURF_NOWALLRUN)
    // The north wall is one flat plane from the ramp to the landing: nothing for a slide along it to catch on.
    traceBox(col, tr, v3(44, 5, -24.6), v3(38, 5, -24.6), HULL_MINS, HULL_MAXS)
    assert.equal(tr.fraction, 1)
    traceBox(col, tr, v3(22, 0.5, -24.59), v3(-44, 0.5, -24.59), HULL_MINS, HULL_MAXS)
    assert.equal(tr.fraction, 1)
    // The kill pit has no bottom above killY, and a parapet you cannot walk over.
    assert.equal(traceRay(col, tr, v3(28, 3, 10), v3(28, gym.killY - 1, 10)).fraction, 1)
    traceBox(col, tr, v3(20, 0, 10), v3(28, 0, 10), HULL_MINS, HULL_MAXS)
    assert.ok(tr.fraction < 1 && gym.brushes[tr.brush].maxs.y > 0.46)
    // Grapple beams overhead: something to hook within 25 m of the start, the field and the deck.
    for (const from of [v3(-41, 1.6, 20), v3(-28, 1.6, -3.5), v3(40, 6.6, 0), v3(0, 1.6, 20)]) {
        let hooks = 0
        for (const b of gym.brushes) {
            if (b.mat !== MAT_BEAM) continue
            // Walk the underside of the beam a meter at a time.
            for (let x = b.mins.x + 0.5; x < b.maxs.x; x++) {
                for (let z = b.mins.z + 0.5; z < b.maxs.z; z++) {
                    const p = v3(x, b.mins.y - 0.05, z)
                    if (v3dist(from, p) <= 25 && traceRay(col, tr, from, p).fraction === 1) hooks++
                }
            }
        }
        assert.ok(hooks > 0, `no beam in reach of ${from.x}, ${from.z}`)
    }
})

// ---- scripts -------------------------------------------------------------------------------------------------------

test('scripts: segments play in order, taps last one tick, turn rates integrate', () => {
    const w = createWorld({ seed: 1 })
    const player = makeScriptPlayer({
        name: 'test',
        spawn: -1,
        segments: [
            { ticks: 3, moveZ: 1, yaw: 0.5, pitch: 0.1, tap: BTN_JUMP, select: 2 },
            { ticks: 2, moveX: -1, buttons: BTN_FIRE, turnRate: 1.2, pitchRate: -0.6 },
        ],
    })
    const cmd = makeCmd()
    const seen: InputCmd[] = []
    while (nextScriptCmd(player, w, 0, cmd)) seen.push({ ...cmd })
    assert.equal(seen.length, 5)
    assert.deepEqual(seen[0], { moveX: 0, moveZ: 1, yaw: 0.5, pitch: 0.1, buttons: BTN_JUMP, select: 2 })
    assert.deepEqual(seen[1], { moveX: 0, moveZ: 1, yaw: 0.5, pitch: 0.1, buttons: 0, select: -1 })
    assert.equal(seen[3].buttons, BTN_FIRE)
    assert.equal(seen[3].moveX, -1)
    assert.ok(Math.abs(seen[4].yaw - (0.5 + (2 * 1.2) / 120)) < 1e-12)
    assert.ok(Math.abs(seen[4].pitch - (0.1 - (2 * 0.6) / 120)) < 1e-12)
    // Over: neutral keys, the view held.
    assert.equal(cmd.buttons, 0)
    assert.equal(cmd.moveX, 0)
    assert.ok(Math.abs(cmd.yaw - seen[4].yaw) < 1e-12)
})

test('scripts: until ends a segment early, but never before its first tick', () => {
    const w = createWorld({ seed: 1 })
    const a = w.actors[0]
    const cmd = makeCmd()
    let ticks = 0
    const player = makeScriptPlayer({
        name: 'until',
        spawn: -1,
        segments: [
            // One tick: the jump it taps puts the actor in the air. Then forward until the landing. The last one is
            // over before it starts, and still gets its tick.
            { ticks: 500, tap: BTN_JUMP, until: 'air' },
            { ticks: 500, moveZ: 1, until: 'ground' },
            { ticks: 500, moveX: 1, until: (actor) => actor.pos.x > -40.9 },
        ],
    })
    cmd.yaw = a.yaw
    const jumps: number[] = []
    let landed = 0
    let strafed = 0
    while (nextScriptCmd(player, w, 0, cmd)) {
        if (ticks === 1) assert.equal(player.segment, 1)
        if (cmd.moveX === 1) strafed++
        stepWorld(w, [cmd])
        ticks++
        if (eventsOf(w, 'jump').length > 0) jumps.push(ticks)
        if (eventsOf(w, 'land').length > 0) landed = ticks
    }
    assert.deepEqual(jumps, [1])
    assert.ok(landed > 80 && landed < 90, `landed on tick ${landed}`)
    assert.equal(strafed, 1)
    assert.equal(ticks, landed + 1)
    assert.ok(a.pos.x > -40.9)
})

test('scripts: aiming at an enemy puts the crosshair on its center', () => {
    const w = createWorld({ seed: 1 })
    const a = w.actors[0]
    const player = makeScriptPlayer({ name: 'aim', spawn: -1, segments: [{ ticks: 1, aimEnemy: 4 }] })
    const cmd = makeCmd()
    nextScriptCmd(player, w, 0, cmd)
    const e = w.enemies[4]
    const eye = v3(a.pos.x, a.pos.y + a.eyeHeight, a.pos.z)
    const d = v3dist(eye, v3(e.pos.x, e.pos.y + 0.5, e.pos.z))
    const hit = v3addScaled(v3(), eye, viewDir(v3(), cmd.yaw, cmd.pitch), d)
    assert.ok(v3dist(hit, v3(e.pos.x, e.pos.y + 0.5, e.pos.z)) < 1e-6)
})

test('scripts: run-straight reaches run speed down the straight and is repeatable', () => {
    const a = runScript(createWorld({ seed: 5 }), 0, RUN_STRAIGHT)
    const b = runScript(createWorld({ seed: 5 }), 0, RUN_STRAIGHT)
    assert.equal(a.ticks, scriptTicks(RUN_STRAIGHT))
    assert.ok(a.topSpeed > 8.3 && a.topSpeed < 8.7, `top speed ${a.topSpeed}`)
    assert.ok(a.distance > 38 && a.endPos.x > -3, `went ${a.distance} m`)
    assert.ok(Math.abs(a.endPos.z - 20) < 0.01, 'left the lane')
    assert.deepEqual(b, a)
})

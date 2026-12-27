import assert from 'node:assert/strict'
import { test } from 'node:test'

import { boxBrush, buildCollision } from './collide.ts'
import type { Vec3 } from './math.ts'
import { pitchOf, rngMake, v3, v3copy, v3len, v3set, yawOf } from './math.ts'
import { createActor, eyePos, spawnActor, stepActorMove } from './player.ts'
import type { Actor, Brush, Enemy, InputCmd, Level, SimEvent, World } from './types.ts'
import {
    BTN_FIRE,
    BTN_JUMP,
    DT,
    ENEMY_TARGET,
    HULL_HEIGHT,
    PROJ_BOLT,
    TICK_HZ,
    WEAPON_COUNT,
    WEAPON_KICKSHOT,
    WEAPON_LANCE,
    WEAPON_STITCH,
    WEAPON_THUMPER,
} from './types.ts'
import {
    damageActor,
    KICKSHOT,
    kickshotFalloff,
    LANCE,
    LANCE_CHARGING,
    LANCE_LOCKED,
    lanceDamage,
    radiusDamage,
    PROJECTILES,
    resetActorWeapons,
    spawnProjectile,
    stepActorWeapons,
    stepProjectiles,
    stitchConeDeg,
    THUMPER,
    WEAPONS,
} from './weapons.ts'

// ---- harness: a flat floor, hand-placed dummies, and the weapons stepped alone or with movement -------------------

const DEG = Math.PI / 180

function near(actual: number, expected: number, tolerance: number, what: string): void {
    assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: got ${actual}, expected ${expected} +- ${tolerance}`)
}

function makeWorld(seed: number, extra: Brush[] = []): World {
    const brushes = [boxBrush(-300, -1, -300, 300, 0, 300), ...extra]
    const level: Level = {
        name: 'range',
        brushes,
        col: buildCollision(brushes),
        mins: v3(-300, -1, -300),
        maxs: v3(300, 100, 300),
        killY: -100,
        spawns: [{ pos: v3(0, 0, 0), yaw: 0 }],
        targetSpawns: [],
    }
    // A cast, so a field another module adds to World later does not break this file.
    return {
        tick: 0,
        rng: rngMake(seed),
        level,
        actors: [],
        enemies: [],
        projectiles: [],
        nextId: 1,
        events: [],
    } as World
}

function addActor(w: World, x: number, y: number, z: number, team = w.actors.length): Actor {
    const a = createActor(w.actors.length, `runner-${w.actors.length}`, team)
    w.actors.push(a)
    spawnActor(w, a, { pos: v3(x, y, z), yaw: 0 })
    resetActorWeapons(a)
    return a
}

/** A dummy the size of a person: the same capsule at every health, so the table compares weapons and nothing else. */
function addEnemy(w: World, x: number, y: number, z: number, health: number, radius = 0.45, height = 1.8): Enemy {
    const e = {
        id: w.nextId++,
        kind: ENEMY_TARGET,
        alive: true,
        pos: v3(x, y, z),
        prevPos: v3(x, y, z),
        vel: v3(),
        yaw: 0,
        prevYaw: 0,
        health,
        maxHealth: health,
        radius,
        height,
        state: 0,
        stateTicks: 0,
        flinchTicks: 0,
    } as Enemy
    w.enemies.push(e)
    return e
}

const makeCmd = (): InputCmd => ({ moveX: 0, moveZ: 0, yaw: 0, pitch: 0, buttons: 0, select: -1 })

const eyeScratch = v3()

function aimAt(a: Actor, cmd: InputCmd, x: number, y: number, z: number): void {
    eyePos(a, eyeScratch)
    cmd.yaw = yawOf(x - eyeScratch.x, z - eyeScratch.z)
    cmd.pitch = pitchOf(x - eyeScratch.x, y - eyeScratch.y, z - eyeScratch.z)
}

/** One tick of weapons and projectiles only: the actor's movement state is whatever the test set. */
function tickWeapons(w: World, a: Actor, cmd: InputCmd): SimEvent[] {
    w.events.length = 0
    w.tick++
    stepActorWeapons(w, a, cmd)
    stepProjectiles(w)
    return w.events
}

/** One tick in the world's order for one actor: move, weapons, projectiles. */
function tickFull(w: World, a: Actor, cmd: InputCmd): SimEvent[] {
    w.events.length = 0
    w.tick++
    v3copy(a.prevPos, a.pos)
    stepActorMove(w, a, cmd)
    stepActorWeapons(w, a, cmd)
    stepProjectiles(w)
    return w.events
}

/** Puts a weapon in hand and waits out its raise time. */
function equip(w: World, a: Actor, weapon: number): void {
    const cmd = makeCmd()
    cmd.select = weapon
    tickWeapons(w, a, cmd)
    cmd.select = -1
    while (a.switchTicks > 0) tickWeapons(w, a, cmd)
    assert.equal(a.weapon, weapon)
    assert.equal(a.pendingWeapon, -1)
}

function hits(events: SimEvent[]): Extract<SimEvent, { type: 'hit' }>[] {
    const out: Extract<SimEvent, { type: 'hit' }>[] = []
    for (const e of events) if (e.type === 'hit') out.push(e)
    return out
}

const count = (events: SimEvent[], type: SimEvent['type']): number => events.filter((e) => e.type === type).length

// ---- the table -----------------------------------------------------------------------------------------------------

test('the weapons table carries the FEEL.md numbers', () => {
    assert.equal(WEAPONS.length, WEAPON_COUNT)
    for (let i = 0; i < WEAPON_COUNT; i++) assert.equal(WEAPONS[i].id, i)
    assert.deepEqual(
        WEAPONS.map((d) => d.name),
        ['Stitch', 'Kickshot', 'Thumper', 'Lance'],
    )
    assert.deepEqual(
        WEAPONS.map((d) => d.ammo),
        [120, 24, 12, 12],
    )
    assert.deepEqual(
        WEAPONS.map((d) => d.intervalTicks),
        [9, 90, 96, 84],
    )
    assert.deepEqual(
        WEAPONS.map((d) => d.raiseTicks),
        [18, 24, 28, 28],
    )
    assert.deepEqual(
        WEAPONS.map((d) => d.damage),
        [10, 12, 100, 110],
    )
    assert.equal(WEAPONS[WEAPON_KICKSHOT].pellets, 1 + KICKSHOT.innerCount + KICKSHOT.outerCount)
    assert.equal(WEAPONS[WEAPON_LANCE].chargeTicks, 72)
})

test('the Stitch cone tightens with speed and opens with bloom', () => {
    near(stitchConeDeg(0, 0), 0.6, 1e-9, 'standing, first shot')
    near(stitchConeDeg(0, 1), 3.6, 1e-9, 'standing, full bloom')
    near(stitchConeDeg(8.5, 0), 0.375, 1e-9, 'run speed, first shot')
    near(stitchConeDeg(8.5, 1), 2.175, 1e-9, 'run speed, full bloom')
    near(stitchConeDeg(14, 0), 0.15, 1e-9, 'fast, first shot')
    near(stitchConeDeg(30, 1), 0.75, 1e-9, 'fast, full bloom')

    // FEEL: standing, the tenth shot leaves a 2.1 degree cone.
    const w = makeWorld(1)
    const a = addActor(w, 0, 0, 0)
    const cmd = makeCmd()
    cmd.buttons = BTN_FIRE
    let shots = 0
    while (shots < 9) shots += count(tickWeapons(w, a, cmd), 'fire')
    while (a.refire[WEAPON_STITCH] > 1) tickWeapons(w, a, cmd)
    tickWeapons(w, a, makeCmd())
    near(stitchConeDeg(0, a.bloom), 2.1, 0.05, 'cone going into the tenth shot')
    for (let i = 0; i < TICK_HZ; i++) tickWeapons(w, a, makeCmd())
    assert.equal(a.bloom, 0, 'bloom is gone a second after the last shot')
})

// ---- time to kill --------------------------------------------------------------------------------------------------

const RANGE_M = 10
const MOVE_SPEED = 14

type TtkCase = {
    name: string
    weapon: number
    moving: boolean
    head: boolean
    /** One trigger pull in four is thrown away: the 75 percent accuracy bot of FEEL's acceptance band. */
    sloppy: boolean
}

type TtkResult = { seconds: number; shots: number }

function runTtk(c: TtkCase, health: number, seed: number): TtkResult {
    const w = makeWorld(seed)
    const a = addActor(w, 0, 0, RANGE_M)
    const e = addEnemy(w, 0, 0, 0, health)
    equip(w, a, c.weapon)
    const cmd = makeCmd()
    let angle = Math.PI / 2
    let pulls = 0
    let shots = 0
    const start = w.tick
    for (let i = 0; i < 3000; i++) {
        if (c.moving) {
            // A strafing circle around the dummy: 14 m/s across the line of fire, the range held at 10 m.
            angle += (MOVE_SPEED / RANGE_M) * DT
            v3set(a.pos, Math.cos(angle) * RANGE_M, 0, Math.sin(angle) * RANGE_M)
            v3set(a.vel, -Math.sin(angle) * MOVE_SPEED, 0, Math.cos(angle) * MOVE_SPEED)
        } else {
            v3set(a.vel, 0, 0, 0)
        }
        a.onGround = true
        aimAt(a, cmd, e.pos.x, e.pos.y + e.height * (c.head ? 0.875 : 0.5), e.pos.z)
        // The Lance bot lets go for one tick the moment the charge is full; everything else holds the trigger.
        const full = c.weapon === WEAPON_LANCE && a.lanceState === LANCE_CHARGING && a.charge >= 1
        cmd.buttons = full ? 0 : BTN_FIRE
        const readyNext = a.switchTicks === 0 && a.refire[c.weapon] <= 1 && c.weapon !== WEAPON_LANCE
        if (c.sloppy && (readyNext || full) && pulls % 4 === 3) cmd.yaw += 25 * DEG
        const events = tickWeapons(w, a, cmd)
        for (const ev of events) {
            if (ev.type === 'fire') {
                shots++
                pulls++
            }
            if (ev.type === 'enemyDie') return { seconds: (w.tick - 1 - start) / TICK_HZ, shots }
        }
        if (a.ammo[c.weapon] === 0 && a.refire[c.weapon] === 0) a.ammo[c.weapon] = WEAPONS[c.weapon].ammo
    }
    assert.fail(`${c.name}: no kill against ${health} health`)
}

function meanTtk(c: TtkCase, health: number): TtkResult {
    const seeds = 32
    let seconds = 0
    let shots = 0
    for (let seed = 1; seed <= seeds; seed++) {
        const r = runTtk(c, health, seed * 7919)
        seconds += r.seconds
        shots += r.shots
    }
    return { seconds: seconds / seeds, shots: shots / seeds }
}

const HEALTHS = [100, 180, 400]
const FLIGHT_S = RANGE_M / THUMPER.speed

// FEEL.md section 3, "Time to kill with perfect aim". The table counts from the trigger press and ignores a shell's
// flight, so the Thumper rows add it. At 10 m the Kickshot's pattern is wider than the dummy: the 7-of-10 row.
const TTK_CASES: { c: TtkCase; target: number[] | null; row: string }[] = [
    {
        c: { name: 'Stitch, standing', weapon: WEAPON_STITCH, moving: false, head: false, sloppy: false },
        target: [0.68, 1.27, 2.92],
        row: 'Stitch, body',
    },
    {
        c: { name: 'Stitch, 14 m/s', weapon: WEAPON_STITCH, moving: true, head: false, sloppy: false },
        target: [0.68, 1.27, 2.92],
        row: 'Stitch, body',
    },
    {
        c: { name: 'Stitch, 14 m/s, crits', weapon: WEAPON_STITCH, moving: true, head: true, sloppy: false },
        target: [0.45, 0.82, 1.95],
        row: 'Stitch, crits',
    },
    {
        c: { name: 'Kickshot, standing', weapon: WEAPON_KICKSHOT, moving: false, head: false, sloppy: false },
        target: [0.75, 1.5, 3.0],
        row: 'Kickshot, 7 of 10',
    },
    {
        c: { name: 'Kickshot, 14 m/s', weapon: WEAPON_KICKSHOT, moving: true, head: false, sloppy: false },
        target: [0.75, 1.5, 3.0],
        row: 'Kickshot, 7 of 10',
    },
    {
        c: { name: 'Thumper, standing', weapon: WEAPON_THUMPER, moving: false, head: false, sloppy: false },
        target: [0 + FLIGHT_S, 0.8 + FLIGHT_S, 2.4 + FLIGHT_S],
        row: 'Thumper, direct, plus flight',
    },
    {
        c: { name: 'Thumper, 14 m/s', weapon: WEAPON_THUMPER, moving: true, head: false, sloppy: false },
        target: [0 + FLIGHT_S, 0.8 + FLIGHT_S, 2.4 + FLIGHT_S],
        row: 'Thumper, direct, plus flight',
    },
    {
        c: { name: 'Lance, standing', weapon: WEAPON_LANCE, moving: false, head: false, sloppy: false },
        target: [0.6, 1.9, 4.5],
        row: 'Lance, full, standing',
    },
    {
        // Not a FEEL row: 110 x 1.375 = 151 a shot, so one, two and three shots.
        c: { name: 'Lance, 14 m/s', weapon: WEAPON_LANCE, moving: true, head: false, sloppy: false },
        target: [0.6, 1.9, 3.2],
        row: 'derived: 151 a shot',
    },
    {
        c: { name: 'Lance, 14 m/s, crits', weapon: WEAPON_LANCE, moving: true, head: true, sloppy: false },
        target: [0.6, 0.6, 1.9],
        row: 'Lance, full, 14 m/s, crit',
    },
    {
        c: { name: 'Stitch, 14 m/s, 75% bot', weapon: WEAPON_STITCH, moving: true, head: false, sloppy: true },
        target: null,
        row: 'acceptance band',
    },
    {
        c: { name: 'Kickshot, 14 m/s, 75% bot', weapon: WEAPON_KICKSHOT, moving: true, head: false, sloppy: true },
        target: null,
        row: 'acceptance band',
    },
    {
        c: { name: 'Thumper, 14 m/s, 75% bot', weapon: WEAPON_THUMPER, moving: true, head: false, sloppy: true },
        target: null,
        row: 'acceptance band',
    },
    {
        c: { name: 'Lance, 14 m/s, 75% bot', weapon: WEAPON_LANCE, moving: true, head: false, sloppy: true },
        target: null,
        row: 'acceptance band',
    },
]

test('time to kill at 10 m is within 15 percent of the FEEL.md table', () => {
    const lines: string[] = []
    const pad = (s: string, n: number): string => s + ' '.repeat(Math.max(0, n - s.length))
    lines.push(`${pad('case', 28)}${pad('100 health', 24)}${pad('180 health', 24)}${pad('400 health', 24)}FEEL row`)
    const failures: string[] = []
    const band = [
        [0.5, 1.0],
        [1.0, 1.8],
        [2.4, 4.0],
    ]
    const inBand = [false, false, false]
    for (const { c, target, row } of TTK_CASES) {
        let line = pad(c.name, 28)
        for (let h = 0; h < HEALTHS.length; h++) {
            const r = meanTtk(c, HEALTHS[h])
            const got = `${r.seconds.toFixed(2)} s (${r.shots.toFixed(1)})`
            if (target === null) {
                line += pad(got, 24)
                if (r.seconds >= band[h][0] && r.seconds <= band[h][1]) inBand[h] = true
                continue
            }
            const want = target[h]
            line += pad(`${got} / ${want.toFixed(2)}`, 24)
            // Six ticks of absolute slack, for the rows whose target is one shot and a short flight.
            const off = Math.abs(r.seconds - want)
            if (off > want * 0.15 && off > 0.05) failures.push(`${c.name} vs ${HEALTHS[h]}: ${got}, FEEL ${want}`)
        }
        lines.push(line + row)
    }
    console.log(
        `\nTime to kill at ${RANGE_M} m, mean of 32 seeds: measured (shots) / FEEL target\n${lines.join('\n')}\n`,
    )
    assert.deepEqual(failures, [])
    assert.deepEqual(inBand, [true, true, true], 'a 75% bot kills each health inside the acceptance band')
})

test('the Kickshot one-shots a 100 health enemy inside 6 m, and fades with range', () => {
    for (let seed = 1; seed <= 16; seed++) {
        const w = makeWorld(seed)
        const a = addActor(w, 0, 0, 5.5)
        const e = addEnemy(w, 0, 0, 0, 100)
        equip(w, a, WEAPON_KICKSHOT)
        const cmd = makeCmd()
        aimAt(a, cmd, 0, 0.9, 0)
        cmd.buttons = BTN_FIRE
        const events = tickWeapons(w, a, cmd)
        assert.equal(count(events, 'tracer'), 10, 'a tracer for every pellet')
        assert.equal(e.alive, false, `seed ${seed}: all ten pellets land`)
        assert.equal(count(events, 'enemyDie'), 1)
    }
    near(kickshotFalloff(0), 1, 1e-9, 'point blank')
    near(kickshotFalloff(8), 1, 1e-9, 'full to 8 m')
    near(kickshotFalloff(25), 0.35, 1e-9, '35% at 25 m')
    near(kickshotFalloff(100), 0.35, 1e-9, 'flat beyond')

    // A tough dummy takes every pellet: 120 up close.
    const w = makeWorld(3)
    const a = addActor(w, 0, 0, 4)
    const e = addEnemy(w, 0, 0, 0, 1000)
    equip(w, a, WEAPON_KICKSHOT)
    const cmd = makeCmd()
    aimAt(a, cmd, 0, 0.9, 0)
    cmd.buttons = BTN_FIRE
    const events = tickWeapons(w, a, cmd)
    assert.equal(hits(events).length, 10)
    near(1000 - e.health, 120, 1e-9, 'ten pellets of 12')
    assert.ok(e.flinchTicks > 0, 'a hit enemy flinches')
    assert.ok(e.vel.z < 0, 'and is pushed along the shot')
})

// ---- movement hooks ------------------------------------------------------------------------------------------------

test('Kickshot recoil moves the shooter: 3 on the ground, 7 in the air, 4.2 after that', () => {
    const w = makeWorld(5)
    const a = addActor(w, 0, 0, 0)
    equip(w, a, WEAPON_KICKSHOT)
    const cmd = makeCmd()
    cmd.buttons = BTN_FIRE

    // On the ground, looking level down -Z: thrown back along +Z.
    a.onGround = true
    v3set(a.vel, 0, 0, 0)
    tickWeapons(w, a, cmd)
    near(a.vel.z, KICKSHOT.kickGround, 1e-9, 'ground kick')
    near(a.vel.x, 0, 1e-9, 'no sideways kick')

    // In the air: the first blast is the big one, the next is smaller, and landing restores it.
    const blast = (): number => {
        while (a.refire[WEAPON_KICKSHOT] > 1) tickWeapons(w, a, makeCmd())
        v3set(a.vel, 0, 0, 0)
        tickWeapons(w, a, cmd)
        return v3len(a.vel)
    }
    a.onGround = false
    near(blast(), KICKSHOT.kickAir, 1e-9, 'first air blast')
    near(blast(), KICKSHOT.kickAirRepeat, 1e-9, 'second air blast')
    near(blast(), KICKSHOT.kickAirRepeat, 1e-9, 'third air blast')
    a.onGround = true
    tickWeapons(w, a, makeCmd())
    a.onGround = false
    near(blast(), KICKSHOT.kickAir, 1e-9, 'first air blast after landing')

    // A wall counts as touching down too.
    a.wallRunning = true
    near(blast(), KICKSHOT.kickAir, 1e-9, 'blast on a wall')
    near(blast(), KICKSHOT.kickAir, 1e-9, 'and again on the wall')
    a.wallRunning = false

    // Forward it is a soft brake: the kick opposes the view, and only 40% of it lands against your own travel.
    while (a.refire[WEAPON_KICKSHOT] > 1) tickWeapons(w, a, makeCmd())
    a.onGround = true
    tickWeapons(w, a, makeCmd())
    a.onGround = false
    v3set(a.vel, 0, 0, -15)
    tickWeapons(w, a, cmd)
    near(a.vel.z, -15 + KICKSHOT.kickAir * KICKSHOT.brakeKeep, 1e-9, 'air brake')
})

test('a Kickshot blast along your own velocity keeps the run; backward and sideways are whole under the cap', () => {
    const w = makeWorld(5)
    const a = addActor(w, 0, 0, 0)
    equip(w, a, WEAPON_KICKSHOT)
    const fire = makeCmd()
    fire.buttons = BTN_FIRE
    // First blast of an airtime, looking level down -Z, with the given velocity.
    const blast = (vx: number, vz: number): void => {
        while (a.refire[WEAPON_KICKSHOT] > 1) tickWeapons(w, a, makeCmd())
        a.onGround = true
        tickWeapons(w, a, makeCmd())
        a.onGround = false
        v3set(a.vel, vx, 0, vz)
        tickWeapons(w, a, fire)
    }

    blast(0, -14.5)
    assert.ok(Math.hypot(a.vel.x, a.vel.z) >= 11, `forward at 14.5 m/s leaves ${Math.hypot(a.vel.x, a.vel.z)}`)
    near(a.vel.z, -14.5 + KICKSHOT.kickAir * KICKSHOT.brakeKeep, 1e-9, 'forward keeps 40% of the kick')

    // Under boostCapMps the kick lands whole.
    blast(0, 8.5)
    near(a.vel.z, 8.5 + KICKSHOT.kickAir, 1e-9, 'backward is the whole boost')

    blast(8.5, 0)
    near(a.vel.x, 8.5, 1e-9, 'sideways: travel untouched')
    near(a.vel.z, KICKSHOT.kickAir, 1e-9, 'sideways: the whole kick')

    // Past it, only the share that fits: 14.5 + 7.0 would be 21.5.
    const cap = KICKSHOT.boostCapMps
    blast(0, 14.5)
    near(a.vel.z, cap, 1e-9, 'backward stops at the cap')

    blast(14.5, 0)
    near(a.vel.x, 14.5, 1e-9, 'sideways at 14.5: travel untouched')
    near(Math.hypot(a.vel.x, a.vel.z), cap, 1e-9, 'sideways at 14.5: the kick is cut to the cap')

    // A shooter already past the cap gains nothing and loses nothing.
    blast(0, 20)
    near(a.vel.z, 20, 1e-9, 'backward at 20 m/s adds no speed')
})

test('a held Kickshot back-blast chain does not run away: under 17 m/s after 6 s', () => {
    const w = makeWorld(5)
    const a = addActor(w, 0, 0, 0)
    equip(w, a, WEAPON_KICKSHOT)
    const cmd = makeCmd()
    cmd.yaw = Math.PI
    cmd.buttons = BTN_FIRE | BTN_JUMP
    let peak = 0
    let shots = 0
    for (let i = 0; i < 6 * TICK_HZ; i++) {
        shots += count(tickFull(w, a, cmd), 'fire')
        peak = Math.max(peak, Math.hypot(a.vel.x, a.vel.z))
    }
    const end = Math.hypot(a.vel.x, a.vel.z)
    console.log(`Kickshot chain: ${shots} shots, ${end.toFixed(2)} m/s after 6 s, peak ${peak.toFixed(2)} m/s`)
    assert.ok(shots >= 6, `the trigger kept firing: ${shots} shots`)
    assert.ok(end > KICKSHOT.kickAir, `the chain still boosts: ${end}`)
    assert.ok(peak < 17, `peak horizontal speed ${peak}`)
})

test('the shotgun jump: a Kickshot blast at the floor lifts the shooter about 1.2 m', () => {
    const w = makeWorld(6)
    const a = addActor(w, 0, 0, 0)
    equip(w, a, WEAPON_KICKSHOT)
    const idle = makeCmd()
    idle.pitch = -89 * DEG
    for (let i = 0; i < 30; i++) tickFull(w, a, idle)
    assert.ok(a.onGround, 'standing before the shot')
    const y0 = a.pos.y
    const cmd = makeCmd()
    cmd.pitch = -89 * DEG
    cmd.buttons = BTN_FIRE
    tickFull(w, a, cmd)
    let apex = 0
    for (let i = 0; i < 80; i++) {
        tickFull(w, a, idle)
        apex = Math.max(apex, a.pos.y - y0)
    }
    console.log(`shotgun jump apex ${apex.toFixed(2)} m (FEEL: 1.2 m)`)
    near(apex, 1.22, 0.15, 'shotgun jump apex')
})

type JumpKind = 'plain' | 'together' | 'timed'

/**
 * Height gained looking straight down: a plain jump, a jump with a Thumper shell fired on the same tick, or the
 * shell first and the jump on the tick after it bursts (the coyote window lets the two stack in full).
 */
function jumpApex(kind: JumpKind): { apex: number; health: number } {
    const w = makeWorld(7)
    const a = addActor(w, 0, 0, 0)
    equip(w, a, WEAPON_THUMPER)
    const cmd = makeCmd()
    cmd.pitch = -89 * DEG
    for (let i = 0; i < 30; i++) tickFull(w, a, cmd)
    assert.ok(a.onGround, 'standing before the jump')
    const y0 = a.pos.y
    let apex = 0
    let jumpAt = kind === 'timed' ? -1 : 0
    for (let i = 0; i < 300; i++) {
        cmd.buttons = (i === 0 && kind !== 'plain' ? BTN_FIRE : 0) | (i === jumpAt ? BTN_JUMP : 0)
        const events = tickFull(w, a, cmd)
        if (kind === 'timed' && jumpAt < 0 && count(events, 'explosion') > 0) jumpAt = i + 1
        apex = Math.max(apex, a.pos.y - y0)
    }
    return { apex, health: a.health }
}

test('a rocket jump gains height for a little health', () => {
    const plain = jumpApex('plain')
    const together = jumpApex('together')
    const timed = jumpApex('timed')
    const cost = (r: { health: number }): string => (100 - r.health).toFixed(1)
    console.log(
        `jump apex ${plain.apex.toFixed(2)} m; rocket jump, jump and shot together: ${together.apex.toFixed(2)} m ` +
            `for ${cost(together)} health; shot first, jump as it bursts: ${timed.apex.toFixed(2)} m ` +
            `for ${cost(timed)} health (FEEL: 5.5 to 6.5 m for 14 to 15)`,
    )
    near(plain.apex, 1.19, 0.05, 'plain jump apex')
    assert.equal(plain.health, 100)
    // Pressed together, the shell needs 7 ticks to reach the floor and the jump is 0.37 m up by then: less push.
    assert.ok(together.apex > plain.apex + 3, `the rocket adds at least 3 m: ${together.apex}`)
    assert.ok(together.health >= 80 && together.health < 90, `self damage is small: ${cost(together)}`)
    // Timed, it is FEEL's rocket jump: the full push at the feet, and the jump on top.
    assert.ok(timed.apex >= 5.5 && timed.apex <= 6.5, `timed rocket jump apex in FEEL's band: ${timed.apex}`)
    assert.ok(100 - timed.health >= 14 && 100 - timed.health <= 15.5, `for 14 to 15 health: ${cost(timed)}`)
})

test('Lance damage grows with charge and with the shooter speed', () => {
    near(lanceDamage(0, 0), 40, 1e-9, 'no charge')
    near(lanceDamage(1, 0), 110, 1e-9, 'full charge, standing')
    near(lanceDamage(1, 8), 110, 1e-9, 'no bonus at run speed')
    near(lanceDamage(1, 14), 151.25, 1e-9, 'x1.375 at 14 m/s')
    near(lanceDamage(1, 20), 192.5, 1e-9, 'x1.75 at 20 m/s')
    near(lanceDamage(1, 40), 192.5, 1e-9, 'capped')
    // Half a charge kills a 100 health runner only when the shooter is moving.
    assert.ok(lanceDamage(0.5, 14) >= 100, `half charge at 14 m/s: ${lanceDamage(0.5, 14)}`)
    assert.ok(lanceDamage(0.5, 0) < 100, `half charge standing: ${lanceDamage(0.5, 0)}`)

    const fullChargeHit = (speed: number): number => {
        const w = makeWorld(9)
        const a = addActor(w, 0, 0, 20)
        addEnemy(w, 0, 0, 0, 10000)
        equip(w, a, WEAPON_LANCE)
        const cmd = makeCmd()
        aimAt(a, cmd, 0, 0.9, 0)
        v3set(a.vel, speed, 0, 0)
        cmd.buttons = BTN_FIRE
        let starts = 0
        for (let i = 0; i < 72; i++) starts += count(tickWeapons(w, a, cmd), 'chargeStart')
        assert.equal(starts, 1, 'one chargeStart')
        assert.equal(a.charge, 1, 'full after 72 ticks')
        cmd.buttons = 0
        const events = tickWeapons(w, a, cmd)
        const h = hits(events)
        assert.equal(h.length, 1)
        assert.equal(a.charge, 0)
        return h[0].damage
    }
    let last = 0
    for (const [speed, want] of [
        [0, 110],
        [8, 110],
        [11, 130.625],
        [14, 151.25],
        [20, 192.5],
    ]) {
        const got = fullChargeHit(speed)
        near(got, want, 1e-6, `full charge at ${speed} m/s`)
        assert.ok(got >= last)
        last = got
    }
})

test('the Lance: a tap still fires, a held charge fires by itself, and the beam pierces four', () => {
    const w = makeWorld(10)
    const a = addActor(w, 0, 0, 30)
    const row = [0, 1, 2, 3, 4].map((i) => addEnemy(w, 0, 0, 20 - i * 3, 10000))
    equip(w, a, WEAPON_LANCE)
    // A line that crosses all five bodies below the crit zone and above the floor.
    const hold = makeCmd()
    aimAt(a, hold, 0, 1.2, 20)
    hold.buttons = BTN_FIRE
    const idle = makeCmd()
    aimAt(a, idle, 0, 1.2, 20)

    // A one-tick tap charges on to the minimum and fires there.
    tickWeapons(w, a, hold)
    let fired = -1
    let events: SimEvent[] = []
    for (let i = 1; i < 40 && fired < 0; i++) {
        events = tickWeapons(w, a, idle)
        if (count(events, 'fire') > 0) fired = i
    }
    assert.equal(fired, Math.ceil(LANCE.chargeMin * 72) - 1, 'the tap fires when the charge reaches the minimum')
    const tap = hits(events)
    assert.equal(tap.length, LANCE.pierce, 'four bodies, not five')
    assert.equal(row[4].health, 10000, 'the fifth is untouched')
    near(tap[0].damage, lanceDamage(15 / 72, 0), 1e-6, 'tap damage')
    assert.equal(count(events, 'tracer'), 1)
    assert.equal(a.ammo[WEAPON_LANCE], WEAPONS[WEAPON_LANCE].ammo - 1)

    // Recovery: holding through it starts the next charge the tick it ends.
    let ticks = 0
    while (a.lanceState !== LANCE_CHARGING) {
        tickWeapons(w, a, hold)
        ticks++
        assert.ok(ticks < 200)
    }
    assert.equal(ticks, WEAPONS[WEAPON_LANCE].intervalTicks, 'charging starts after the recovery')

    // Held: full at 72, then it goes off by itself after the hold limit and wants a fresh press.
    let auto = -1
    for (let i = 1; i < 400 && auto < 0; i++) if (count(tickWeapons(w, a, hold), 'fire') > 0) auto = i
    assert.equal(auto, 71 + LANCE.holdTicks, 'full on tick 71, then it goes off after the hold limit')
    assert.equal(a.lanceState, LANCE_LOCKED)
    for (let i = 0; i < 200; i++)
        assert.equal(count(tickWeapons(w, a, hold), 'chargeStart'), 0, 'no charge while locked')
    tickWeapons(w, a, idle)
    assert.equal(count(tickWeapons(w, a, hold), 'chargeStart'), 1, 'a fresh press charges again')

    // Switching away drops the charge.
    for (let i = 0; i < 30; i++) tickWeapons(w, a, hold)
    assert.ok(a.charge > 0.3)
    const swap = makeCmd()
    swap.select = WEAPON_STITCH
    tickWeapons(w, a, swap)
    assert.equal(a.charge, 0)
    assert.equal(a.weapon, WEAPON_STITCH)
})

test('a wall stops the Lance and every other shot', () => {
    for (const weapon of [WEAPON_STITCH, WEAPON_KICKSHOT, WEAPON_LANCE, WEAPON_THUMPER]) {
        const w = makeWorld(11, [boxBrush(-5, 0, 4, 5, 6, 5)])
        const a = addActor(w, 0, 0, 12)
        const e = addEnemy(w, 0, 0, 0, 100)
        equip(w, a, weapon)
        const cmd = makeCmd()
        aimAt(a, cmd, 0, 0.9, 0)
        cmd.buttons = BTN_FIRE
        let impacts = 0
        for (let i = 0; i < 120; i++) {
            if (weapon === WEAPON_LANCE && a.charge >= 1) cmd.buttons = 0
            const events = tickWeapons(w, a, cmd)
            for (const ev of events) {
                if (ev.type !== 'impact') continue
                impacts++
                near(ev.pos.z, 5, 0.01, 'impact on the near face of the wall')
                near(ev.normal.z, 1, 1e-9, 'impact normal faces the shooter')
            }
        }
        assert.ok(impacts > 0, `weapon ${weapon} marks the wall`)
        assert.equal(e.health, 100, `weapon ${weapon} does not reach through the wall`)
    }
})

// ---- the Thumper ---------------------------------------------------------------------------------------------------

test('a Thumper shell flies at 30 m/s, hits for 100 and pops its target up', () => {
    const w = makeWorld(12)
    const a = addActor(w, 0, 0, 15)
    const e = addEnemy(w, 0, 0, 0, 300)
    const bystander = addEnemy(w, 2, 0, 0, 300)
    const far = addEnemy(w, 6, 0, 0, 300)
    equip(w, a, WEAPON_THUMPER)
    const cmd = makeCmd()
    aimAt(a, cmd, 0, 1.0, 0)
    cmd.buttons = BTN_FIRE
    let events = tickWeapons(w, a, cmd)
    assert.equal(count(events, 'fire'), 1)
    assert.equal(w.projectiles.filter((p) => p.alive).length, 1)
    const shell = w.projectiles[0]
    near(v3len(shell.vel), THUMPER.speed, 0.05, 'shell speed')
    cmd.buttons = 0
    let ticks = 1
    while (shell.alive) {
        events = tickWeapons(w, a, cmd)
        ticks++
        assert.ok(ticks < 200)
    }
    near(ticks / TICK_HZ, (15 - e.radius) / THUMPER.speed, 0.03, 'flight time')
    assert.equal(count(events, 'explosion'), 1)
    const h = hits(events)
    const direct = h.find((x) => x.enemy === e.id)
    const splash = h.find((x) => x.enemy === bystander.id)
    assert.ok(direct !== undefined && splash !== undefined)
    assert.equal(direct.damage, 100, 'direct hit')
    assert.equal(e.health, 200, 'the direct target takes no splash on top')
    assert.ok(e.vel.y > 0.5, `popped up, even at a mass of 3: ${e.vel.y}`)
    assert.ok(e.vel.z < -2, 'and thrown along the flight')
    // The bystander's center is about 2.1 m from the blast: 80 x (1 - 2.1 / 3.5).
    assert.ok(splash.damage > 25 && splash.damage < 45, `splash falls with distance: ${splash.damage}`)
    assert.ok(bystander.vel.x > 0, 'splash throws away from the blast')
    assert.equal(far.health, 300, 'nothing beyond the radius')
    assert.equal(a.health, 100, 'the shooter is out of range')
})

test('splash needs a clear line, hurts its owner a little and teammates not at all', () => {
    const w = makeWorld(13, [boxBrush(1, 0, -3, 1.2, 4, 3)])
    const a = addActor(w, -1, 0, 0, 1)
    const mate = addActor(w, 0, 0, 1, 1)
    const foe = addActor(w, 0, 0, -1.5, 2)
    const hidden = addEnemy(w, 2.2, 0, 0, 100)
    const open = addEnemy(w, -2, 0, 1.5, 100)
    w.events.length = 0
    radiusDamage(w, v3(0, 0.05, 0), THUMPER.splashRadiusM, THUMPER.splashDamage, 10, WEAPON_THUMPER, a.id)
    assert.equal(hidden.health, 100, 'the wall shields the hidden one')
    assert.ok(open.health < 100, 'the one in the open is hurt')
    assert.ok(a.health < 100 && a.health >= 100 - THUMPER.selfDamageMax, `own blast, a quarter: ${a.health}`)
    assert.equal(mate.health, 100, 'a teammate is not hurt')
    assert.ok(v3len(mate.vel) > 1, 'but is thrown')
    assert.ok(foe.health < 60, `the other team takes the full splash: ${foe.health}`)
    assert.ok(a.vel.x < 0 && a.vel.y > 0, 'the owner is thrown up and away')
    // The owner is pushed by the self value, 12, where another actor at the same distance gets 10.
    near(v3len(a.vel) / v3len(mate.vel), THUMPER.selfKnockback / 10, 1e-6, 'self knockback is stronger')
    assert.equal(count(w.events, 'explosion'), 1)
    assert.equal(count(w.events, 'actorHurt'), 2)
    assert.equal(hits(w.events).filter((x) => x.victim === a.id).length, 0, 'no hit marker for hurting yourself')
})

test('an enemy bolt hurts actors and flies through other enemies; dead shells give their slot back', () => {
    const w = makeWorld(18)
    const a = addActor(w, 0, 0, 0)
    const inTheWay = addEnemy(w, 0, 0, 5, 100)
    const bolt = spawnProjectile(w, PROJ_BOLT, v3(0, 1, 10), v3(0, 0, -PROJECTILES[PROJ_BOLT].speed), -1, 99, -1)
    const idle = makeCmd()
    let events: SimEvent[] = []
    for (let i = 0; i < 120 && bolt.alive; i++) events = tickWeapons(w, a, idle)
    assert.equal(bolt.alive, false)
    assert.equal(inTheWay.health, 100, 'constructs do not shoot each other')
    assert.equal(a.health, 100 - PROJECTILES[PROJ_BOLT].damage)
    const h = hits(events)
    assert.equal(h.length, 1)
    assert.equal(h[0].actor, -1, 'no actor behind the shot')
    assert.equal(h[0].victim, a.id)
    assert.equal(h[0].weapon, -1)
    assert.equal(count(events, 'explosion'), 0, 'a bolt has no blast')
    near(a.lastHurtDir.z, -1, 1e-6, 'the hurt direction is the way the bolt flew')

    const next = spawnProjectile(w, PROJ_BOLT, v3(0, 1, 10), v3(0, 0, 1), -1, 99, -1)
    assert.equal(next, bolt, 'the dead slot is reused')
    assert.notEqual(next.id, 0)
    assert.equal(w.projectiles.length, 1)
})

// ---- actors against actors -----------------------------------------------------------------------------------------

test('actors hurt each other: head crits, death, score, and no friendly fire', () => {
    const w = makeWorld(14)
    const a = addActor(w, 0, 0, 10, 1)
    const b = addActor(w, 0, 0, 0, 2)
    const mate = addActor(w, 0, 0, 5, 1)
    v3set(a.vel, MOVE_SPEED, 0, 0)
    const cmd = makeCmd()
    cmd.buttons = BTN_FIRE

    // Through the teammate standing in the line of fire, into the body.
    aimAt(a, cmd, 0, 0.9, 0)
    let events = tickWeapons(w, a, cmd)
    let h = hits(events)
    assert.equal(h.length, 1)
    assert.equal(h[0].victim, b.id)
    assert.equal(h[0].crit, false)
    assert.equal(b.health, 90)
    assert.equal(mate.health, 100)
    assert.equal(b.lastHurtTick, w.tick)
    near(b.vel.z, -WEAPONS[WEAPON_STITCH].knockback, 0.05, 'a small shove along the shot')

    // The head: the top quarter of the hull.
    cmd.buttons = 0
    while (a.refire[WEAPON_STITCH] > 0) tickWeapons(w, a, cmd)
    aimAt(a, cmd, 0, HULL_HEIGHT * 0.9, 0)
    cmd.buttons = BTN_FIRE
    events = tickWeapons(w, a, cmd)
    h = hits(events)
    assert.equal(h[0].crit, true)
    assert.equal(b.health, 75)

    // To the death.
    let died: SimEvent | undefined
    for (let i = 0; i < 400 && died === undefined; i++) {
        v3set(a.vel, MOVE_SPEED, 0, 0)
        events = tickWeapons(w, a, cmd)
        died = events.find((ev) => ev.type === 'actorDie')
    }
    assert.ok(died !== undefined && died.type === 'actorDie')
    assert.equal(died.actor, b.id)
    assert.equal(died.killer, a.id)
    assert.equal(died.weapon, WEAPON_STITCH)
    assert.equal(b.alive, false)
    assert.equal(b.health, 0)
    assert.equal(b.deaths, 1)
    assert.equal(a.kills, 1)
    assert.equal(a.score, 1)
    assert.equal(hits(events).at(-1)?.killed, true)

    // The dead take nothing more.
    const before = w.events.length
    damageActor(w, b, 50, v3(0, 0, -1), WEAPON_STITCH, a.id)
    assert.equal(w.events.length, before)
})

// ---- switching, refire, dry fire ------------------------------------------------------------------------------------

test('switching takes the raise time, and never shortens a refire', () => {
    const w = makeWorld(15)
    const a = addActor(w, 0, 0, 0)
    equip(w, a, WEAPON_KICKSHOT)
    const fire = makeCmd()
    fire.buttons = BTN_FIRE
    assert.equal(count(tickWeapons(w, a, fire), 'fire'), 1)
    assert.equal(a.refire[WEAPON_KICKSHOT], 90)
    assert.equal(a.refireTicks, 90)

    // To the Thumper with the trigger held: it fires on the tick its raise ends.
    const swap = makeCmd()
    swap.buttons = BTN_FIRE
    swap.select = WEAPON_THUMPER
    let events = tickWeapons(w, a, swap)
    assert.equal(count(events, 'weaponSwitch'), 1)
    assert.equal(a.weapon, WEAPON_THUMPER)
    assert.equal(a.pendingWeapon, WEAPON_THUMPER)
    let waited = 0
    for (;;) {
        events = tickWeapons(w, a, fire)
        waited++
        if (count(events, 'fire') > 0) break
        assert.ok(waited < 100)
    }
    assert.equal(waited, WEAPONS[WEAPON_THUMPER].raiseTicks)
    assert.equal(a.pendingWeapon, -1)

    // Straight back: the Kickshot still owes the rest of its 90 ticks.
    swap.select = WEAPON_KICKSHOT
    tickWeapons(w, a, swap)
    waited = 1
    for (;;) {
        events = tickWeapons(w, a, fire)
        waited++
        if (count(events, 'fire') > 0) break
        assert.ok(waited < 200)
    }
    assert.equal(
        waited + WEAPONS[WEAPON_THUMPER].raiseTicks + 1,
        90,
        'the second Kickshot blast is 90 ticks after the first',
    )

    // Selecting the weapon in hand, or nonsense, is ignored.
    swap.select = WEAPON_KICKSHOT
    assert.equal(count(tickWeapons(w, a, swap), 'weaponSwitch'), 0)
    swap.select = 7
    assert.equal(count(tickWeapons(w, a, swap), 'weaponSwitch'), 0)
})

test('an empty weapon clicks on every press and slowly while held; a tap just before ready still fires', () => {
    const w = makeWorld(16)
    const a = addActor(w, 0, 0, 0)
    equip(w, a, WEAPON_THUMPER)
    a.ammo[WEAPON_THUMPER] = 1
    const fire = makeCmd()
    fire.pitch = 45 * DEG
    fire.buttons = BTN_FIRE
    const idle = makeCmd()
    idle.pitch = 45 * DEG
    assert.equal(count(tickWeapons(w, a, fire), 'fire'), 1)
    assert.equal(a.ammo[WEAPON_THUMPER], 0)
    let clicks = 0
    let fires = 0
    for (let i = 0; i < 240; i++) {
        const events = tickWeapons(w, a, fire)
        clicks += count(events, 'dryFire')
        fires += count(events, 'fire')
    }
    assert.equal(fires, 0)
    assert.ok(clicks >= 3 && clicks <= 6, `held: a slow click, got ${clicks}`)
    tickWeapons(w, a, idle)
    assert.equal(count(tickWeapons(w, a, fire), 'dryFire'), 1, 'a press always clicks')
    tickWeapons(w, a, idle)
    assert.equal(count(tickWeapons(w, a, fire), 'dryFire'), 1)

    // The buffer: a tap six ticks before the refire ends is not lost.
    a.ammo[WEAPON_THUMPER] = 5
    for (let i = 0; i < 100; i++) tickWeapons(w, a, idle)
    assert.equal(count(tickWeapons(w, a, fire), 'fire'), 1)
    for (let i = 0; i < WEAPONS[WEAPON_THUMPER].intervalTicks - 7; i++) tickWeapons(w, a, idle)
    assert.equal(count(tickWeapons(w, a, fire), 'fire'), 0, 'not ready yet')
    let buffered = 0
    for (let i = 0; i < 8; i++) buffered += count(tickWeapons(w, a, idle), 'fire')
    assert.equal(buffered, 1, 'the buffered tap fires when the weapon comes ready')
    // And an old tap does not.
    for (let i = 0; i < 40; i++) tickWeapons(w, a, idle)
    assert.equal(count(tickWeapons(w, a, fire), 'fire'), 0)
    let stale = 0
    for (let i = 0; i < 80; i++) stale += count(tickWeapons(w, a, idle), 'fire')
    assert.equal(stale, 0, 'a tap 55 ticks early is forgotten')
})

// ---- determinism ---------------------------------------------------------------------------------------------------

/** A busy half minute: every weapon, two actors, a row of dummies, movement and all. Returns a log of everything. */
function busyRun(seed: number): string {
    const w = makeWorld(seed, [boxBrush(-8, 0, -14, 8, 5, -13)])
    const a = addActor(w, 0, 0, 12, 1)
    const b = addActor(w, 3, 0, -6, 2)
    for (let i = 0; i < 6; i++) addEnemy(w, -6 + i * 2.4, 0, -4 - (i % 3), 150)
    // The two actors outlast the run, so every phase of the script gets played.
    a.health = b.health = 1e6
    const cmd = makeCmd()
    const other = makeCmd()
    const log: string[] = []
    for (let t = 0; t < 30 * TICK_HZ; t++) {
        const phase = Math.floor(t / 300)
        cmd.select = t % 300 === 0 ? phase % WEAPON_COUNT : -1
        // Aim wanders across one dummy after another, so some shots land, some miss and some find the wall.
        const mark = w.enemies[Math.floor(t / 150) % w.enemies.length]
        aimAt(a, cmd, mark.pos.x + Math.sin(t * 0.05) * 0.6, 0.9 + Math.sin(t * 0.031) * 1.2, mark.pos.z)
        cmd.moveX = Math.sin(t * 0.02) > 0 ? 1 : -1
        cmd.moveZ = t % 400 < 200 ? 1 : -1
        cmd.buttons = (t % 97 < 80 ? BTN_FIRE : 0) | (t % 150 === 0 ? BTN_JUMP : 0)
        other.yaw = Math.PI
        other.buttons = t % 40 < 20 ? BTN_FIRE : 0
        other.select = t === 600 ? WEAPON_THUMPER : -1
        w.events.length = 0
        w.tick++
        for (const [actor, c] of [
            [a, cmd],
            [b, other],
        ] as const) {
            if (!actor.alive) continue
            v3copy(actor.prevPos, actor.pos)
            stepActorMove(w, actor, c)
            stepActorWeapons(w, actor, c)
        }
        stepProjectiles(w)
        if (w.events.length > 0) log.push(`${t}:${JSON.stringify(w.events)}`)
    }
    const state = [a, b].map((x) => [x.pos, x.vel, x.health, x.ammo, x.bloom, x.kills, x.score])
    log.push(JSON.stringify([state, w.enemies.map((e) => [e.health, e.vel]), w.rng.s, w.nextId]))
    return log.join('\n')
}

test('the same seed plays out the same, to the last event', () => {
    const first = busyRun(4242)
    const second = busyRun(4242)
    assert.ok(first.length > 20000, 'the run is busy enough to mean something')
    for (const type of ['fire', 'tracer', 'impact', 'hit', 'explosion', 'weaponSwitch', 'chargeStart', 'enemyDie']) {
        assert.ok(first.includes(`"type":"${type}"`), `the run exercises ${type}`)
    }
    assert.equal(first, second)
    assert.notEqual(first, busyRun(4243), 'and another seed spreads its shots differently')
})

test('event vectors are copies, not views of the scratch state', () => {
    const w = makeWorld(17)
    const a = addActor(w, 0, 0, 10)
    addEnemy(w, 0, 0, 0, 1000)
    const cmd = makeCmd()
    aimAt(a, cmd, 0, 0.9, 0)
    cmd.buttons = BTN_FIRE
    const first = tickWeapons(w, a, cmd).slice()
    const snapshot = JSON.stringify(first)
    for (let i = 0; i < 30; i++) {
        cmd.yaw += 0.01
        tickWeapons(w, a, cmd)
    }
    assert.equal(JSON.stringify(first), snapshot)
    const seen = new Set<Vec3>()
    for (const ev of first) {
        for (const value of Object.values(ev)) {
            if (typeof value !== 'object' || value === null) continue
            assert.ok(!seen.has(value as Vec3), 'no vector is shared between events')
            seen.add(value as Vec3)
        }
    }
})

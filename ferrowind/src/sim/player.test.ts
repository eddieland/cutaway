import assert from 'node:assert/strict'
import { after, test } from 'node:test'

import type { CollisionWorld } from './collide.ts'
import { boxBrush, buildCollision, makeTrace, obbBrush, prismBrush, traceBox, wedgeBrush } from './collide.ts'
import { buildGym } from './level.ts'
import type { Rng } from './math.ts'
import { hashMix, rngInt, rngMake, rngNext, rngRange, v3, v3lenXZ, v3set, yawOf } from './math.ts'
import { applyKnockback, createActor, eyePos, spawnActor, stepActorMove } from './player.ts'
import { MOVE } from './tuning.ts'
import type { Actor, Brush, Enemy, InputCmd, SimEvent, World } from './types.ts'
import {
    BTN_CROUCH,
    BTN_GRAPPLE,
    BTN_JUMP,
    DT,
    ENEMY_TARGET,
    EYE_HEIGHT,
    EYE_HEIGHT_LOW,
    GRAPPLE_ATTACHED,
    GRAPPLE_IDLE,
    HULL_HEIGHT,
    HULL_HEIGHT_LOW,
    HULL_RADIUS,
    SURF_NOGRAPPLE,
    SURF_NOWALLRUN,
    TICK_HZ,
} from './types.ts'

// ---- a small rig: one actor, one command, every event kept with its tick ---------------------------------------

type Logged = { tick: number; e: SimEvent }
type Rig = { w: World; a: Actor; cmd: InputCmd; log: Logged[] }

const HULL_MINS = v3(-HULL_RADIUS, 0, -HULL_RADIUS)
const HULL_STAND = v3(HULL_RADIUS, HULL_HEIGHT, HULL_RADIUS)
const HULL_LOW = v3(HULL_RADIUS, HULL_HEIGHT_LOW, HULL_RADIUS)
const probe = makeTrace()

function makeWorld(brushes: Brush[]): World {
    return {
        tick: 0,
        rng: rngMake(1),
        level: {
            name: 'test',
            brushes,
            col: buildCollision(brushes),
            mins: v3(-500, -500, -500),
            maxs: v3(500, 500, 500),
            killY: -400,
            spawns: [],
            targetSpawns: [],
        },
        actors: [],
        enemies: [],
        projectiles: [],
        nextId: 1,
        events: [],
    }
}

function makeRig(brushes: Brush[], x: number, y: number, z: number, yaw = 0): Rig {
    const w = makeWorld(brushes)
    const a = createActor(0, 'runner', 0)
    w.actors.push(a)
    spawnActor(w, a, { pos: v3(x, y, z), yaw })
    w.events.length = 0
    return { w, a, cmd: { moveX: 0, moveZ: 0, yaw, pitch: 0, buttons: 0, select: -1 }, log: [] }
}

function tick(r: Rig, count = 1): void {
    for (let i = 0; i < count; i++) {
        r.w.events.length = 0
        r.w.tick++
        stepActorMove(r.w, r.a, r.cmd)
        for (const e of r.w.events) r.log.push({ tick: r.w.tick, e })
    }
}

/** Ticks until the predicate holds, at most `limit`. Returns the ticks taken, or -1. */
function tickUntil(r: Rig, limit: number, done: (r: Rig) => boolean): number {
    for (let i = 1; i <= limit; i++) {
        tick(r)
        if (done(r)) return i
    }
    return -1
}

function count(r: Rig, type: SimEvent['type'], since = 0): number {
    let n = 0
    for (const l of r.log) if (l.e.type === type && l.tick > since) n++
    return n
}

function last<T extends SimEvent['type']>(r: Rig, type: T): Extract<SimEvent, { type: T }> | null {
    for (let i = r.log.length - 1; i >= 0; i--) {
        const e = r.log[i].e
        if (e.type === type) return e as Extract<SimEvent, { type: T }>
    }
    return null
}

const speedOf = (a: Actor): number => v3lenXZ(a.vel)

function near(actual: number, lo: number, hi: number, what: string): void {
    assert.ok(actual >= lo && actual <= hi, `${what}: got ${actual.toFixed(3)}, expected ${lo} to ${hi}`)
}

function embedded(w: World, a: Actor): boolean {
    traceBox(w.level.col as CollisionWorld, probe, a.pos, a.pos, HULL_MINS, a.crouched ? HULL_LOW : HULL_STAND)
    return probe.startSolid
}

const floor = (): Brush => boxBrush(-300, -1, -300, 300, 0, 300)

/** Runs forward (down -Z at yaw 0) until at run speed. */
function runUp(r: Rig): void {
    r.cmd.moveZ = 1
    tick(r, 40)
    near(speedOf(r.a), 8.49, 8.51, 'run speed')
}

/**
 * Points the view for a perfect air strafe to the right: the strafe key's wish direction sits where its projection
 * on the velocity leaves exactly one tick of acceleration below the cap.
 */
function strafeRight(r: Rig, efficiency = 1): void {
    const a = r.a
    const speed = speedOf(a)
    const perTick = MOVE.airAccelPerS * MOVE.runSpeedMps * DT
    const cos = Math.min(1, Math.max(0, (MOVE.airWishCapMps - perTick * efficiency) / speed))
    r.cmd.moveX = 1
    r.cmd.moveZ = 0
    r.cmd.yaw = yawOf(a.vel.x, a.vel.z) + (Math.PI / 2 - Math.acos(cos))
}

// ---- the table the report quotes ---------------------------------------------------------------------------------

const measured: [string, string][] = []
const note = (what: string, value: string): void => {
    measured.push([what, value])
}

after(() => {
    const width = Math.max(...measured.map((m) => m[0].length))
    console.log('\nmeasured')
    for (const [what, value] of measured) console.log(`  ${what.padEnd(width)}  ${value}`)
})

// ---- ground ------------------------------------------------------------------------------------------------------

test('ground: reaches run speed in 14 ticks and stops in 44', () => {
    const r = makeRig([floor()], 0, 0, 0)
    assert.ok(r.a.onGround, 'spawns grounded')
    r.cmd.moveZ = 1
    const up = tickUntil(r, 60, (q) => speedOf(q.a) >= 0.99 * MOVE.runSpeedMps)
    near(up, 13, 15, 'ticks to 99% of run speed')
    tick(r, 30)
    near(speedOf(r.a), 8.499, 8.501, 'run speed holds')
    assert.equal(r.a.vel.y, 0)
    r.cmd.moveZ = 0
    const z0 = r.a.pos.z
    const down = tickUntil(r, 100, (q) => speedOf(q.a) === 0)
    near(down, 42, 46, 'ticks from run to rest')
    near(z0 - r.a.pos.z, 1.0, 1.3, 'stopping distance')
    note('run', '8.50 m/s')
})

test('ground: diagonal input is normalized and an analog stick walks', () => {
    const r = makeRig([floor()], 0, 0, 0)
    r.cmd.moveZ = 1
    r.cmd.moveX = 1
    tick(r, 60)
    near(speedOf(r.a), 8.49, 8.51, 'diagonal speed')
    r.cmd.moveX = 0
    r.cmd.moveZ = 0.5
    tick(r, 120)
    near(speedOf(r.a), 4.2, 4.3, 'half stick')
})

test('ground: slopes redirect speed, steps carry it, and a ramp launches', () => {
    // A 20 degree ramp up to a deck, then a stair of three 0.3 m steps.
    const rise = 16 * Math.tan((20 * Math.PI) / 180)
    const brushes = [
        floor(),
        wedgeBrush(-4, 0, -36, 4, rise, -20, 3),
        boxBrush(-4, 0, -60, 4, rise, -36),
        boxBrush(20, 0, -20.6, 28, 0.3, -20),
        boxBrush(20, 0, -21.2, 28, 0.6, -20.6),
        boxBrush(20, 0, -40, 28, 0.9, -21.2),
    ]
    const r = makeRig(brushes, 0, 0, -10)
    runUp(r)
    tickUntil(r, 200, (q) => q.a.pos.y > 1)
    assert.ok(r.a.onGround, 'walking up the ramp')
    near(Math.hypot(r.a.vel.x, r.a.vel.y, r.a.vel.z), 8.4, 8.51, 'speed along the ramp')
    const air = tickUntil(r, 300, (q) => !q.a.onGround)
    assert.ok(air > 0, 'the top of the ramp launches')
    assert.ok(r.a.vel.y > 2, `launched upward, vy ${r.a.vel.y}`)

    const s = makeRig(brushes, 24, 0, -10)
    runUp(s)
    let lowestEye = Infinity
    let pops = 0
    for (let i = 0; i < 150; i++) {
        const eye = s.a.pos.y + s.a.eyeHeight
        tick(s)
        if (s.a.pos.y + s.a.eyeHeight - eye > 0.1) pops++
        lowestEye = Math.min(lowestEye, s.a.eyeHeight)
    }
    near(s.a.pos.y, 0.9, 0.902, 'climbed the stair')
    near(speedOf(s.a), 8.0, 8.51, 'speed kept up the stair')
    assert.equal(pops, 0, 'the eye never jumps with the feet')
    const floorEye = EYE_HEIGHT - MOVE.eyeMaxLagM - 1e-9
    assert.ok(lowestEye < EYE_HEIGHT - 0.1 && lowestEye > floorEye, 'the eye sank and caught up')
})

test('ground: a stair down is walked and slid, never fallen', () => {
    // A deck 2 m up, then seven treads of 0.25 m rise and 0.5 m run going down toward -Z, and the floor.
    const brushes = [floor(), boxBrush(-4, 0, 0, 4, 2, 30)]
    for (let i = 1; i <= 7; i++) brushes.push(boxBrush(-4, 0, -0.5 * i, 4, 2 - 0.25 * i, -0.5 * (i - 1)))

    for (const buttons of [0, BTN_CROUCH]) {
        const r = makeRig(brushes, 0, 2, 3.4)
        runUp(r)
        near(r.a.pos.z, 0.5, 1.5, 'at the top of the stair')
        const from = r.w.tick
        r.cmd.buttons = buttons
        let ticks = 0
        while (r.a.pos.y > 0.01 && ticks < 200) {
            tick(r)
            ticks++
            assert.equal(r.a.airTicks, 0, `in the air at y ${r.a.pos.y.toFixed(3)}, tick ${ticks}`)
            assert.ok(r.a.onGround, `off the ground at y ${r.a.pos.y.toFixed(3)}, tick ${ticks}`)
        }
        near(r.a.pos.y, 0, 0.01, 'at the bottom')
        assert.ok(r.a.pos.z < -3.5, `past the last tread: z ${r.a.pos.z.toFixed(2)}`)
        tick(r, 5)
        assert.equal(r.a.airTicks, 0, 'still on the floor')
        assert.equal(count(r, 'land', from), 0, 'no landing on the way down')
        if (buttons === 0) {
            near(speedOf(r.a), 8.4, 8.51, 'run speed kept down the stair')
        } else {
            assert.ok(r.a.sliding, 'the slide is still going at the bottom')
            assert.equal(count(r, 'slideEnd', from), 0, 'and never ended on the way')
        }
    }
})

// ---- jump --------------------------------------------------------------------------------------------------------

test('jump: apex 1.19 m, 83 ticks of air, 5.9 m of reach', () => {
    const r = makeRig([floor()], 0, 0, 0)
    runUp(r)
    r.cmd.buttons = BTN_JUMP
    tick(r)
    r.cmd.buttons = 0
    assert.equal(last(r, 'jump')?.kind, 'ground')
    const z0 = r.a.pos.z
    let apex = 0
    const airTicks = tickUntil(r, 200, (q) => {
        apex = Math.max(apex, q.a.pos.y)
        return q.a.onGround
    })
    near(apex, 1.17, 1.21, 'apex')
    near(airTicks + 1, 82, 85, 'ticks in the air')
    near(z0 - r.a.pos.z, 5.7, 6.1, 'reach')
    near(last(r, 'land')?.impact ?? 0, 6.7, 7.0, 'landing impact')
})

test('jump: coyote time after a ledge, but not after a jump', () => {
    const r = makeRig([boxBrush(-5, -1, -10, 5, 0, 5)], 0, 0, 0)
    runUp(r)
    tickUntil(r, 200, (q) => !q.a.onGround)
    tick(r, MOVE.coyoteTicks - 2)
    assert.ok(r.a.vel.y < 0, 'falling')
    r.cmd.buttons = BTN_JUMP
    tick(r)
    r.cmd.buttons = 0
    assert.equal(last(r, 'jump')?.kind, 'ground', 'a late press is still a ground jump')
    near(r.a.vel.y, 6.7, 6.9, 'full jump speed')
    assert.equal(r.a.airJumps, 1, 'the double jump is untouched')

    tick(r, 5)
    r.cmd.buttons = BTN_JUMP
    tick(r)
    assert.equal(last(r, 'jump')?.kind, 'double', 'the next press in the air is the double jump')
    assert.equal(r.a.airJumps, 0)
    r.cmd.buttons = 0
    tick(r, 3)
    r.cmd.buttons = BTN_JUMP
    tick(r)
    assert.equal(count(r, 'jump'), 2, 'and there is no third')
})

test('jump: a buffered press hops with all its speed, a held one pays 10%', () => {
    const r = makeRig([floor()], 0, 0, 0)
    runUp(r)
    // Arrive fast: a shove along the run.
    applyKnockback(r.a, v3(0, 0, -3.5))
    r.cmd.buttons = BTN_JUMP
    tick(r)
    r.cmd.buttons = 0
    r.cmd.moveZ = 0
    near(speedOf(r.a), 11.9, 12.1, 'entry speed')
    const before = speedOf(r.a)
    // Press again a few ticks above the floor: too low for a double jump to be meant.
    tickUntil(r, 200, (q) => q.a.vel.y < 0 && q.a.pos.y < 0.25)
    r.cmd.buttons = BTN_JUMP
    tick(r)
    assert.equal(count(r, 'jump'), 1, 'the press waits for the landing')
    r.cmd.buttons = 0
    tickUntil(r, 30, (q) => count(q, 'jump') === 2)
    assert.equal(last(r, 'jump')?.kind, 'ground')
    assert.equal(r.a.airJumps, 1, 'landing prediction kept the double jump')
    near(speedOf(r.a) / before, 0.9999, 1.0001, 'a buffered hop keeps everything')

    // Now hold the button through the next landing.
    r.cmd.buttons = BTN_JUMP
    tick(r, 3)
    assert.equal(count(r, 'jump'), 3, 'held from the air it spends the double jump')
    tickUntil(r, 300, (q) => count(q, 'jump') === 4)
    near(speedOf(r.a) / before, 0.89, 0.91, 'a lazy hop keeps 90%')
    tickUntil(r, 300, (q) => count(q, 'jump') === 5)
    tickUntil(r, 300, (q) => count(q, 'jump') === 6)
    tickUntil(r, 300, (q) => count(q, 'jump') === 7)
    near(speedOf(r.a), 8.49, 8.9, 'lazy hops settle at run speed, never below')
})

test('jump: a hop pressed 2 ticks after the landing keeps its speed, 6 ticks after does not', () => {
    const lateHop = (lateTicks: number): { before: number; after: number } => {
        const r = makeRig([floor()], 0, 0, 0)
        runUp(r)
        r.cmd.moveZ = 0
        r.cmd.buttons = BTN_CROUCH
        tick(r, 3)
        r.cmd.buttons = BTN_CROUCH | BTN_JUMP
        tick(r)
        r.cmd.buttons = 0
        const before = speedOf(r.a)
        assert.ok(tickUntil(r, 200, (q) => q.a.onGround) > 0, 'lands')
        tick(r, lateTicks)
        r.cmd.buttons = BTN_JUMP
        tick(r)
        assert.equal(last(r, 'jump')?.kind, 'ground')
        assert.equal(count(r, 'jump'), 2)
        return { before, after: speedOf(r.a) }
    }
    const onTime = lateHop(MOVE.landGraceTicks - 1)
    near(onTime.before, 11.2, 11.6, 'slide-hop speed')
    near(onTime.after / onTime.before, 0.9999, 1.0001, 'inside the grace nothing is lost')
    const late = lateHop(6)
    assert.ok(late.after < late.before - 1.5, `6 ticks late pays friction: ${late.after.toFixed(2)}`)
    assert.ok(late.after > MOVE.runSpeedMps, 'but not the whole boost')
    note('hop pressed 2 / 6 ticks after landing', `${onTime.after.toFixed(2)} / ${late.after.toFixed(2)} m/s`)
})

test('jump: the double jump redirects and adds nothing forward', () => {
    const r = makeRig([floor()], 0, 0, 0)
    runUp(r)
    r.cmd.buttons = BTN_JUMP
    tick(r)
    r.cmd.buttons = 0
    tick(r, 20)
    // Forward held: already at run speed along the wish, so nothing is added.
    r.cmd.buttons = BTN_JUMP
    tick(r)
    near(speedOf(r.a), 8.49, 8.51, 'no forward gain')
    near(r.a.vel.y, 6.4 + 0.25 * 3.4 - 0.4, 6.4 + 0.25 * 3.6, 'double jump keeps a quarter of the rise')

    const s = makeRig([floor()], 0, 0, 0)
    runUp(s)
    s.cmd.buttons = BTN_JUMP
    tick(s)
    s.cmd.buttons = 0
    tick(s, 40)
    s.cmd.moveZ = 0
    s.cmd.moveX = 1
    s.cmd.buttons = BTN_JUMP
    tick(s)
    near(s.a.vel.x, 4.4, 4.8, 'sideways redirect')
    near(-s.a.vel.z, 8.4, 8.6, 'forward speed untouched')
})

// ---- air ---------------------------------------------------------------------------------------------------------

/**
 * Three seconds of hopping with an air strafe at the given efficiency. Held: the jump button stays down (lazy hops).
 * Timed: it is pressed just above the floor each time, which the buffer turns into a hop on the landing tick.
 */
function hopStrafe(efficiency: number, timed: boolean): { end: number; best: number; hops: number; gain: number } {
    const r = makeRig([floor()], 0, 0, 0)
    runUp(r)
    r.cmd.buttons = BTN_JUMP
    let best = 0
    let gainSum = 0
    let gainTicks = 0
    for (let i = 0; i < 360; i++) {
        const airborne = !r.a.onGround
        if (airborne && efficiency > 0) strafeRight(r, efficiency)
        if (timed && i > 0) r.cmd.buttons = airborne && r.a.vel.y < 0 && r.a.pos.y < 0.3 ? BTN_JUMP : 0
        const v2 = speedOf(r.a) ** 2
        tick(r)
        best = Math.max(best, speedOf(r.a))
        // Only ticks spent wholly in the air measure the strafe itself.
        if (airborne && !r.a.onGround && !r.w.events.some((e) => e.type === 'jump')) {
            gainSum += speedOf(r.a) ** 2 - v2
            gainTicks++
        }
    }
    return { end: speedOf(r.a), best, hops: count(r, 'jump'), gain: (gainSum / gainTicks) * TICK_HZ }
}

test('air: a held-jump strafe gains speed over 3 seconds, holding forward does not', () => {
    const forward = hopStrafe(0, false)
    near(forward.end, 8.49, 8.51, 'forward only: no gain')
    near(forward.best, 8.49, 8.51, 'forward only: never any gain')
    assert.ok(forward.hops >= 4, 'it did hop the whole way')

    // Held jump: every landing above run speed costs 10%, and the strafe still comes out ahead.
    const heldHalf = hopStrafe(0.5, false)
    const heldFull = hopStrafe(1, false)
    assert.ok(heldHalf.end > 9.3, `held jump, half efficiency: ${heldHalf.end}`)
    assert.ok(heldFull.end > 10.5, `held jump, perfect: ${heldFull.end}`)
    near(heldFull.gain, 49, 55, 'perfect strafe d(v^2)/dt')

    // Timed hops keep everything: FEEL's ladder is 9.5, 10.4, 11.2, 12.0 at half efficiency.
    const timedHalf = hopStrafe(0.5, true)
    const timedFull = hopStrafe(1, true)
    near(timedHalf.end, 11.2, 12.8, 'timed hops, half efficiency')
    near(timedFull.end, 14, 15.5, 'timed hops, perfect')
    const f = (x: number): string => x.toFixed(2)
    note('3 s strafe, jump held', `${f(heldHalf.end)} m/s at half efficiency, ${f(heldFull.end)} perfect`)
    note('3 s strafe, hops timed', `${f(timedHalf.end)} m/s at half efficiency, ${f(timedFull.end)} perfect`)
})

test('air: back stops a run, a standing jump travels, steep slopes are surfable', () => {
    const r = makeRig([floor()], 0, 0, 0)
    runUp(r)
    r.cmd.buttons = BTN_JUMP
    tick(r)
    r.cmd.buttons = 0
    r.cmd.moveZ = -1
    const stop = tickUntil(r, 100, (q) => q.a.vel.z > -0.3)
    near(stop * DT, 0.25, 0.33, 'seconds for back to stop a run in the air')

    const s = makeRig([floor()], 0, 0, 0)
    s.cmd.moveZ = 1
    s.cmd.buttons = BTN_JUMP
    tick(s)
    s.cmd.buttons = 0
    tickUntil(s, 200, (q) => q.a.onGround)
    near(-s.a.pos.z, 2.6, 3.0, 'standing jump distance')

    // A 60 degree bank falling toward +X, running along Z. Dropped onto it while moving along it and holding into it:
    // not ground, no friction, all of the forward speed kept, and a descent much slower than a fall.
    const bank = (deg: number): Brush => obbBrush(v3(0, 0, -40), v3(16, 0.5, 80), 0, 0, (-deg * Math.PI) / 180)
    const t = makeRig([boxBrush(-300, -40, -300, 300, -39, 300), bank(60)], -3, 9, 0)
    t.a.vel.z = -12
    t.cmd.moveX = -1
    tickUntil(t, 200, (q) => q.a.vel.x > 1)
    const y0 = t.a.pos.y
    let grounded = 0
    for (let i = 0; i < 180; i++) {
        tick(t)
        if (t.a.onGround) grounded++
    }
    assert.equal(grounded, 0, 'a steep bank is never ground')
    near(-t.a.vel.z, 11.99, 12.01, 'forward speed kept on the bank')
    const sunk = y0 - t.a.pos.y
    assert.ok(sunk > 2 && sunk < 0.5 * 0.5 * MOVE.gravityMps2 * 1.5 * 1.5, `sank ${sunk} m in 1.5 s on the bank`)
    assert.ok(t.a.vel.y < 0, 'and it is still going down: a bank is ridden, not climbed')

    // Too steep to stand on is too steep to walk up, however long forward is held.
    for (const deg of [47, 52, 58]) {
        const c = makeRig([boxBrush(-300, -40, -300, 300, -39, 300), bank(deg)], 2, 0, 0, Math.PI / 2)
        c.a.pos.y = 0.5 - 2 * Math.tan((deg * Math.PI) / 180) + 1.5
        tick(c, 60)
        const start = c.a.pos.y
        c.cmd.moveZ = 1
        let highest = -Infinity
        for (let i = 0; i < 360; i++) {
            tick(c)
            highest = Math.max(highest, c.a.pos.y)
        }
        assert.ok(highest < start + 0.2, `${deg} degrees: climbed ${highest - start} m`)
    }
})

// ---- slide -------------------------------------------------------------------------------------------------------

test('slide: entry boost, 19 m on the flat, a cooldown on the boost only, crouch below slide speed', () => {
    const r = makeRig([floor()], 0, 0, 0)
    runUp(r)
    r.cmd.moveZ = 0
    r.cmd.buttons = BTN_CROUCH
    const z0 = r.a.pos.z
    tick(r)
    assert.ok(r.a.sliding && r.a.crouched)
    near(last(r, 'slideStart')?.speed ?? 0, 11.4, 11.6, 'boosted entry')
    const ticks = tickUntil(r, 600, (q) => !q.a.sliding)
    near(ticks * DT, 2.3, 2.7, 'slide time')
    near(z0 - r.a.pos.z, 18.5, 20.5, 'slide distance')
    assert.ok(r.a.crouched, 'it ends in a crouch while the button is held')
    assert.equal(count(r, 'slideEnd'), 1)
    near(r.a.eyeHeight, EYE_HEIGHT_LOW, EYE_HEIGHT_LOW, 'eye is low')
    r.cmd.buttons = 0
    tick(r, 30)
    assert.ok(!r.a.crouched)
    near(r.a.eyeHeight, EYE_HEIGHT, EYE_HEIGHT, 'eye is back up')

    // A second slide inside the cooldown starts, without the boost.
    const s = makeRig([floor()], 0, 0, 0)
    runUp(s)
    s.cmd.buttons = BTN_CROUCH
    tick(s, 20)
    s.cmd.buttons = 0
    tick(s, 60)
    s.cmd.buttons = BTN_CROUCH
    tick(s)
    assert.ok(s.a.sliding)
    near(last(s, 'slideStart')?.speed ?? 0, 8.3, 8.6, 'no second boost')

    // Below slide speed the button is a crouch.
    const c = makeRig([floor()], 0, 0, 0)
    c.cmd.buttons = BTN_CROUCH
    c.cmd.moveZ = 1
    tick(c, 120)
    assert.ok(c.a.crouched && !c.a.sliding)
    near(speedOf(c.a), 4.2, 4.3, 'crouch speed')
})

test('slide: a downhill gains, steering turns it, and a low ceiling keeps the crouch', () => {
    // 16 m of 20 degree ramp going down toward -Z from a deck.
    const rise = 16 * Math.tan((20 * Math.PI) / 180)
    const brushes = [
        boxBrush(-300, -1, -300, 300, 0, 300),
        boxBrush(-4, 0, 0, 4, rise, 30),
        wedgeBrush(-4, 0, -16, 4, rise, 0, 2),
    ]
    const r = makeRig(brushes, 0, rise, 3.4)
    runUp(r)
    near(r.a.pos.z, 0.5, 1.5, 'at the crest')
    r.cmd.buttons = BTN_CROUCH
    tickUntil(r, 400, (q) => q.a.pos.z < -15.5)
    const exit = Math.hypot(r.a.vel.x, r.a.vel.y, r.a.vel.z)
    near(exit, 15, 17, 'ramp exit speed')
    tickUntil(r, 100, (q) => q.a.onGround && q.a.pos.z < -17)
    assert.ok(r.a.sliding, 'still sliding on the flat')
    assert.ok(speedOf(r.a) > 14, `speed carried onto the flat: ${speedOf(r.a)}`)
    note('slide ramp, 20 deg x 16 m', `${exit.toFixed(2)} m/s at the foot`)

    const s = makeRig([floor()], 0, 0, 0)
    runUp(s)
    s.cmd.buttons = BTN_CROUCH
    s.cmd.moveZ = 0
    s.cmd.moveX = 1
    tick(s, 60)
    const turned = (Math.atan2(s.a.vel.x, -s.a.vel.z) * 180) / Math.PI
    near(turned, 33, 36, 'degrees steered in half a second')

    // A tunnel 1.2 m high: slide in, let go, and the Runner stays low until it ends.
    const t = makeRig([floor(), boxBrush(-3, 1.2, -30, 3, 3, -8)], 0, 0, 0)
    runUp(t)
    t.cmd.buttons = BTN_CROUCH
    tickUntil(t, 200, (q) => q.a.pos.z < -10)
    t.cmd.buttons = 0
    tick(t, 10)
    assert.ok(t.a.crouched && !t.a.sliding, 'cannot stand under the ceiling')
    tickUntil(t, 1200, (q) => q.a.pos.z < -31)
    tick(t, 5)
    assert.ok(!t.a.crouched, 'stands once there is headroom')
    assert.ok(!embedded(t.w, t.a))
})

test('slide-hop chains keep speed above run speed', () => {
    const r = makeRig([floor()], 0, 0, 0)
    runUp(r)
    r.cmd.moveZ = 0
    r.cmd.buttons = BTN_CROUCH
    tick(r, 3)
    let hops = 0
    let slowest = Infinity
    let groundedTicks = 0
    for (let i = 0; i < 1200; i++) {
        // Crouch stays held, so every landing is a slide; jump is pressed two ticks into it.
        groundedTicks = r.a.onGround ? groundedTicks + 1 : 0
        r.cmd.buttons = BTN_CROUCH | (groundedTicks === 2 ? BTN_JUMP : 0)
        tick(r)
        const j = r.w.events.find((e) => e.type === 'jump')
        if (j !== undefined && j.type === 'jump') {
            assert.equal(j.kind, 'slide')
            hops++
            slowest = Math.min(slowest, j.speed)
        }
    }
    assert.ok(hops >= 12, `${hops} hops in 10 s`)
    assert.ok(slowest > 11, `slowest hop left at ${slowest}`)
    near(speedOf(r.a), 11, 12.5, 'chain speed')
    note('slide-hop chain, 10 s', `${speedOf(r.a).toFixed(2)} m/s (slowest hop ${slowest.toFixed(2)})`)
})

// ---- wall-run ----------------------------------------------------------------------------------------------------

/** A deck, a long wall on the right of a run down -Z, and a drop beside the wall so a run can last its full time. */
function wallCourse(flags = 0): Brush[] {
    return [
        boxBrush(-10, -1, -2, 10, 0, 20),
        boxBrush(-300, -13, -300, 300, -12, 300),
        boxBrush(1, -12, -80, 2, 12, 0, 0, flags),
    ]
}

function enterWall(r: Rig): void {
    runUp(r)
    tickUntil(r, 200, (q) => q.a.pos.z < 0.2)
    r.cmd.buttons = BTN_JUMP
    tick(r)
    r.cmd.buttons = 0
}

test('wall-run: attaches without a key, arcs, lasts 1.75 s and ends with a push', () => {
    const r = makeRig(wallCourse(), 0.45, 0, 8)
    enterWall(r)
    const arrive = speedOf(r.a)
    const wait = tickUntil(r, 30, (q) => q.a.wallRunning)
    // From a jump off flat ground the wait is the 0.6 m of floor clearance, not the six air ticks.
    near(wait, 12, 14, 'ticks from the jump to the attach')
    assert.equal(last(r, 'wallrunStart')?.side, 1, 'the wall is on the right')
    assert.equal(r.a.wallSide, 1)
    near(r.a.vel.y, 3.3, 3.5, 'attach clamps the rise')
    const y0 = r.a.pos.y
    let peak = 0
    let ticks = 0
    while (r.a.wallRunning && ticks < 400) {
        tick(r)
        ticks++
        peak = Math.max(peak, r.a.pos.y - y0)
        // The wall face is at x = 1: the hull rides wallGapM off it.
        if (r.a.wallRunning && ticks > 12) near(r.a.pos.x, 0.58, 0.6, 'hull stays on the wall')
    }
    near(ticks, MOVE.wallRunTicks - 1, MOVE.wallRunTicks, 'ticks on the wall')
    assert.ok(peak > 1.3, `arc peak ${peak}`)
    near(speedOf(r.a), 10.9, 11.2, 'forward held: wall speed')
    assert.ok(speedOf(r.a) > arrive, 'faster than it arrived')
    assert.ok(r.a.vel.x < -1.4, 'pushed off the wall')
    assert.equal(count(r, 'wallrunEnd'), 1)
    assert.equal(r.a.wallSide, 0)
    // Same wall, straight after: locked out until a landing.
    tick(r, 60)
    assert.ok(!r.a.wallRunning)
})

test('wall-run: the arc from a level attach peaks near 1.45 m', () => {
    const r = makeRig(wallCourse(), 0.45, 0, 8)
    enterWall(r)
    tickUntil(r, 30, (q) => q.a.wallRunning)
    r.a.vel.y = 2.5
    const y0 = r.a.pos.y
    let peak = 0
    let peakTick = 0
    for (let i = 1; i <= 180; i++) {
        tick(r)
        if (r.a.pos.y - y0 > peak) {
            peak = r.a.pos.y - y0
            peakTick = i
        }
    }
    near(peak, 1.3, 1.6, 'arc peak')
    near(peakTick * DT, 0.8, 0.92, 'time of the peak')
    near(r.a.pos.y - y0, -0.15, 0.15, 'back at entry height after 1.5 s')
})

test('wall-run: the wall-jump leaves faster than it arrived, and chains settle near 16.5', () => {
    // A corridor of two facing walls 5 m apart over a drop.
    const brushes = [
        boxBrush(-10, -1, -2, 10, 0, 20),
        boxBrush(-300, -40, -300, 300, -39, 300),
        boxBrush(2.5, -30, -400, 3.5, 30, 0),
        boxBrush(-3.5, -30, -400, -2.5, 30, 0),
    ]
    const r = makeRig(brushes, 1.95, 0, 8)
    enterWall(r)
    const arrive = speedOf(r.a)
    tickUntil(r, 30, (q) => q.a.wallRunning)
    tick(r, 40)
    r.cmd.buttons = BTN_JUMP
    tick(r)
    r.cmd.buttons = 0
    const kick = last(r, 'jump')
    assert.equal(kick?.kind, 'wall')
    const first = kick?.speed ?? 0
    assert.ok(first > arrive + 3, `arrived at ${arrive}, left at ${first}`)
    near(r.a.vel.x, -6.5, -6.5, 'away speed')
    near(r.a.vel.y, 6.7, 6.9, 'up speed')
    note('wall-kick, first', `${first.toFixed(2)} m/s from an ${arrive.toFixed(1)} m/s run`)

    // Keep kicking wall to wall with forward held.
    let kicks = 1
    let onWall = 0
    let chain = 0
    for (let i = 0; i < 1500 && kicks < 7; i++) {
        onWall = r.a.wallRunning ? onWall + 1 : 0
        r.cmd.buttons = onWall === 25 ? BTN_JUMP : 0
        tick(r)
        const j = r.w.events.find((e) => e.type === 'jump')
        if (j !== undefined && j.type === 'jump') {
            assert.equal(j.kind, 'wall')
            kicks++
            chain = j.speed
        }
    }
    assert.equal(kicks, 7, 'six more kicks, wall to wall')
    near(chain, 16, 17, 'chain speed')
    note('wall-kick chain', `${chain.toFixed(2)} m/s`)
})

test('wall-run: refused head-on and on a flagged wall, kept with crouch held, and a crouch press lets go', () => {
    // Head-on into a wall across the path.
    const r = makeRig([floor(), boxBrush(-10, 0, -12, 10, 12, -11)], 0, 0, 0)
    runUp(r)
    r.cmd.buttons = BTN_JUMP
    tick(r)
    tick(r, 60)
    assert.equal(count(r, 'wallrunStart'), 0, 'head-on is not a wall-run')

    const flagged = makeRig(wallCourse(SURF_NOWALLRUN), 0.45, 0, 8)
    enterWall(flagged)
    tick(flagged, 40)
    assert.equal(count(flagged, 'wallrunStart'), 0, 'a flagged wall refuses')

    const held = makeRig(wallCourse(), 0.45, 0, 8)
    enterWall(held)
    held.cmd.buttons = BTN_CROUCH
    tick(held, 40)
    assert.equal(count(held, 'wallrunStart'), 1, 'crouch held does not refuse: only a fresh press lets go')
    assert.ok(held.a.wallRunning && !held.a.crouched, 'and the run is run standing')

    const drop = makeRig(wallCourse(), 0.45, 0, 8)
    enterWall(drop)
    tickUntil(drop, 30, (q) => q.a.wallRunning)
    tick(drop, 20)
    drop.cmd.buttons = BTN_CROUCH
    tick(drop)
    assert.ok(!drop.a.wallRunning, 'a crouch press lets go')
    assert.ok(drop.a.vel.x < -1.4)

    // Holding away lets go too, after a few ticks.
    const away = makeRig(wallCourse(), 0.45, 0, 8)
    enterWall(away)
    tickUntil(away, 30, (q) => q.a.wallRunning)
    tick(away, 20)
    away.cmd.moveZ = 0
    away.cmd.moveX = -1
    tick(away, MOVE.wallAwayTicks - 1)
    assert.ok(away.a.wallRunning)
    tick(away)
    assert.ok(!away.a.wallRunning, 'holding away lets go')
})

/** A wall on open floor, its face at x = 1, and a run at it `deg` off its line until the hull is `outM` away. */
function approachWall(deg: number, outM: number, slide: boolean): Rig {
    const r = makeRig([floor(), boxBrush(1, 0, -200, 2, 14, 100)], -12, 0, 0, (-deg * Math.PI) / 180)
    r.cmd.moveZ = 1
    const faceX = 1 - HULL_RADIUS
    if (slide) {
        assert.ok(tickUntil(r, 400, (q) => q.a.pos.x >= faceX - outM - 1.5) > 0)
        r.cmd.buttons = BTN_CROUCH
    }
    assert.ok(tickUntil(r, 400, (q) => q.a.pos.x >= faceX - outM) > 0)
    return r
}

test('wall-run: a slide-hop with crouch still held takes the wall, standing', () => {
    const r = approachWall(30, 1.0, true)
    assert.ok(r.a.sliding, 'arrives in a slide')
    r.cmd.buttons = BTN_CROUCH | BTN_JUMP
    tick(r)
    r.cmd.buttons = BTN_CROUCH
    assert.equal(last(r, 'jump')?.kind, 'slide')
    assert.ok(tickUntil(r, 40, (q) => q.a.wallRunning) > 0, 'crouch held does not refuse the wall')
    assert.ok(!r.a.crouched, 'the hull stands on attach')
    assert.ok(!embedded(r.w, r.a))
    const onWall = speedOf(r.a)
    tick(r, 60)
    assert.ok(r.a.wallRunning && !r.a.crouched, 'and stays up, the button still down')
    assert.ok(speedOf(r.a) >= onWall - 0.01, 'the slide speed is kept on the wall')
    // The button has to come up before it can let go.
    r.cmd.buttons = 0
    tick(r)
    assert.ok(r.a.wallRunning)
    r.cmd.buttons = BTN_CROUCH
    tick(r)
    assert.ok(!r.a.wallRunning, 'a fresh press lets go')
    note('wall-run from a slide-hop, crouch held', `${onWall.toFixed(2)} m/s on the wall`)
})

test('wall-run: a jump from 0.2 m out comes onto the wall as fast as one from 1 m out', () => {
    const onWallSpeed = (deg: number, outM: number): number => {
        const r = approachWall(deg, outM, false)
        r.cmd.buttons = BTN_JUMP
        tick(r)
        r.cmd.buttons = 0
        assert.ok(tickUntil(r, 40, (q) => q.a.wallRunning) > 0, `${deg} degrees from ${outM} m attaches`)
        tick(r, 10)
        assert.ok(r.a.wallRunning)
        return speedOf(r.a)
    }
    const far = onWallSpeed(50, 1.0)
    const close = onWallSpeed(50, 0.2)
    near(far, 10.1, 10.3, 'on the wall from 1 m out')
    near(close, far - 0.5, far + 0.5, 'on the wall from 0.2 m out')
    // The scrape before the attach used to leave 60 degrees under the minimum speed: no wall-run at all.
    near(onWallSpeed(60, 0.2), far - 0.5, far + 0.5, 'and at 60 degrees')
    note('wall-run, 50 degrees, 1.0 / 0.2 m out', `${far.toFixed(2)} / ${close.toFixed(2)} m/s on the wall`)
})

/** A ring of `sides` wall panels, its outer face at `radiusM`, 1 m thick: a pillar from outside, a drum from inside. */
function ringWall(radiusM: number, sides: number): Brush[] {
    const out: Brush[] = []
    const inner = radiusM - 1
    for (let i = 0; i < sides; i++) {
        const a0 = (i / sides) * Math.PI * 2
        const a1 = ((i + 1) / sides) * Math.PI * 2
        const c0 = Math.cos(a0)
        const s0 = Math.sin(a0)
        const c1 = Math.cos(a1)
        const s1 = Math.sin(a1)
        const outer = [radiusM * c1, radiusM * s1, radiusM * c0, radiusM * s0]
        out.push(prismBrush([inner * c0, inner * s0, inner * c1, inner * s1, ...outer], -20, 20))
    }
    return out
}

test('wall-run: a faceted curve is one wall, outside a pillar and inside a drum', () => {
    // [outer radius of the ring, where the runner starts, the slowest it may be going at the end]
    for (const [radiusM, startX, slowest] of [
        [6, 6.6, 10.5],
        [13, 11, 10.5],
    ]) {
        const brushes = [boxBrush(startX - 1.5, -1, -3, startX + 1.5, 0, 0.3), ...ringWall(radiusM, 24)]
        const r = makeRig(brushes, startX, 0, -2.5, Math.PI)
        r.cmd.moveZ = 1
        tick(r, 34)
        r.cmd.buttons = BTN_JUMP
        tick(r)
        r.cmd.buttons = 0
        let onWall = 0
        let turned = 0
        let slowestSeen = Infinity
        let prevYaw = Math.PI
        for (let i = 0; i < 300 && count(r, 'wallrunEnd') === 0; i++) {
            // Look where you are going, as a player would: the wish follows the curve.
            if (speedOf(r.a) > 1) r.cmd.yaw = yawOf(r.a.vel.x, r.a.vel.z)
            tick(r)
            if (!r.a.wallRunning) continue
            onWall++
            if (onWall > 12) slowestSeen = Math.min(slowestSeen, speedOf(r.a))
            let d = r.cmd.yaw - prevYaw
            if (d > Math.PI) d -= Math.PI * 2
            if (d < -Math.PI) d += Math.PI * 2
            if (onWall > 1) turned += Math.abs(d)
            prevYaw = r.cmd.yaw
            assert.ok(!embedded(r.w, r.a), `radius ${radiusM}: inside the wall at tick ${i}`)
        }
        assert.equal(count(r, 'wallrunStart'), 1, `radius ${radiusM}: one run, never dropped and re-caught`)
        near(onWall, MOVE.wallRunTicks - 1, MOVE.wallRunTicks, `radius ${radiusM}: ticks on the wall`)
        assert.ok(slowestSeen > slowest, `radius ${radiusM}: slowest ${slowestSeen} m/s on the curve`)
        assert.ok(turned > 1.2, `radius ${radiusM}: the run turned ${turned} rad with the wall`)
    }
})

test('wall-run: a wall that ends leaves a moment to jump off it', () => {
    const brushes = [
        boxBrush(-10, -1, -2, 10, 0, 20),
        boxBrush(-300, -13, -300, 300, -12, 300),
        boxBrush(1, -12, -8, 2, 12, 0),
    ]
    const r = makeRig(brushes, 0.45, 0, 8)
    enterWall(r)
    tickUntil(r, 30, (q) => q.a.wallRunning)
    tickUntil(r, 200, (q) => !q.a.wallRunning)
    assert.ok(r.a.pos.z < -8, 'ran off the end')
    tick(r, MOVE.wallCoyoteTicks - 3)
    r.cmd.buttons = BTN_JUMP
    tick(r)
    assert.equal(last(r, 'jump')?.kind, 'wall')
    assert.ok(r.a.vel.x < -6)
})

// ---- mantle ------------------------------------------------------------------------------------------------------

test('mantle: gets onto a 2.2 m ledge from a single jump and hands the speed back', () => {
    const r = makeRig([floor(), boxBrush(-6, 0, -40, 6, 2.2, -12)], 0, 0, 0)
    runUp(r)
    tickUntil(r, 200, (q) => q.a.pos.z < -9)
    r.cmd.buttons = BTN_JUMP
    tick(r)
    r.cmd.buttons = 0
    const start = tickUntil(r, 120, (q) => q.a.mantling)
    assert.ok(start > 0, 'the mantle starts')
    const m = last(r, 'mantle')
    near(m?.height ?? 0, MOVE.mantleMinUpM, MOVE.mantleReachUpM + 0.03, 'mantle height')
    const eyeBefore = r.a.pos.y + r.a.eyeHeight
    let lowestEye = eyeBefore
    const took = tickUntil(r, 60, (q) => {
        lowestEye = Math.min(lowestEye, q.a.pos.y + q.a.eyeHeight)
        return !q.a.mantling
    })
    near(took, 22, 36, 'mantle ticks')
    assert.ok(lowestEye >= eyeBefore - 1e-9, 'the eye only rises')
    near(r.a.pos.y, 2.2, 2.202, 'standing on the ledge')
    near(r.a.pos.z, -12.46, -12.44, 'hull center 0.45 m past the lip')
    assert.ok(r.a.onGround && !embedded(r.w, r.a))
    near(speedOf(r.a), 0.85 * 8.5 - 0.01, 0.85 * 8.5 + 0.01, 'exit speed is 85% of the run')
    assert.ok(r.a.vel.z < -7, 'and it points over the ledge')
    tick(r, 30)
    assert.ok(r.a.onGround && r.a.pos.z < -14, 'running on')
    note('mantle, 2.2 m ledge', `${took} ticks, exits at ${(0.85 * 8.5).toFixed(2)} m/s`)
})

test('mantle: a jump that clips the lip of a 1.0 m ledge lands on top with its speed', () => {
    const r = makeRig([floor(), boxBrush(-6, 0, -60, 6, 1.0, -12)], 0, 0, 0)
    runUp(r)
    // Hull front exactly 1.5 m short of the face, then a shove along the run and the jump on the same tick: the
    // feet meet the face still rising, less than a step below the top and too close under it for a mantle.
    r.a.pos.z = -12 + HULL_RADIUS + 1.5
    applyKnockback(r.a, v3(0, 0, -3.5))
    r.cmd.buttons = BTN_JUMP
    tick(r)
    r.cmd.buttons = 0
    near(speedOf(r.a), 11.9, 12.1, 'entry speed')
    assert.equal(last(r, 'jump')?.kind, 'ground')
    let slowest = speedOf(r.a)
    const landed = tickUntil(r, 120, (q) => {
        slowest = Math.min(slowest, speedOf(q.a))
        return q.a.onGround && q.a.pos.y > 0.99
    })
    assert.ok(landed > 0, 'arrives on the ledge')
    near(r.a.pos.y, 1.0, 1.002, 'standing on top')
    assert.ok(slowest > 11, `never loses the run on the lip: slowest ${slowest}`)
    assert.ok(!embedded(r.w, r.a))
    note('1.0 m ledge, jump 1.5 m before it at 12 m/s', `${slowest.toFixed(2)} m/s slowest, on top`)
})

test('mantle: needs intent, a ledge in reach, and room; a buffered jump hops off the top', () => {
    const ledge = (): Brush[] => [floor(), boxBrush(-6, 0, -40, 6, 2.2, -12)]
    // Looking away from the wall while drifting into it backward: no mantle.
    const r = makeRig(ledge(), 0, 0, -8, Math.PI)
    r.cmd.moveZ = -1
    tick(r, 40)
    r.cmd.buttons = BTN_JUMP
    tick(r)
    r.cmd.buttons = 0
    tick(r, 80)
    assert.equal(count(r, 'mantle'), 0, 'not without looking at it')

    // Too high for a single jump: 2.6 m.
    const high = makeRig([floor(), boxBrush(-6, 0, -40, 6, 2.6, -12)], 0, 0, 0)
    runUp(high)
    tickUntil(high, 200, (q) => q.a.pos.z < -9)
    high.cmd.buttons = BTN_JUMP
    tick(high)
    high.cmd.buttons = 0
    tick(high, 100)
    assert.equal(count(high, 'mantle'), 0, '2.6 m is out of reach of one jump')
    // ...and in reach of two.
    const two = makeRig([floor(), boxBrush(-6, 0, -40, 6, 3.3, -12)], 0, 0, 0)
    runUp(two)
    tickUntil(two, 200, (q) => q.a.pos.z < -8)
    two.cmd.buttons = BTN_JUMP
    tick(two)
    two.cmd.buttons = 0
    tick(two, 36)
    two.cmd.buttons = BTN_JUMP
    tick(two)
    two.cmd.buttons = 0
    tickUntil(two, 200, (q) => q.a.onGround)
    near(two.a.pos.y, 3.3, 3.302, 'a double jump mantles 3.3 m')

    // A slot 1.2 m high on top of the ledge: arrive crouched.
    const slot = makeRig([floor(), boxBrush(-6, 0, -40, 6, 2.2, -12), boxBrush(-6, 3.4, -40, 6, 6, -12.2)], 0, 0, 0)
    runUp(slot)
    tickUntil(slot, 200, (q) => q.a.pos.z < -9)
    slot.cmd.buttons = BTN_JUMP
    tick(slot)
    slot.cmd.buttons = 0
    tickUntil(slot, 200, (q) => count(q, 'mantle') === 1 && !q.a.mantling)
    assert.ok(slot.a.crouched, 'arrives crouched under the low ceiling')
    assert.ok(!embedded(slot.w, slot.a))

    // The mantle-hop.
    const hop = makeRig(ledge(), 0, 0, 0)
    runUp(hop)
    tickUntil(hop, 200, (q) => q.a.pos.z < -9)
    hop.cmd.buttons = BTN_JUMP
    tick(hop)
    hop.cmd.buttons = 0
    tickUntil(hop, 120, (q) => q.a.mantling)
    tick(hop, hop.a.mantleDuration - 6)
    hop.cmd.buttons = BTN_JUMP
    tick(hop)
    hop.cmd.buttons = 0
    tickUntil(hop, 10, (q) => !q.a.mantling)
    assert.equal(last(hop, 'jump')?.kind, 'ground')
    near(hop.a.vel.y, 6.9, 6.9, 'jumps on the last tick of the mantle')
    near(speedOf(hop.a), 7.2, 7.25, 'with the speed handed back')
})

// ---- grapple -----------------------------------------------------------------------------------------------------

/** View pitch that hooks the 14.5 m ceiling so the rope is 75 degrees up once the Runner has flown under it. */
const STEEP_AIM_RAD = (66 * Math.PI) / 180

/** A beam whose near face is 16 m ahead and 8 m up from a run down -Z. */
const beamCourse = (flags = 0): Brush[] => [floor(), boxBrush(-3, 7.5, -57, 3, 8.5, -56, 0, flags)]

function aimAt(r: Rig, x: number, y: number, z: number): void {
    const eye = eyePos(r.a, v3())
    r.cmd.yaw = yawOf(x - eye.x, z - eye.z)
    r.cmd.pitch = Math.atan2(y - eye.y, Math.hypot(x - eye.x, z - eye.z))
}

function grappleRun(holdTicks: number): { r: Rig; start: number; exit: number; exitUp: number; held: number } {
    const r = makeRig(beamCourse(), 0, 0, 0)
    runUp(r)
    tickUntil(r, 800, (q) => q.a.pos.z < -40)
    const start = speedOf(r.a)
    aimAt(r, 0, 8, -56)
    r.cmd.buttons = BTN_GRAPPLE
    const flight = tickUntil(r, 60, (q) => q.a.grapple === GRAPPLE_ATTACHED)
    assert.ok(flight > 0 && flight <= 30, `hook flight ${flight} ticks`)
    r.cmd.pitch = 0
    r.cmd.yaw = 0
    const held = tickUntil(r, holdTicks, (q) => q.a.grapple === GRAPPLE_IDLE)
    if (held < 0) {
        r.cmd.buttons = 0
        tick(r)
        assert.equal(r.a.grapple, GRAPPLE_IDLE, 'button up lets go')
    }
    return { r, start, exit: Math.hypot(r.a.vel.x, r.a.vel.y, r.a.vel.z), exitUp: r.a.vel.y, held }
}

test('grapple: the hook flies, bites, pulls, and a held rope slings past the anchor', () => {
    const sling = grappleRun(400)
    const r = sling.r
    assert.equal(count(r, 'grappleFire'), 1)
    const attach = last(r, 'grappleAttach')
    assert.ok(attach !== null && attach.enemy === -1)
    near(attach?.pos.z ?? 0, -56.01, -55.99, 'anchor on the near face of the beam')
    assert.ok(sling.held > 0, 'holding releases by itself')
    near(sling.held * DT, 0.7, 1.4, 'seconds on the rope')
    assert.equal(last(r, 'grappleRelease')?.attached, true)
    assert.ok(sling.exit > sling.start + 6, `started at ${sling.start}, released at ${sling.exit}`)
    near(speedOf(r.a), 15, 21.01, 'horizontal sling speed')
    assert.ok(sling.exitUp <= MOVE.grappleExitUpMaxMps + 1e-9, 'rise is clamped on release')
    assert.equal(r.a.grappleCooldown, MOVE.grappleCooldownTicks)
    assert.equal(r.a.airJumps, 1)

    // It carries: no friction bites for a moment even if the feet touch.
    const z = r.a.pos.z
    tick(r, 60)
    assert.ok(z - r.a.pos.z > 0.45 * speedOf(r.a), 'still travelling')

    const tug = grappleRun(30)
    assert.ok(tug.exit > tug.start + 4, `a quarter-second tug: ${tug.start} to ${tug.exit}`)
    note(
        'grapple sling, held',
        `${speedOf(r.a).toFixed(2)} m/s horizontal, ${sling.exitUp.toFixed(1)} up, ` +
            `after ${(sling.held * DT).toFixed(2)} s`,
    )
    note('grapple tug, 0.25 s', `${tug.exit.toFixed(2)} m/s`)
})

test('grapple: misses, refusals, taps and jumps', () => {
    // Nothing in range.
    const miss = makeRig([floor()], 0, 0, 0)
    miss.cmd.pitch = 0.5
    miss.cmd.buttons = BTN_GRAPPLE
    const flown = tickUntil(miss, 100, (q) => q.a.grapple === GRAPPLE_IDLE)
    near(flown, 40, 42, 'ticks to fly 27 m')
    assert.equal(last(miss, 'grappleRelease')?.attached, false)
    assert.equal(miss.a.grappleCooldown, MOVE.grappleMissCooldownTicks)

    // A surface that refuses the hook.
    const refused = makeRig(beamCourse(SURF_NOGRAPPLE), 0, 0, -40)
    aimAt(refused, 0, 8, -56)
    refused.cmd.buttons = BTN_GRAPPLE
    tickUntil(refused, 60, (q) => q.a.grapple === GRAPPLE_IDLE)
    assert.equal(count(refused, 'grappleAttach'), 0)
    assert.equal(last(refused, 'grappleRelease')?.attached, false)

    // A tap is not a dead click: the rope holds for a moment and gives a tug.
    const tap = makeRig(beamCourse(), 0, 0, -40)
    aimAt(tap, 0, 8, -56)
    tap.cmd.buttons = BTN_GRAPPLE
    tick(tap, 2)
    tap.cmd.buttons = 0
    tickUntil(tap, 60, (q) => q.a.grapple === GRAPPLE_ATTACHED)
    assert.equal(count(tap, 'grappleAttach'), 1)
    const tapHeld = tickUntil(tap, 60, (q) => q.a.grapple === GRAPPLE_IDLE)
    near(tapHeld, MOVE.grappleMinHoldTicks - 1, MOVE.grappleMinHoldTicks, 'a tap holds the minimum')
    assert.ok(Math.hypot(tap.a.vel.x, tap.a.vel.y, tap.a.vel.z) > 5, 'and it tugged')
    // The cooldown scales with the time attached: 36 after a miss, 150 from 60 ticks on the rope.
    assert.equal(tap.a.grappleCooldown, 70, 'an 18-tick tap costs 70 ticks, not the miss cooldown')

    // Jump cuts the rope and is a double jump.
    const jump = makeRig(beamCourse(), 0, 0, -40)
    aimAt(jump, 0, 8, -56)
    jump.cmd.buttons = BTN_GRAPPLE
    tickUntil(jump, 60, (q) => q.a.grapple === GRAPPLE_ATTACHED)
    tick(jump, 40)
    jump.cmd.buttons = BTN_GRAPPLE | BTN_JUMP
    tick(jump)
    assert.equal(jump.a.grapple, GRAPPLE_IDLE)
    assert.equal(last(jump, 'jump')?.kind, 'double')
    assert.equal(jump.a.grappleTicks, 41)
    assert.equal(jump.a.grappleCooldown, 114, '41 of the 60 ticks that earn the full cooldown: 36 + 114 * 41 / 60')

    // A press just before the cooldown ends still fires.
    const early = makeRig([floor()], 0, 0, 0)
    early.cmd.pitch = 0.5
    early.cmd.buttons = BTN_GRAPPLE
    tickUntil(early, 100, (q) => q.a.grapple === GRAPPLE_IDLE)
    early.cmd.buttons = 0
    tick(early, MOVE.grappleMissCooldownTicks - 6)
    early.cmd.buttons = BTN_GRAPPLE
    tick(early)
    early.cmd.buttons = 0
    assert.equal(count(early, 'grappleFire'), 1)
    tick(early, 8)
    assert.equal(count(early, 'grappleFire'), 2, 'the buffered press fired')
})

test('grapple: a beam that crosses the rope takes the hook instead of cutting it', () => {
    // The gym, facing the gantries: the hook flies 35 ticks, and by then the run has put the first beam in the line.
    const w = makeWorld([])
    w.level = buildGym()
    const a = createActor(0, 'runner', 0)
    w.actors.push(a)
    const spawn = w.level.spawns[3]
    spawnActor(w, a, spawn)
    w.events.length = 0
    const r: Rig = { w, a, cmd: { moveX: 0, moveZ: 1, yaw: spawn.yaw, pitch: 0, buttons: 0, select: -1 }, log: [] }
    tick(r, 40)
    const entry = speedOf(a)
    near(entry, 8.49, 8.51, 'run speed')
    r.cmd.pitch = (52 * Math.PI) / 180
    r.cmd.buttons = BTN_GRAPPLE
    let attachedTicks = 0
    let exit = -1
    for (let i = 0; i < 120; i++) {
        tick(r)
        if (a.grapple === GRAPPLE_ATTACHED) attachedTicks++
        else if (attachedTicks > 0 && exit < 0) exit = speedOf(a)
    }
    assert.equal(count(r, 'grappleAttach'), 1, 'one attach: the move of the anchor is not a second bite')
    assert.ok(attachedTicks >= 30, `attached ${attachedTicks} ticks`)
    assert.ok(exit > entry + 1, `exit ${exit.toFixed(2)} m/s on ${entry.toFixed(2)} in`)
    assert.ok(!embedded(w, a))
    note('grapple on the run, gym field, pitch 52', `${attachedTicks} ticks attached, ${exit.toFixed(2)} m/s out`)

    // The same, by hand: hooked to a beam, then put behind a wall. A wall that would refuse the hook in flight
    // cuts the rope as it always did; one that would take it becomes the anchor.
    for (const flags of [SURF_NOGRAPPLE, 0]) {
        const wall = boxBrush(5, 0, -12, 40, 30, -11, 0, flags)
        const q = makeRig([floor(), boxBrush(-10, 10, -21, 10, 11, -20), wall], 0, 0, 0)
        aimAt(q, 0, 10.5, -20)
        q.cmd.buttons = BTN_GRAPPLE
        assert.ok(tickUntil(q, 60, (s) => s.a.grapple === GRAPPLE_ATTACHED) > 0, 'the beam takes the hook')
        v3set(q.a.pos, 30, 0, 0)
        v3set(q.a.vel, 0, 0, 0)
        tick(q, MOVE.grappleBlockedTicks - 1)
        assert.equal(q.a.grapple, GRAPPLE_ATTACHED, 'a moment of grace')
        near(q.a.grapplePoint.z, -20.01, -19.99, 'still on the beam')
        tick(q)
        if (flags !== 0) {
            assert.equal(q.a.grapple, GRAPPLE_IDLE, 'a wall that refuses the hook cuts the rope')
        } else {
            assert.equal(q.a.grapple, GRAPPLE_ATTACHED, 'a wall that takes the hook takes the rope')
            near(q.a.grapplePoint.z, -11.01, -10.99, 'the anchor is on the wall')
            assert.equal(q.a.grappleBlockedTicks, 0)
            const dy = q.a.grapplePoint.y - (q.a.pos.y + MOVE.grappleChestM)
            const len = Math.hypot(q.a.grapplePoint.x - q.a.pos.x, dy, q.a.grapplePoint.z - q.a.pos.z)
            assert.ok(q.a.grappleLen <= len + 0.5, 'the rope is as long as the way to the new anchor')
            tick(q, 3 * MOVE.grappleBlockedTicks)
            assert.equal(q.a.grapple, GRAPPLE_ATTACHED, 'and the new anchor is in plain sight')
        }
        assert.equal(count(q, 'grappleAttach'), 1)
    }
})

test('grapple: a hook on the floor ahead is a tug, not a sling', () => {
    const r = makeRig([floor()], 0, 0, 0)
    runUp(r)
    const start = speedOf(r.a)
    aimAt(r, 0, 0, r.a.pos.z - 16)
    r.cmd.buttons = BTN_GRAPPLE
    assert.ok(tickUntil(r, 60, (q) => q.a.grapple === GRAPPLE_ATTACHED) > 0, 'the floor takes the hook')
    near(r.a.grappleCapMps, start + 6.99, start + 7.01, 'the cap is the entry speed plus the gain')
    r.cmd.pitch = 0
    assert.ok(tickUntil(r, 400, (q) => q.a.grapple === GRAPPLE_IDLE) > 0, 'holding releases by itself')
    near(speedOf(r.a), start + 3, 15.6, 'horizontal exit from a floor hook')
    note('grapple, floor hook 16 m ahead, held', `${start.toFixed(1)} in, ${speedOf(r.a).toFixed(2)} m/s out`)
})

test('grapple: a held rope on a steep anchor lets go before it winches your speed away', () => {
    // A ceiling 14.5 m up: hooked 14 m away, the rope stands about 75 degrees above the horizon.
    const r = makeRig([floor(), boxBrush(-10, 14.5, -200, 10, 15.5, 200)], 0, 0, 0)
    runUp(r)
    applyKnockback(r.a, v3(0, 0, -6))
    r.cmd.buttons = BTN_JUMP
    tick(r)
    r.cmd.moveZ = 0
    near(speedOf(r.a), 14.4, 14.6, 'entry speed')
    r.cmd.pitch = STEEP_AIM_RAD
    r.cmd.buttons = BTN_GRAPPLE
    assert.ok(tickUntil(r, 60, (q) => q.a.grapple === GRAPPLE_ATTACHED) > 0, 'the ceiling takes the hook')
    const up = r.a.grapplePoint.y - (r.a.pos.y + MOVE.grappleChestM)
    const elevDeg = (Math.asin(up / r.a.grappleLen) * 180) / Math.PI
    near(elevDeg, 73, 77, 'rope elevation at attach')
    r.cmd.pitch = 0
    const held = tickUntil(r, 400, (q) => q.a.grapple === GRAPPLE_IDLE)
    assert.ok(held > 0, 'holding releases by itself')
    assert.ok(speedOf(r.a) >= 14, `entered at 14.5, left at ${speedOf(r.a)}`)
    assert.ok(r.a.vel.z < 0, 'still travelling the way it came')
    note('grapple, 75 degree anchor, held', `14.5 in, ${speedOf(r.a).toFixed(2)} m/s out after ${held} ticks`)
})

test('grapple: an anchor overhead lifts you a little above itself and no further', () => {
    const r = makeRig([floor(), boxBrush(-1, 12, -1, 1, 13, 1)], 0, 0, 0)
    r.cmd.pitch = (89 * Math.PI) / 180
    r.cmd.buttons = BTN_GRAPPLE
    tickUntil(r, 60, (q) => q.a.grapple === GRAPPLE_ATTACHED)
    assert.ok(!r.a.onGround, 'the rope pops you off the ground')
    tickUntil(r, 400, (q) => q.a.grapple === GRAPPLE_IDLE)
    let top = 0
    tickUntil(r, 600, (q) => {
        top = Math.max(top, q.a.pos.y + HULL_HEIGHT)
        return q.a.onGround
    })
    assert.ok(top < 12, `never hits the beam: head reached ${top}`)
    assert.ok(top > 9, `but it did lift: head reached ${top}`)
})

test('grapple: bites an enemy capsule, follows it, and lets go when it dies', () => {
    const r = makeRig([floor()], 0, 0, 0)
    const e: Enemy = {
        id: 7,
        kind: ENEMY_TARGET,
        alive: true,
        pos: v3(0, 3, -18),
        prevPos: v3(0, 3, -18),
        vel: v3(),
        yaw: 0,
        prevYaw: 0,
        health: 100,
        maxHealth: 100,
        radius: 0.5,
        height: 1.6,
        state: 0,
        stateTicks: 0,
        flinchTicks: 0,
        home: v3(0, 3, -18),
        seed: 0,
    }
    r.w.enemies.push(e)
    aimAt(r, 0.3, 3.9, -18)
    r.cmd.buttons = BTN_GRAPPLE
    tickUntil(r, 60, (q) => q.a.grapple === GRAPPLE_ATTACHED)
    assert.equal(r.a.grappleEnemy, 7)
    assert.equal(last(r, 'grappleAttach')?.enemy, 7)
    assert.equal(e.flinchTicks, MOVE.grappleEnemyFlinchTicks)
    e.pos.x = 2
    tick(r)
    near(r.a.grapplePoint.x, 2, 2, 'the anchor follows the enemy')
    tick(r, 20)
    assert.ok(r.a.vel.x > 0.5, 'and so does the pull')
    e.alive = false
    tick(r)
    assert.equal(r.a.grapple, GRAPPLE_IDLE)
    assert.equal(r.a.grappleEnemy, -1)

    // Held all the way in: it lets go before the Runner is inside the enemy.
    const s = makeRig([floor()], 0, 0, 0)
    const f: Enemy = { ...e, id: 9, alive: true, pos: v3(0, 0, -15), prevPos: v3(0, 0, -15), vel: v3(), flinchTicks: 0 }
    s.w.enemies.push(f)
    aimAt(s, 0, 1, -15)
    s.cmd.buttons = BTN_GRAPPLE
    tickUntil(s, 60, (q) => q.a.grapple === GRAPPLE_ATTACHED)
    tickUntil(s, 400, (q) => q.a.grapple === GRAPPLE_IDLE)
    assert.ok(Math.abs(s.a.pos.z + 15) > MOVE.grappleNearEnemyM - 0.5, `released ${Math.abs(s.a.pos.z + 15)} m out`)
})

// ---- knockback, crouch, safety -----------------------------------------------------------------------------------

test('knockback: adds velocity, suspends friction, lifts off the ground', () => {
    const r = makeRig([floor()], 0, 0, 0)
    applyKnockback(r.a, v3(6, 0, 0))
    tick(r, MOVE.knockbackTicks - 1)
    near(r.a.vel.x, 5.99, 6.01, 'no friction while the knockback runs')
    tick(r, 40)
    assert.ok(r.a.vel.x < 2, 'friction is back afterwards')

    const up = makeRig([floor()], 0, 0, 0)
    applyKnockback(up.a, v3(0, 9, 0))
    assert.ok(!up.a.onGround)
    tick(up, 10)
    assert.ok(up.a.pos.y > 0.6, 'blast jump')
    // A jump a beat after the blast still stacks on it.
    up.cmd.buttons = BTN_JUMP
    tick(up)
    assert.equal(last(up, 'jump')?.kind, 'ground')
    assert.ok(up.a.vel.y > 13, `stacked: ${up.a.vel.y}`)
    assert.equal(up.a.airJumps, 1)
})

test('no tunneling at 40 m/s', () => {
    // Thin plates: a wall 5 cm thick ahead, a floor 5 cm thick below.
    const brushes = [boxBrush(-20, -0.05, -40, 20, 0, 20), boxBrush(-20, 0, -30.05, 20, 30, -30)]
    const r = makeRig(brushes, 0, 0, 0)
    r.a.vel.z = -40
    r.a.onGround = false
    r.a.pos.y = 0.5
    tick(r, 120)
    assert.ok(r.a.pos.z > -30 + HULL_RADIUS, `stopped by the wall at z ${r.a.pos.z}`)
    assert.ok(r.a.pos.y >= 0, 'and by the floor')

    const fall = makeRig(brushes, 0, 25, 0)
    fall.a.vel.y = -40
    fall.a.vel.z = -40
    tick(fall, 240)
    assert.ok(fall.a.pos.y >= 0 && fall.a.pos.y < 0.01, `landed on the plate at y ${fall.a.pos.y}`)
    assert.ok(fall.a.pos.z > -30 + HULL_RADIUS)
    assert.ok(fall.a.onGround)

    // Diagonally into a corner, sliding and wall-running states included, for a long time.
    const corner = makeRig(brushes.concat(boxBrush(19.95, 0, -40, 20, 30, 20)), 0, 0, 0)
    for (let i = 0; i < 400; i++) {
        if (i % 40 === 0) v3set(corner.a.vel, 40, i % 80 === 0 ? 12 : -40, -40)
        corner.cmd.buttons = i % 3 === 0 ? BTN_CROUCH : 0
        tick(corner)
        assert.ok(corner.a.pos.x < 19.95 && corner.a.pos.z > -30 && corner.a.pos.y >= 0, `escaped at tick ${i}`)
    }
})

// ---- a busy little level and seeded random input ---------------------------------------------------------------

/** Floor, walls and a lid, with a bit of everything inside: ramps, stairs, a steep bank, pillars, a tunnel, a pit. */
function playground(): Brush[] {
    const b: Brush[] = [
        boxBrush(-20, -1, -20, 20, 0, 20),
        boxBrush(-21, 0, -21, -20, 14, 21),
        boxBrush(20, 0, -21, 21, 14, 21),
        boxBrush(-21, 0, -21, 21, 14, -20),
        boxBrush(-21, 0, 20, 21, 14, 21),
        boxBrush(-21, 14, -21, 21, 15, 21),
        // ramps up to a deck, and the deck
        wedgeBrush(-18, 0, -6, -12, 2.2, 0, 3),
        boxBrush(-18, 0, -14, -12, 2.2, -6),
        wedgeBrush(-12, 0, -14, -6, 2.2, -8, 1),
        // stairs
        boxBrush(10, 0, 10, 14, 0.4, 18),
        boxBrush(11, 0.4, 10, 14, 0.8, 18),
        boxBrush(12, 0.8, 10, 14, 1.2, 18),
        boxBrush(13, 1.2, 10, 14, 1.6, 18),
        // a steep bank and a crease behind it
        obbBrush(v3(12, 1.5, -12), v3(4, 0.5, 5), 0.3, 0, 1.0),
        // pillars: square, rotated, hexagonal
        boxBrush(-2, 0, -2, 0, 6, 0),
        obbBrush(v3(5, 3, 3), v3(0.8, 3, 0.8), 0.6, 0, 0),
        prismBrush([-8, 8, -7, 6.3, -5, 6.3, -4, 8, -5, 9.7, -7, 9.7], 0, 5),
        // a tunnel to crouch through, a slab to mantle, a beam to grapple
        boxBrush(2, 1.15, -18, 8, 3, -12),
        boxBrush(-16, 0, 8, -10, 1.0, 14),
        boxBrush(-6, 9, -1, 10, 9.6, 1),
        // a tilted plate and a thin fin
        obbBrush(v3(0, 2.5, 12), v3(3, 0.15, 2), 0.4, 0.5, 0.2),
        boxBrush(4, 0, -6, 4.1, 4, -1),
        // crates to mantle: one jump, a jump and a bit, a stack
        boxBrush(-12, 0, 2, -9, 1.3, 5),
        boxBrush(6, 0, 6, 9, 1.9, 9),
        boxBrush(14, 0, -4, 18, 1.2, 2),
        boxBrush(15.5, 1.2, -3, 18, 2.4, 1),
        obbBrush(v3(-13, 0.8, -17), v3(2, 0.8, 1.5), 0.5, 0, 0),
    ]
    return b
}

function randomCmd(rng: Rng, c: InputCmd, heldTicks: { left: number }): void {
    // Yaw wanders every tick; the rest changes in bursts, like hands do.
    c.yaw += rngRange(rng, -0.06, 0.06)
    if (heldTicks.left-- > 0) return
    heldTicks.left = 4 + rngInt(rng, 50)
    c.moveX = rngNext(rng) < 0.5 ? 0 : rngInt(rng, 3) - 1
    c.moveZ = rngNext(rng) < 0.7 ? 1 : rngInt(rng, 3) - 1
    c.pitch = rngRange(rng, -1.2, 1.4)
    if (rngNext(rng) < 0.2) c.yaw += rngRange(rng, -3, 3)
    c.buttons = 0
    if (rngNext(rng) < 0.45) c.buttons |= BTN_JUMP
    if (rngNext(rng) < 0.3) c.buttons |= BTN_CROUCH
    if (rngNext(rng) < 0.15) c.buttons |= BTN_GRAPPLE
}

function hashActor(h: number, a: Actor): number {
    h = hashMix(h, a.pos.x)
    h = hashMix(h, a.pos.y)
    h = hashMix(h, a.pos.z)
    h = hashMix(h, a.vel.x)
    h = hashMix(h, a.vel.y)
    h = hashMix(h, a.vel.z)
    h = hashMix(h, a.eyeHeight)
    h = hashMix(h, a.grapplePoint.x + a.grapplePoint.y + a.grapplePoint.z)
    const bits =
        (a.onGround ? 1 : 0) |
        (a.crouched ? 2 : 0) |
        (a.sliding ? 4 : 0) |
        (a.wallRunning ? 8 : 0) |
        (a.mantling ? 16 : 0) |
        (a.grapple << 5) |
        (a.airJumps << 8)
    return hashMix(h, bits)
}

type RandomRun = { hash: number; events: Map<string, number>; pathM: number; topSpeed: number }

function randomRun(seed: number, ticks: number, check: boolean): RandomRun {
    const r = makeRig(playground(), -3, 0, 5)
    const rng = rngMake(seed)
    const held = { left: 0 }
    const events = new Map<string, number>()
    let hash = 2166136261
    let pathM = 0
    let topSpeed = 0
    for (let i = 0; i < ticks; i++) {
        randomCmd(rng, r.cmd, held)
        // Now and then something shoves the Runner, as a weapon would.
        if (rngNext(rng) < 0.002) {
            applyKnockback(r.a, v3(rngRange(rng, -12, 12), rngRange(rng, -4, 12), rngRange(rng, -12, 12)))
        }
        const x = r.a.pos.x
        const z = r.a.pos.z
        r.w.events.length = 0
        r.w.tick++
        stepActorMove(r.w, r.a, r.cmd)
        for (const e of r.w.events) events.set(e.type, (events.get(e.type) ?? 0) + 1)
        hash = hashActor(hash, r.a)
        pathM += Math.hypot(r.a.pos.x - x, r.a.pos.z - z)
        topSpeed = Math.max(topSpeed, speedOf(r.a))
        if (!check) continue
        const a = r.a
        const finite = a.pos.x + a.pos.y + a.pos.z + a.vel.x + a.vel.y + a.vel.z + a.eyeHeight
        assert.ok(finite - finite === 0, `tick ${i}: not finite`)
        assert.ok(Math.abs(a.pos.x) < 20 && Math.abs(a.pos.z) < 20 && a.pos.y > -0.01 && a.pos.y < 14, `tick ${i}: out`)
        // A mantle is a traced path that passes through the lip by design; everything else stays out of solid.
        const at = `${a.pos.x}, ${a.pos.y}, ${a.pos.z}`
        if (!a.mantling) assert.ok(!embedded(r.w, a), `tick ${i}: inside geometry at ${at}`)
        assert.ok(a.eyeHeight >= EYE_HEIGHT_LOW - MOVE.eyeMaxLagM - 1e-9 && a.eyeHeight <= EYE_HEIGHT + 1e-9)
    }
    // Not wedged anywhere: with plain inputs the Runner still gets around.
    if (check) {
        r.cmd.buttons = 0
        r.cmd.moveX = 0
        r.cmd.moveZ = 1
        let moved = 0
        for (let i = 0; i < 480; i++) {
            if (i % 120 === 0) r.cmd.yaw += 1.7
            r.cmd.buttons = i % 60 === 0 ? BTN_JUMP : 0
            const x = r.a.pos.x
            const z = r.a.pos.z
            tick(r)
            moved += Math.hypot(r.a.pos.x - x, r.a.pos.z - z)
        }
        assert.ok(moved > 8, `seed ${seed}: wedged, moved ${moved} m in 4 s`)
    }
    return { hash, events, pathM, topSpeed }
}

test('determinism: the same inputs give the same hash, different inputs do not', () => {
    const a = randomRun(1234, 3000, false)
    const b = randomRun(1234, 3000, false)
    const c = randomRun(1235, 3000, false)
    assert.equal(a.hash, b.hash)
    assert.notEqual(a.hash, c.hash)
})

test('never stuck in geometry over 60 seconds of seeded random input', () => {
    const seen = new Map<string, number>()
    let pathM = 0
    for (const seed of [1, 2, 3, 4, 5]) {
        const run = randomRun(seed, 60 * TICK_HZ, true)
        for (const [type, n] of run.events) seen.set(type, (seen.get(type) ?? 0) + n)
        pathM += run.pathM
        assert.ok(run.topSpeed < 45, `seed ${seed}: top speed ${run.topSpeed}`)
    }
    // The run only proves something if it really went through every state.
    for (const type of ['jump', 'land', 'slideStart', 'slideEnd', 'wallrunStart', 'wallrunEnd', 'mantle']) {
        assert.ok((seen.get(type) ?? 0) >= 5, `random input produced ${seen.get(type) ?? 0} ${type} events`)
    }
    for (const type of ['grappleFire', 'grappleAttach', 'grappleRelease']) {
        assert.ok((seen.get(type) ?? 0) >= 20, `random input produced ${seen.get(type) ?? 0} ${type} events`)
    }
    assert.ok(pathM > 1500, `travelled ${pathM} m in 300 s`)
})

test('speed: at least 10,000 ticks a second for one actor', () => {
    randomRun(77, 20000, false)
    const ticks = 240000
    const t0 = performance.now()
    randomRun(78, ticks, false)
    const perSecond = ticks / ((performance.now() - t0) / 1000)
    note('ticks per second, one actor', `${Math.round(perSecond).toLocaleString('en-US')}`)
    assert.ok(perSecond >= 10000, `${perSecond} ticks a second`)
})

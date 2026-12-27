// Feel, in numbers. Plays the named scripts of src/bots/scripted.ts through the headless simulation and prints what
// came out: speeds per movement script, time to kill per weapon, the checks of docs/FEEL.md that these scripts can
// measure, and how many ticks a second the simulation runs. Deterministic for a given seed, apart from that last
// figure.
//
//   node tools/metrics.ts              the tables
//   node tools/metrics.ts --strict     also exit 1 when a check is outside its band (for a tuning loop)
//   node tools/metrics.ts --json       one JSON object instead of tables
//   node tools/metrics.ts --seed 7     another seed: targets drift differently, spread rolls differently

import { parseArgs } from 'node:util'

import type { Script, ScriptResult } from '../src/bots/scripted.ts'
import {
    CLIMB_STEPS,
    FIRE_KICKSHOT,
    FIRE_KICKSHOT_20M,
    FIRE_LANCE,
    FIRE_SCRIPT_LEAD_TICKS,
    FIRE_STITCH,
    FIRE_STITCH_20M,
    FIRE_STITCH_45M,
    FIRE_STITCH_45M_BURST,
    FIRE_THUMPER,
    JUMP_STANDING,
    LAP,
    makeMasher,
    MOVE_SCRIPTS,
    RUN_STRAIGHT,
    runScript,
    SLIDE_FLAT,
    SLIDE_RAMP,
    STOP_FROM_RUN,
    STRAFE_JUMP_STRAIGHT,
    WALLRUN_TRENCH,
} from '../src/bots/scripted.ts'
import { v3lenXZ } from '../src/sim/math.ts'
import { MOVE } from '../src/sim/tuning.ts'
import type { InputCmd } from '../src/sim/types.ts'
import { TICK_HZ } from '../src/sim/types.ts'
import { createWorld, makeCmd, stepWorld } from '../src/sim/world.ts'

const { values: args } = parseArgs({
    options: {
        seed: { type: 'string', default: '1' },
        strict: { type: 'boolean', default: false },
        json: { type: 'boolean', default: false },
    },
})
const SEED = Number(args.seed)

// ---- running -------------------------------------------------------------------------------------------------------

type Sample = { tick: number; speed: number; x: number; y: number; z: number; onGround: boolean; sliding: boolean }

type MoveRun = { script: Script; result: ScriptResult; samples: Sample[]; events: Map<string, number[]> }

/** Plays a movement script in a fresh world and keeps a per-tick trace of the actor and the tick of every event. */
function runMove(script: Script): MoveRun {
    const w = createWorld({ seed: SEED })
    const a = w.actors[0]
    const samples: Sample[] = []
    const events = new Map<string, number[]>()
    const result = runScript(w, 0, script, (_, tick) => {
        samples.push({
            tick,
            speed: v3lenXZ(a.vel),
            x: a.pos.x,
            y: a.pos.y,
            z: a.pos.z,
            onGround: a.onGround,
            sliding: a.sliding,
        })
        for (const e of w.events) {
            if (!('actor' in e) || e.actor !== 0) continue
            const list = events.get(e.type)
            if (list === undefined) events.set(e.type, [tick])
            else list.push(tick)
        }
    })
    return { script, result, samples, events }
}

type FireRun = {
    script: Script
    killed: boolean
    ttkS: number // from the trigger press to the kill
    shots: number
    hits: number // hit events: one per pellet for the Kickshot
    crits: number
    damage: number
    distM: number
}

/** Plays a fire script until its target dies. */
function runFire(script: Script, enemyIndex: number): FireRun {
    const w = createWorld({ seed: SEED })
    const out: FireRun = { script, killed: false, ttkS: NaN, shots: 0, hits: 0, crits: 0, damage: 0, distM: 0 }
    const target = w.enemies[enemyIndex]
    const id = target.id
    runScript(w, 0, script, (_, tick) => {
        if (tick === 1) out.distM = Math.hypot(target.pos.x - w.actors[0].pos.x, target.pos.z - w.actors[0].pos.z)
        for (const e of w.events) {
            if (e.type === 'fire' && e.actor === 0) out.shots++
            else if (e.type === 'hit' && e.enemy === id) {
                out.hits++
                out.damage += e.damage
                if (e.crit) out.crits++
            } else if (e.type === 'enemyDie' && e.enemy === id) {
                out.killed = true
                // The trigger goes down on the tick after the lead.
                out.ttkS = (tick - (FIRE_SCRIPT_LEAD_TICKS + 1)) / TICK_HZ
            }
        }
        return out.killed
    })
    return out
}

/** Ticks a second for `actors` mashers sharing one gym, measured over `ticks` after a warm-up. */
function throughput(actors: number, ticks: number): number {
    const roster = []
    for (let i = 0; i < actors; i++) roster.push({ name: `masher${i}`, team: i })
    const w = createWorld({ seed: SEED, actors: roster })
    const cmds: InputCmd[] = []
    const mashers: ((cmd: InputCmd) => void)[] = []
    for (let i = 0; i < actors; i++) {
        const cmd = makeCmd()
        cmd.yaw = w.actors[i].yaw
        cmds.push(cmd)
        mashers.push(makeMasher(100 + i))
    }
    const run = (n: number): void => {
        for (let t = 0; t < n; t++) {
            for (let i = 0; i < actors; i++) mashers[i](cmds[i])
            stepWorld(w, cmds)
        }
    }
    run(3000)
    const t0 = performance.now()
    run(ticks)
    return ticks / ((performance.now() - t0) / 1000)
}

// ---- the lap, by sector --------------------------------------------------------------------------------------------

type Sector = { name: string; timeS: number; avgSpeed: number; exitSpeed: number }

// Each sector ends the first time the runner is past its gate; the gates follow the lap around the gym.
const LAP_GATES: { name: string; passed: (s: Sample) => boolean }[] = [
    { name: 'straight (slide, hops)', passed: (s) => s.x > 24 },
    { name: 'mantle steps', passed: (s) => s.onGround && s.y > 4.9 },
    { name: 'deck', passed: (s) => s.z < -16 && s.x < 37.5 },
    { name: 'slide ramp', passed: (s) => s.x < 18 },
    { name: 'wall-run trench', passed: (s) => s.x < -30 },
    { name: 'surf valley and home', passed: (s) => s.x > -41 && s.z > 15 },
]

/** Splits the lap's trace at the gates. A lap that never reaches a gate has fewer sectors than gates. */
function lapSectors(lap: MoveRun): Sector[] {
    const out: Sector[] = []
    let from = 0
    for (const gate of LAP_GATES) {
        let i = from
        while (i < lap.samples.length && !gate.passed(lap.samples[i])) i++
        if (i >= lap.samples.length) break
        let sum = 0
        for (let k = from; k <= i; k++) sum += lap.samples[k].speed
        out.push({
            name: gate.name,
            timeS: (i + 1 - from) / TICK_HZ,
            avgSpeed: sum / (i + 1 - from),
            exitSpeed: lap.samples[i].speed,
        })
        from = i + 1
    }
    return out
}

// ---- derived figures -----------------------------------------------------------------------------------------------

type Check = { name: string; value: number; lo: number; hi: number; unit: string; pass: boolean }
const checks: Check[] = []

function check(name: string, value: number, lo: number, hi: number, unit: string): void {
    checks.push({ name, value, lo, hi, unit, pass: value >= lo && value <= hi })
}

const firstTick = (run: MoveRun, type: string, after = 0): number => {
    const list = run.events.get(type)
    if (list === undefined) return -1
    for (const t of list) if (t > after) return t
    return -1
}

const at = (run: MoveRun, tick: number): Sample => run.samples[Math.max(0, Math.min(run.samples.length - 1, tick - 1))]

function movementChecks(runs: Map<Script, MoveRun>): void {
    const get = (s: Script): MoveRun => {
        const r = runs.get(s)
        if (r === undefined) throw new Error(`metrics: ${s.name} was not run`)
        return r
    }

    // Rest to 99% of run speed.
    const run = get(RUN_STRAIGHT)
    const full = run.samples.find((s) => s.speed >= MOVE.runSpeedMps * 0.99)
    check('rest to 99% of run speed', full === undefined ? NaN : full.tick, 13, 15, 'ticks')
    check('run speed', run.result.topSpeed, 8.45, 8.55, 'm/s')

    // Run to rest: ticks after the keys are released until the speed is zero.
    const stop = get(STOP_FROM_RUN)
    const release = STOP_FROM_RUN.segments[0].ticks
    const rest = stop.samples.find((s) => s.tick > release && s.speed === 0)
    check('run to rest', rest === undefined ? NaN : rest.tick - release, 42, 46, 'ticks')
    check('stopping distance', rest === undefined ? NaN : rest.x - at(stop, release).x, 1.0, 1.3, 'm')

    // Standing jump: apex above the floor, ticks from the jump to the landing.
    const jump = get(JUMP_STANDING)
    const up = firstTick(jump, 'jump')
    const down = firstTick(jump, 'land', up)
    let apex = 0
    for (const s of jump.samples) apex = Math.max(apex, s.y)
    check('jump apex', apex, 1.15, 1.23, 'm')
    check('jump air time', up < 0 || down < 0 ? NaN : down - up, 82, 84, 'ticks')

    // Perfect air strafe: d(v^2)/dt over the hops, from the first jump to the last sample.
    const strafe = get(STRAFE_JUMP_STRAIGHT)
    const j0 = firstTick(strafe, 'jump')
    if (j0 > 0) {
        const s0 = at(strafe, j0)
        const s1 = strafe.samples[strafe.samples.length - 1]
        const gain = (s1.speed * s1.speed - s0.speed * s0.speed) / ((s1.tick - s0.tick) / TICK_HZ)
        check('air strafe d(v^2)/dt', gain, 49, 55, 'm2/s3')
    } else check('air strafe d(v^2)/dt', NaN, 49, 55, 'm2/s3')
    // Every hop buffered: after the first jump the actor is never seen standing on the ground.
    let grounded = 0
    for (const s of strafe.samples) if (s.tick > j0 && s.onGround) grounded++
    check('strafe-jump ticks on the ground', j0 > 0 ? grounded : NaN, 0, 0, 'ticks')
    let offLane = 0
    for (const s of strafe.samples) offLane = Math.max(offLane, Math.abs(s.z - 20))
    check('strafe-jump weave off the lane axis', offLane, 0, 4.5, 'm')

    // Flat slide: the boost at entry, and how far the slide carries.
    const flat = get(SLIDE_FLAT)
    const in0 = firstTick(flat, 'slideStart')
    const out0 = firstTick(flat, 'slideEnd', in0)
    check('slide entry speed', in0 < 0 ? NaN : at(flat, in0).speed, 11.3, 11.6, 'm/s')
    check('flat slide length', in0 < 0 || out0 < 0 ? NaN : at(flat, out0).x - at(flat, in0).x, 18.5, 20.5, 'm')
    check('flat slide time', in0 < 0 || out0 < 0 ? NaN : (out0 - in0) / TICK_HZ, 2.3, 2.7, 's')

    // The slide ramp: 14.9 m at 19.7 degrees, entered at slide speed. FEEL's 16 m at 20 degrees gives 16.0.
    const ramp = get(SLIDE_RAMP)
    check('slide ramp top speed', ramp.result.topSpeed, 14.5, 16.5, 'm/s')

    // The routes. These are the level and the movement agreeing with each other: the ledges are in reach, the
    // panels are a kick and a double jump apart, the lap closes.
    const climb = get(CLIMB_STEPS)
    check('mantles up the steps', (climb.events.get('mantle') ?? []).length, 3, 3, 'mantles')
    check('climb ends on the deck', climb.result.endPos.y, 4.99, 5.01, 'm')
    const trench = get(WALLRUN_TRENCH)
    check('wall-runs across the trench', (trench.events.get('wallrunStart') ?? []).length, 3, 3, 'runs')
    check('trench crossed', trench.result.endPos.y > -0.01 && trench.result.endPos.x < -30 ? 1 : 0, 1, 1, '')
    check('wall-kick chain speed', trench.result.topSpeed, 14, 17, 'm/s')
    const lap = get(LAP)
    const closed = lapSectors(lap).length === LAP_GATES.length
    check('lap time', closed ? lap.result.ticks / TICK_HZ : NaN, 17, 23, 's')
    check('lap average speed', closed ? lap.result.avgSpeed : NaN, 11, 15, 'm/s')
}

function fireChecks(fire: FireRun[]): void {
    const by = (s: Script): FireRun => {
        const r = fire.find((f) => f.script === s)
        if (r === undefined) throw new Error(`metrics: ${s.name} was not run`)
        return r
    }
    // FEEL section 3, with perfect aim at a 100 health target: ten Stitch rounds, two Kickshot blasts at 8 m (all
    // ten pellets only land inside 6 m), one Thumper shell and its flight, one full Lance charge.
    check('Stitch time to kill, 8 m', by(FIRE_STITCH).ttkS, 0.6, 0.9, 's')
    check('Kickshot time to kill, 8 m', by(FIRE_KICKSHOT).ttkS, 0, 0.8, 's')
    check('Thumper time to kill, 8 m', by(FIRE_THUMPER).ttkS, 0.2, 0.4, 's')
    check('Lance time to kill, 8 m', by(FIRE_LANCE).ttkS, 0.58, 0.64, 's')
}

// ---- printing ------------------------------------------------------------------------------------------------------

function table(head: string[], rows: string[][]): string {
    const width = head.map((h, c) => Math.max(h.length, ...rows.map((r) => r[c].length)))
    const line = (cells: string[]): string =>
        cells.map((cell, c) => (c === 0 ? cell.padEnd(width[c]) : cell.padStart(width[c]))).join('  ')
    return [line(head), width.map((n) => '-'.repeat(n)).join('  '), ...rows.map(line)].join('\n')
}

const f = (x: number, digits = 2): string => (Number.isFinite(x) ? x.toFixed(digits) : 'n/a')

function main(): void {
    const moves = new Map<Script, MoveRun>()
    for (const s of MOVE_SCRIPTS) moves.set(s, runMove(s))

    const fire: FireRun[] = [
        runFire(FIRE_STITCH, 0),
        runFire(FIRE_KICKSHOT, 0),
        runFire(FIRE_THUMPER, 0),
        runFire(FIRE_LANCE, 0),
        runFire(FIRE_STITCH_20M, 1),
        runFire(FIRE_KICKSHOT_20M, 1),
        runFire(FIRE_STITCH_45M, 2),
        runFire(FIRE_STITCH_45M_BURST, 2),
    ]

    movementChecks(moves)
    fireChecks(fire)

    const solo = throughput(1, 60000)
    const eight = throughput(8, 15000)
    const failed = checks.filter((c) => !c.pass)

    if (args.json) {
        const out = {
            seed: SEED,
            movement: [...moves.values()].map((m) => ({ script: m.script.name, ...m.result })),
            lapSectors: lapSectors(moves.get(LAP) ?? runMove(LAP)),
            weapons: fire.map((r) => ({ ...r, script: r.script.name })),
            checks,
            ticksPerSecond: { oneActor: Math.round(solo), eightActors: Math.round(eight) },
        }
        console.log(JSON.stringify(out, null, 2))
    } else {
        console.log(`FERROWIND metrics, seed ${SEED}, ${TICK_HZ} ticks a second\n`)
        console.log('Movement scripts (horizontal speed)\n')
        console.log(
            table(
                ['script', 'ticks', 'top m/s', 'avg m/s', 'distance m', 'ends at x, y, z'],
                [...moves.values()].map((m) => [
                    m.script.name,
                    String(m.result.ticks),
                    f(m.result.topSpeed),
                    f(m.result.avgSpeed),
                    f(m.result.distance, 1),
                    `${f(m.result.endPos.x, 1)}, ${f(m.result.endPos.y, 1)}, ${f(m.result.endPos.z, 1)}`,
                ]),
            ),
        )
        const lap = moves.get(LAP)
        if (lap !== undefined) {
            const sectors = lapSectors(lap)
            const done = sectors.length === LAP_GATES.length
            const total = done ? `${f(lap.result.ticks / TICK_HZ)} s` : 'not finished'
            console.log(`\nThe lap, by sector (total ${total}, ${f(lap.result.avgSpeed)} m/s average)\n`)
            console.log(
                table(
                    ['sector', 'time s', 'avg m/s', 'exit m/s'],
                    sectors.map((x) => [x.name, f(x.timeS), f(x.avgSpeed), f(x.exitSpeed)]),
                ),
            )
        }
        console.log('\nTime to kill a 100 health Target, perfect aim, standing, from the trigger press\n')
        console.log(
            table(
                ['script', 'range m', 'kill s', 'shots', 'hits', 'crits', 'damage'],
                fire.map((r) => [
                    r.script.name,
                    f(r.distM, 1),
                    r.killed ? f(r.ttkS, 3) : 'no kill',
                    String(r.shots),
                    String(r.hits),
                    String(r.crits),
                    f(r.damage, 0),
                ]),
            ),
        )
        console.log('\nChecks against docs/FEEL.md\n')
        console.log(
            table(
                ['check', 'measured', 'band', ''],
                checks.map((c) => [c.name, `${f(c.value)} ${c.unit}`, `${c.lo} to ${c.hi}`, c.pass ? 'ok' : 'OUT']),
            ),
        )
        console.log('\nSimulation throughput (input mashers, one gym)\n')
        console.log(
            table(
                ['actors', 'ticks/s', 'x real time'],
                [
                    ['1', String(Math.round(solo)), f(solo / TICK_HZ, 0)],
                    ['8', String(Math.round(eight)), f(eight / TICK_HZ, 0)],
                ],
            ),
        )
        console.log(
            failed.length === 0
                ? `\nAll ${checks.length} checks inside their bands.`
                : `\n${failed.length} of ${checks.length} checks outside their bands.`,
        )
    }
    if (args.strict && failed.length > 0) process.exitCode = 1
}

main()

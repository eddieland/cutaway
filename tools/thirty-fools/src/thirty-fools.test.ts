import assert from 'node:assert/strict'
import { test } from 'node:test'

import { cast } from '../../../apps/lab/src/thirty-fools/cast.ts'
import { EDGE, HZ, drive, stage } from '../../../apps/lab/src/thirty-fools/drive.ts'
import { STEP_M } from '../../../apps/lab/src/thirty-fools/road.ts'

test('roads join, even in reverse, and no road requires an accident', () => {
    assert.equal(cast.length, 30)
    assert.equal(new Set(cast.map((d) => d.name)).size, 30)
    for (const d of cast) {
        const clean = stage({ ...d, habit: {} })
        const points = clean.track.points
        for (const [i, p] of points.entries()) {
            const prev = points.at(i - 1)
            assert.ok(prev)
            assert.ok(Math.hypot(p.x - prev.x, p.y - prev.y) <= STEP_M + 1e-6)
        }
        const run = drive(clean)
        assert.ok(run.frames.every((f) => !f.spin && !f.scare && Math.abs(f.n) < EDGE))
        assert.ok((run.frames.at(-2)?.m ?? Infinity) < clean.track.lengthM)
    }
})

test('one second changes controls for thirty ticks, never the approach or the ghost', () => {
    const first = cast[0]
    assert.ok(first)
    const s = stage(first)
    const before = drive(s)
    const start = 4 * HZ
    const after = drive(s, start, before)
    assert.deepEqual(before.frames.slice(0, start + 1), after.frames.slice(0, start + 1))
    assert.deepEqual(before, drive(s))
    assert.deepEqual(after, drive(s, start))
    assert.ok(before.seconds - after.seconds > 2)
    assert.ok(after.frames.some((f) => f.spin > 0))
    assert.equal(drive(s, 0, before).seconds, before.seconds)
})

test('each driver has multiple useful starts and the best choices span the lap', () => {
    const bins = new Set<number>()
    for (const d of cast) {
        const s = stage(d)
        const solo = drive(s)
        let best = 0
        let place = 0
        let useful = 0
        // Sample at a tenth of a second here. The bot checks every tick.
        for (let i = 0; i < solo.frames.length - 1; i += 3) {
            const replay = drive(s, i, solo)
            const gain = solo.seconds - replay.seconds
            if (gain > 1) {
                useful++
            }
            if (gain > best) {
                best = gain
                place = solo.frames[i]?.m ?? 0
            }
            assert.ok(solo.seconds / 2 + replay.seconds / 3 + 6 < 60)
        }
        assert.ok(useful >= 5, d.name)
        assert.ok(best > 1.4, d.name)
        bins.add(Math.floor((place / s.track.lengthM) * 5))
    }
    assert.equal(bins.size, 5)
})

test('the closing eleven have at least two faults that matter together', () => {
    for (const d of cast.slice(19)) {
        const solo = drive(stage(d))
        let causes = 0
        for (const key of ['panic', 'late', 'early', 'fixation', 'exit', 'cut', 'slowHands', 'stubborn'] as const) {
            const habit = { ...d.habit }
            if (habit[key] === undefined) {
                continue
            }
            delete habit[key]
            if (solo.seconds - drive(stage({ ...d, habit })).seconds > 0.5) {
                causes++
            }
        }
        assert.ok(causes >= 2, d.name)
    }
})

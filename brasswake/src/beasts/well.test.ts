import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tickMs } from '../clock.ts'
import { distance, flareCharge, rollHealth, styles } from '../combat/bout.ts'
import type { Order } from '../combat/bout.ts'
import { dice } from '../mesh.ts'
import { contest, kits } from './road.ts'
import type { Contest } from './road.ts'
import { well } from './well.ts'

type Reader = 'click' | 'last' | 'late' | 'read'

// Only the marks visible on the dial, with an occasional missed order.
// No consultation of the dice, the next stroke or a covered slot.
function choose(g: Contest, policy: Reader): Order {
    const w = g.wheel!
    const a = g.left
    const n = g.right.due - g.tick
    if (policy !== 'click' && !w.pause && (policy !== 'last' || n === 1)) {
        const { gap, tool, job } = w.stroke
        if (tool && tool !== a.weapon) return tool
        if (job === 'roll' && a.weapon !== 'Bow') return 'Bow'
        if (gap && gap !== distance(a, g.right)) return gap < distance(a, g.right) ? 'close' : 'back'
        if (w.slot === 'split' && !a.armed && a.charge === flareCharge) return 'flare'
    }
    if (a.food && a.max - a.hp >= rollHealth && (policy === 'click' || w.stroke.job !== 'recoil')) return 'eat'
    return 'wait'
}

test('Well on the road dice, 6,000 starts for every loan and reader', () => {
    const table = []
    for (const kit of kits) {
        for (const policy of ['click', 'last', 'late', 'read'] as const) {
            const seeds = dice(631)
            const wins: number[] = []
            for (let i = 0; i < 6000; i++) {
                const seed = Math.floor(seeds() * 2 ** 32)
                const delay = dice(seed ^ 0x577)
                const g = contest(well, kit, styles[i % 3]!, seed)
                while (g.tick < 600 && g.left.hp && g.right.hp) {
                    const key = choose(g, policy)
                    g.step(policy === 'late' && delay() < 0.32 ? 'wait' : key)
                }
                if (g.left.hp && !g.right.hp) wins.push(g.tick)
            }
            wins.sort((a, b) => a - b)
            const ticks = wins.length
                ? [wins[0], wins[Math.floor(wins.length / 2)], wins[Math.floor(wins.length * 0.95)], wins.at(-1)].join(' / ')
                : '—'
            table.push({ loan: kit.name, policy, wins: wins.length, 'ticks min / median / p95 / max': ticks })
            if (policy === 'click') assert.equal(wins.length, 0)
            if (policy === 'last') assert.ok(wins.length < 600)
            if (policy === 'late') assert.ok(wins.length > 5700)
            if (policy === 'read') {
                assert.equal(wins.length, 6000)
                assert.ok(wins.every((t) => t * tickMs >= 180000 && t * tickMs <= 240000))
            }
        }
    }
    console.table(table)
})

test('Clear marks, never the same stroke twice, then two catches and a later slot', () => {
    for (let seed = 0; seed < 256; seed++) {
        const g = contest(well, kits[0], 'Bow', seed)
        const w = g.wheel!
        const counts = [0, 0, 0]
        let last = ''
        let split = 0
        let catchMark = ''
        const stamps = new Set()
        while (g.left.hp && g.right.hp && g.tick < 400) {
            const { job, gap, tool, ticks } = w.stroke
            const n = g.right.due - g.tick
            const stage = w.stage
            const progress = w.seated
            const paired = progress >= 4
            assert.equal(w.count, paired ? 2 : 1)
            if (job === 'recoil') {
                assert.equal(!!w.slot, n <= (paired ? 2 : 5))
                if (w.slot === 'split' && n === 1) split++
            }
            const before = g.right.hp
            const order = choose(g, 'read')
            const after = g.projectedGap(order)
            const { a, b } = g.step(order)
            assert.equal(g.right.tile, 6)
            assert.equal(distance(g.left, g.right), after)
            if (job === 'recoil') assert.equal(a.attempt, n % 3 === 1)
            assert.equal(a.damage, 0)
            assert.equal(b.damage, 0)
            assert.equal(b.attempt, n === 1)
            if (!b.attempt) {
                assert.equal(g.right.hp, before)
                continue
            }
            const mark = [job, gap, tool].join()
            assert.notEqual(mark, last)
            last = mark
            counts[stage]!++
            if (job === 'press') {
                stamps.add(tool)
                if (counts[1]! % 3 === 0) {
                    assert.equal(stamps.size, 3)
                    stamps.clear()
                }
            }
            if (job === 'catch') {
                assert.ok(tool && gap)
                assert.notEqual(mark, catchMark)
                catchMark = mark
            }
            if (job !== 'recoil' && paired) assert.ok(ticks <= 7)
        }
        assert.equal(g.tick, 319)
        assert.deepEqual(counts, [12, 12, 20])
        assert.equal(split, 4)
        assert.equal(g.left.hp, g.left.max)
    }
})

test('Eating delays a strike, a split needs Flare and a closed slot refuses it', () => {
    for (const fault of ['eat', 'split', 'closed', 'tool', 'gap']) {
        const g = contest(well, kits[3], 'Bow', 18, false, 2)
        const w = g.wheel!
        g.left.hp -= 4
        const start = g.left.hp
        let tried = false
        while (g.tick < 80 && !w.slips) {
            let key = choose(g, 'read')
            if (key === 'eat') key = 'wait'
            if (w.stroke.job === 'recoil') {
                if (w.slot === 'split' && fault === 'split') key = 'wait'
                if (w.slot === 'closed' && fault === 'closed' && g.right.due === g.tick + 1) key = 'flare'
                if (fault === 'eat' && g.right.due === g.tick + 1) key = 'eat'
            } else if (fault === 'gap' && g.left.weapon === w.stroke.tool) key = 'close'
            else if (fault === 'tool') key = 'Blade'
            if (g.right.due - g.tick === 1 && (w.slot === fault || !['closed', 'split'].includes(fault))) tried = true
            g.step(key)
        }
        assert.ok(tried)
        assert.equal(w.slips, 1)
        assert.equal(g.left.hp, (fault === 'eat' ? g.left.max : start) - 4)
        assert.match(w.lesson, /^(You|Your) [^.]+\.$/)
        assert.match(w.lesson, new RegExp(fault === 'eat' ? 'ate during recoil' : fault === 'tool' ? 'Blade' : fault))
        assert.equal(w.part, 0)
    }
})

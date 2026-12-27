import assert from 'node:assert/strict'
import { test } from 'node:test'

import { FrameClock } from '../clock.ts'
import type { Order } from '../combat/bout.ts'
import { game } from '../life.ts'
import { View } from '../renderer.ts'
import { build } from '../world.ts'
import { gateCamera, roadCamera } from './camera.ts'
import { roadside } from './field.ts'
import { bird, gate, shrine } from './road.ts'
import type { Site } from './road.ts'

function visit(site: Site) {
    const world = build()
    const query = new URLSearchParams('boss=' + site.id + '&people=60')
    const beats: number[] = []
    const road = roadside(world, game(world, query), query, (g) => beats.push(g.tick))
    const clock = new FrameClock()
    const view = new View()
    view.width = 390
    view.height = 844
    let timestamp = 0
    function frame(ms: number) {
        timestamp += ms
        const dt = clock.advance(timestamp)
        road.update(clock.time, dt)
        if (road.focus?.site === gate) gateCamera(view, road)
        else roadCamera(view, road)
    }
    frame(0)
    return { road, clock, view, frame, beats }
}

// One win and two losses, each with a different falling prop. Queue by tick
// so a slow or suspended tab gets exactly the same decisions and dice.
const fights: [Site, Record<number, Order>][] = [
    [
        gate,
        {
            1: 'close',
            4: 'answer',
            6: 'flare',
            10: 'back',
            11: 'close',
            18: 'flare',
            20: 'answer',
            21: 'eat',
            26: 'back',
            29: 'flare',
        },
    ],
    [bird, { 1: 'close', 2: 'close', 3: 'close', 4: 'close', 8: 'back', 9: 'back', 15: 'back' }],
    [shrine, { 4: 'eat', 9: 'answer', 15: 'close' }],
]

for (const [site, orders] of fights) {
    test(site.name + ' shows the same sequence at 16 ms, 250 ms and 5 s per frame', () => {
        function run(...intervals: number[]) {
            const { road, clock, view, frame, beats } = visit(site)
            road.challenge()
            frame(0)
            const fight = road.fight
            const actor = road.focus
            assert.ok(fight && actor)
            const events = new Set<string>()
            const snapshot = () => [clock.time, fight.tick, road.burst, road.down, view.f, road.result]
            let tick = -1
            let shown = 0
            for (let i = 0; i < 3000 && road.fight; i++) {
                if (tick !== fight.tick) {
                    tick = fight.tick
                    const order = orders[tick + 1]
                    if (order) road.command(order)
                }
                // Count only intervals following a frame that already showed the result.
                const ms = intervals[i % intervals.length] ?? 0
                const visibleMs = Math.min(ms, 250)
                if (road.result) shown += visibleMs
                frame(ms)
                if (!road.fight) {
                    assert.ok(shown >= 2500 && shown < 2500 + visibleMs, String(shown))
                    break
                }
                if (actor.wind > 0) events.add('tell')
                if (road.state.people[36]?.activity === 'Flinching') events.add('flinch')
                if (road.state.people[36]?.moving) events.add('run')
                if (road.burst === 0) events.add('released')
                const prop = road.propFall(site)
                if (prop > 0 && prop < 1) events.add('tipping')
                if (prop === 1) events.add('landed')
                if (road.result) {
                    events.add('result')
                    const fall = fight.left.hp ? actor.fallProgress(clock.time) : road.down
                    if (fall > 0 && fall < 1) events.add('falling')
                    if (fall === 1) events.add('down')
                }
                if (road.burst === 0 || (road.result && shown === 0)) {
                    const before = snapshot()
                    clock.pause()
                    frame(5000)
                    assert.deepEqual(snapshot(), before)
                }
            }
            assert.equal(road.fight, undefined)
            assert.equal(road.seen, actor)
            assert.match(road.result, site === gate ? /^Won/ : /^Fell/)
            assert.deepEqual(
                [...events],
                ['tell', 'flinch', 'run', 'released', 'tipping', 'landed', 'result', 'falling', 'down'],
            )
            assert.deepEqual(
                beats,
                Array.from({ length: fight.tick + 1 }, (_, i) => i),
            )
            return [road.result, road.spent, fight.tick, fight.left.hp, fight.right.hp]
        }
        const normal = run(16)
        assert.deepEqual(run(250), normal)
        assert.deepEqual(run(5000), normal)
        assert.deepEqual(run(16, 250, 5000), normal)
    })
}

test('A stalled walk keeps the route, footfalls, camera and residents together without catching up', () => {
    function walk(stall: number) {
        const { road, clock, view, frame } = visit(gate)
        road.walkOn()
        const trace = []
        for (let i = 0; i < 80 && road.destination; i++) {
            const interval = i % 2 === 0 ? stall : 16
            frame(interval)
            assert.equal(clock.elapsedMs, interval)
            const { hero, lastStep, step, people } = road.state
            const passer = people[2]
            const watcher = people[36]
            assert.ok(passer && watcher)
            trace.push([
                hero.x,
                hero.z,
                step,
                lastStep,
                view.x,
                view.y,
                view.z,
                view.f,
                passer.target.z,
                watcher.target.x,
                watcher.angle,
                watcher.activity,
            ])
        }
        assert.equal(road.focus?.site, bird)
        assert.ok(trace.length > 2)
        return trace
    }
    assert.deepEqual(walk(5000), walk(250))
})

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { sleeve } from '../actors.ts'
import { playerBody } from '../bodies.ts'
import type { Order } from '../combat/bout.ts'
import { game } from '../life.ts'
import type { Mesh } from '../mesh.ts'
import { Rig } from '../motion.ts'
import { View } from '../renderer.ts'
import { build } from '../world.ts'
import type { Thing } from '../world.ts'
import { gateCamera, roadCamera } from './camera.ts'
import { ape } from './carving.ts'
import { roadside } from './field.ts'
import { bird, shrine } from './road.ts'
import { articulate, landPlayer, skins } from './pose.ts'

const orders = new Map<number, Order>([
    [1, 'close'], [4, 'answer'], [6, 'flare'], [10, 'back'], [11, 'close'],
    [18, 'flare'], [20, 'answer'], [21, 'eat'], [26, 'back'], [29, 'flare'],
])
const parts = ['player', 'left shoulder', 'right shoulder', 'left fist', 'right fist']
const fists = [10, 4, 12, 6]
const coat = sleeve(2)
const fur = ape(true)

// Transform the actual indexed meshes by their palette rows. Sample the nearest surface
// on a four-pixel grid, recording each part's isolated silhouette before testing depth.
function coverage(width: number, height: number, anchors = fists, wholeBody = false, east = false) {
    const view = new View()
    view.width = width
    view.height = height
    const stride = Math.ceil(width / 4)
    const n = stride * Math.ceil(height / 4)
    const depth = new Float32Array(n)
    const front = new Uint8Array(n)
    const mask = new Uint8Array(n)
    const pixels = new Float32Array(Math.max(fur.vertices.length, coat.vertices.length) / 3)
    const minimum = Array<number>(1 + anchors.length).fill(1)
    const smallest = Array<number>(1 + anchors.length).fill(Infinity)
    let clearance = Infinity
    function joint(data: Float32Array, j: number, x: number, y: number, z: number) {
        return x * (data[j] ?? 0) + y * (data[j + 1] ?? 0) + z * (data[j + 2] ?? 0) + (data[j + 3] ?? 0)
    }
    function draw(mesh: Mesh, origin: Thing, rig: Rig, player: boolean) {
        const { vertices, indices } = mesh
        const d = rig.data
        const sign = player ? -1 : 1
        for (let i = 0; i < vertices.length; i += 9) {
            const bone = Math.floor((vertices[i + 8] ?? 0) / 32)
            const k = rig.offset + bone * 12
            const x = vertices[i] ?? 0,
                y = vertices[i + 1] ?? 0,
                z = vertices[i + 2] ?? 0
            view.project(
                origin.x + sign * (east ? -joint(d, k + 8, x, y, z) : joint(d, k, x, y, z)),
                origin.y + joint(d, k + 4, x, y, z),
                origin.z + sign * joint(d, east ? k : k + 8, x, y, z),
            )
            if (player || wholeBody || anchors.includes(bone)) {
                // Keep clear of the health bars, damage marks, lookout and taller results tray.
                clearance = Math.min(clearance, view.sx, width - view.sx, view.sy - 124, height - 155 - view.sy)
                assert.ok(view.depth > 0.1)
            }
            const p = i / 3
            pixels[p] = view.sx / 4
            pixels[p + 1] = view.sy / 4
            pixels[p + 2] = 1 / view.depth
        }
        for (let j = 0; j < indices.length; j += 3) {
            const a = (indices[j] ?? 0) * 3
            const b = (indices[j + 1] ?? 0) * 3
            const c = (indices[j + 2] ?? 0) * 3
            const index = anchors.indexOf(Math.floor((vertices[a * 3 + 8] ?? 0) / 32))
            const part = player ? 1 : index < 0 ? 0 : 2 << index
            const ax = pixels[a] ?? 0,
                ay = pixels[a + 1] ?? 0
            const bx = pixels[b] ?? 0,
                by = pixels[b + 1] ?? 0
            const cx = pixels[c] ?? 0,
                cy = pixels[c + 1] ?? 0
            const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
            if (!det) continue
            for (let y = Math.ceil(Math.min(ay, by, cy)); y <= Math.max(ay, by, cy); y++) {
                for (let x = Math.ceil(Math.min(ax, bx, cx)); x <= Math.max(ax, bx, cx); x++) {
                    const u = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / det
                    const v = ((y - ay) * (bx - ax) - (x - ax) * (by - ay)) / det
                    if (u < 0 || v < 0 || u + v > 1) continue
                    const z = (1 - u - v) * (pixels[a + 2] ?? 0) + u * (pixels[b + 2] ?? 0) + v * (pixels[c + 2] ?? 0)
                    const k = y * stride + x
                    mask[k] = (mask[k] ?? 0) | part
                    if (z > (depth[k] ?? 0)) {
                        depth[k] = z
                        front[k] = part
                    }
                }
            }
        }
    }
    function measure() {
        for (let i = 0; i < minimum.length; i++) {
            const id = 1 << i
            let shown = 0,
                total = 0
            for (let j = 0; j < n; j++) {
                if ((mask[j] ?? 0) & id) total++
                if (front[j] === id) shown++
            }
            minimum[i] = Math.min(minimum[i] ?? 1, shown / total)
            smallest[i] = Math.min(smallest[i] ?? Infinity, shown * 16)
        }
        clear()
    }
    function clear() {
        depth.fill(0)
        front.fill(0)
        mask.fill(0)
    }
    return { view, draw, clear, measure, report: () => ({ clearance, minimum, smallest }) }
}

for (const wall of [false, true]) {
    test('Gate framing through ' + (wall ? 'repeated Back to the wall and defeat' : 'the cart, transfer and victory'), () => {
        const world = build()
        const query = new URLSearchParams('boss=ape&people=60')
        const road = roadside(world, game(world, query), query)
        const { state } = road
        const rig = new Rig()
        const views = [coverage(1440, 900), coverage(390, 844)]
        const step = 1 / 60
        road.update(0, 0)
        road.challenge()
        road.update(0, 0)
        const g = road.fight
        const actor = road.focus
        assert.ok(g && actor)
        let tick = -1, frames = 0, atWall = 0
        for (let i = 1; i < 3000 && road.fight; i++) {
            const t = i * step
            if (tick !== g.tick) {
                tick = g.tick
                const order = wall ? 'back' : orders.get(tick + 1)
                if (order) road.command(order)
            }
            road.update(t, step)
            if (!road.fight) break
            if (g.left.tile === 0) atWall++
            frames++
            rig.count = 0
            const { hero } = state
            rig.pose(state.step, -state.step, state.step, state.tool, road.phase, t, 0, 0, 0, playerBody, 0, 0, false, road.down)
            landPlayer(rig, road, world.land)
            for (const v of views) {
                gateCamera(v.view, road)
                v.draw(coat, hero, rig, true)
            }
            articulate(rig, actor, t, world.land)
            for (const v of views) {
                v.draw(fur, actor.body, rig, false)
                v.measure()
            }
        }
        assert.ok(wall ? atWall > 0 && !g.left.hp : g.changed && !g.cart && !g.right.hp)
        for (const v of views) {
            const result = v.report()
            console.log(v.view.width, frames, atWall, result)
            assert.ok(result.clearance > 12)
            for (const [i, name] of parts.entries()) {
                const limit = i === 0 ? 0.4 : i < 3 ? 0.04 : 0.3
                assert.ok((result.minimum[i] ?? 0) >= limit, name)
                assert.ok((result.smallest[i] ?? 0) >= 128, name)
            }
        }
    })
}

for (const site of [bird, shrine]) {
    test(site.name + ' fits with the visitor across all three tells and the fall', () => {
        const world = build()
        const q = new URLSearchParams('boss=' + site.id + '&people=60')
        const road = roadside(world, game(world, q), q)
        const rig = new Rig()
        const { state } = road
        const joints = site === bird ? [2, 5, 6] : [3, 7, 11, 1]
        const views = [coverage(1440, 900, joints, true), coverage(390, 844, joints, true)]
        const orders = new Map<number, Order>(
            site === bird
                ? [
                      [1, 'close'],
                      [2, 'close'],
                      [3, 'close'],
                      [4, 'close'],
                      [8, 'back'],
                      [9, 'back'],
                      [15, 'back'],
                  ]
                : [
                      [4, 'eat'],
                      [9, 'answer'],
                      [15, 'close'],
                  ],
        )
        road.update(0, 0)
        road.challenge()
        road.update(0, 0)
        const g = road.fight
        const actor = road.focus
        assert.ok(g && actor)
        let tick = -1
        const tells = new Set<string>()
        for (let frame = 1; frame <= 4000 && road.fight; frame++) {
            const t = frame / 60
            if (tick !== g.tick) {
                tick = g.tick
                const order = orders.get(tick + 1)
                if (order) road.command(order)
            }
            road.update(t, 1 / 60)
            if (!road.fight) break
            const { hero } = state
            rig.count = 0
            rig.pose(
                state.step,
                -state.step,
                state.step,
                state.tool,
                road.phase,
                t,
                0,
                0,
                0,
                playerBody,
                0,
                0,
                false,
                road.down,
            )
            landPlayer(rig, road, world.land)
            for (const v of views) {
                roadCamera(v.view, road)
                v.draw(coat, hero, rig, true)
            }
            articulate(rig, actor, t, world.land)
            for (const v of views) {
                v.draw(skins[site.id].mesh, actor.body, rig, false)
                if (actor.wind > 0.9) {
                    tells.add(actor.move)
                    v.measure()
                } else v.clear()
            }
        }
        assert.ok(!g.intact && tells.size === 3 && road.result)
        for (const v of views) {
            const report = v.report()
            console.log(site.name, v.view.width, report)
            assert.ok(report.clearance > 5)
            assert.ok(report.minimum.every((value) => value > 0.12))
            assert.ok(report.smallest.every((value) => value >= 128))
        }
    })
}

test('Both charge warnings keep a raised curl and lowered snout in the frame, even with motion reduced', () => {
    const mesh = skins.rutsow.mesh
    // The muzzle and curl are separate from the body and the tail stalk.
    const views = [coverage(390, 844, [1, 18], true, true), coverage(1440, 900, [1, 18], true, true)]
    assert.ok(mesh.indices.length / 3 <= 1152)
    for (const still of [false, true]) {
        const world = build()
        const q = new URLSearchParams('boss=rutsow&people=60')
        const road = roadside(world, game(world, q), q)
        const rig = new Rig()
        road.update(0, 0)
        road.challenge()
        road.update(0, 0)
        const g = road.fight
        const actor = road.focus
        assert.ok(g && actor)
        const { state } = road
        const { hero } = state
        const seen = new Set<number>()
        actor.still = still
        let frames = 0
        for (let i = 1; i <= 325; i++) {
            const t = i / 60
            if (i === 126 || i === 270 || i === 306) road.command('back')
            road.update(t, 1 / 60)
            if (g.tick < 6 || g.tick > 8) continue
            const warning: boolean = g.tick >= 7
            seen.add(g.tick)
            assert.equal(actor.wind, Number(warning))
            assert.equal(actor.lastTick, g.tick === 8)
            assert.equal(actor.move, 'charge')
            if (warning) frames++
            for (const yaw of [0.31, 0.52, 0.59]) {
                state.yaw = yaw
                rig.count = 0
                rig.pose(state.step, -state.step, state.step, 4, road.phase, t, 0, 0, 0, playerBody)
                for (const v of views) {
                    roadCamera(v.view, road)
                    v.draw(coat, hero, rig, true)
                }
                articulate(rig, actor, t, world.land)
                const joint = (j: number, y: number, z: number) => {
                    const k = rig.offset + j * 12
                    return rig.data[k + 5]! * y + rig.data[k + 6]! * z + rig.data[k + 7]!
                }
                const ridge = joint(0, 1.161, 0)
                const loop = joint(18, 0.61, -0.69)
                assert.ok(warning ? loop > ridge + 0.6 : loop < ridge)
                if (warning) assert.ok(joint(1, -0.3, 1.7) < 0.82)
                for (const v of views) {
                    v.draw(mesh, actor.body, rig, false)
                    if (warning) v.measure()
                    else v.clear()
                }
            }
        }
        assert.deepEqual([...seen], [6, 7, 8])
        assert.equal(frames, 72)
    }
    for (const v of views) {
        const result = v.report()
        console.log('Rutsow', v.view.width, mesh.indices.length / 3, result)
        assert.ok(result.clearance > 12)
        assert.ok(result.minimum.every((f) => f > 0.68))
        assert.ok(result.smallest.every((f) => f >= 128))
    }
})

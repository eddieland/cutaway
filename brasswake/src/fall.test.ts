import assert from 'node:assert/strict'
import { test } from 'node:test'

import { figure, tools } from './actors.ts'
import { roadside } from './beasts/field.ts'
import { Action, articulate, coats, landPlayer, skins } from './beasts/pose.ts'
import { sites } from './beasts/road.ts'
import { playerBody } from './bodies.ts'
import { blade, bowGrip, held, rodGrip } from './combat/grip.ts'
import { Landing } from './fall.ts'
import { crowd, game } from './life.ts'
import type { Mesh } from './mesh.ts'
import { Rig } from './motion.ts'
import { build, thing } from './world.ts'

const world = build()
const land = world.land
const rig = new Rig()
const flat = { height: () => 0 }
type Floor = Pick<typeof land, 'height'>

// Read the final palette, independently of the support calculation. Sample
// inside edges too: a large triangle can bridge the crest of the road.
function clearance(mesh: Mesh, floor: Floor, x: number, z: number, facing: number) {
    const { vertices, indices } = mesh
    const points = new Float64Array(vertices.length / 3)
    const y = floor.height(x, z)
    const d = rig.data
    let heel = Infinity, back = Infinity, low = Infinity
    for (let i = 0; i < vertices.length; i += 9) {
        const joint = Math.floor((vertices[i + 8] ?? 0) / 32)
        const row = rig.offset + joint * 12
        const value = (j: number) =>
            (vertices[i] ?? 0) * (d[j] ?? 0) + (vertices[i + 1] ?? 0) * (d[j + 1] ?? 0) +
            (vertices[i + 2] ?? 0) * (d[j + 2] ?? 0) + (d[j + 3] ?? 0)
        const a = x + facing * value(row), b = y + value(row + 4), c = z + facing * value(row + 8)
        points[i / 3] = a
        points[i / 3 + 1] = b
        points[i / 3 + 2] = c
        const gap = b - floor.height(a, c)
        low = Math.min(low, gap)
        if (joint === 14 || joint === 15) heel = Math.min(heel, gap)
        if (joint === 0 || joint === 32 || joint === 33) back = Math.min(back, gap)
    }
    if (floor !== flat) {
        for (let i = 0; i < indices.length; i++) {
            const j = 3 * (indices[i] ?? 0), k = 3 * (indices[i % 3 === 2 ? i - 2 : i + 1] ?? 0)
            const a = points[j] ?? 0, b = points[j + 1] ?? 0, c = points[j + 2] ?? 0
            const dx = (points[k] ?? 0) - a, dy = (points[k + 1] ?? 0) - b, dz = (points[k + 2] ?? 0) - c
            const steps = Math.max(2, Math.ceil(32 * Math.max(Math.abs(dx), Math.abs(dz))))
            for (let n = 1; n < steps; n++) {
                const t = n / steps
                low = Math.min(low, b + t * dy - floor.height(a + t * dx, c + t * dz))
            }
        }
    }
    return { low, heel, back }
}

function sweep() {
    let depth = 0, gap = 0, frames = 0
    return {
        record(low: number) {
            frames++
            depth = Math.max(depth, -low)
            gap = Math.max(gap, low)
        },
        check() {
            console.log({ frames, depth, gap })
            assert.ok(depth < 0.0001, 'penetration in tiles ' + depth)
            assert.ok(gap < 0.025, 'unsupported in tiles ' + gap)
        },
    }
}

test('shortest and tallest residents fall in robe and mail on the yard, north slope and wall', () => {
    const bodies = crowd(world).slice(0, 1200).map((p) => p.body).sort((a, b) => a.height - b.height)
    // The heat shield is cargo. Model a buckler on the free hand for this test.
    const guard = tools(4)
    guard.bone = 12
    guard.dye = 0
    guard.tube([-0.3, 0.798, 0.095], [-0.39, 0.798, 0.095], 0.29, 0.29, 0xbabab0, 12)
    const shield = new Landing(guard)
    const suits = [
        new Landing(figure(1, true)),
        new Landing(figure(2, true)),
        new Landing(figure(3, true)),
        coats.Pure,
        coats.Half,
    ]
    const grips = [[4, blade], [4, shield], [6, bowGrip], [5, rodGrip]] as const
    const results = sweep()
    for (const body of [bodies.at(0), bodies.at(-1)]) {
        assert.ok(body)
        for (const suit of suits) {
            for (const [tool, gear] of grips) {
                for (const z of [0, -24, -22]) {
                    const floor = z ? land : flat
                    const at = { x: 0, y: floor.height(0, z), z }
                    for (let frame = 0; frame <= 60; frame++) {
                        const drop = frame / 60
                        rig.count = 0
                        rig.pose(0.3, -0.3, 0.3, tool, 0.2 + drop * 0.7, 1 + drop, 0, 0.3, 0, body, 0, 0, false, drop)
                        suit.fall(rig, drop, gear, floor === flat ? undefined : floor, at, -1)
                        const person = clearance(suit.mesh, floor, 0, z, -1)
                        const hand = clearance(gear.mesh, floor, 0, z, -1)
                        results.record(Math.min(person.low, hand.low))
                        if (drop === 1) {
                            assert.ok(person.back < 0.025, 'upper body gap ' + person.back)
                            assert.ok(person.heel < 0.025, 'heel gap ' + person.heel)
                        }
                    }
                }
            }
        }
    }
    results.check()
})

test('each falling road foe clears the paving from the killing blow through rest, including across the crest', () => {
    const results = sweep()
    for (const site of sites) {
        if (site.id === 'well') continue // The planted wheel reverses in its bearings.
        for (const z of site.id === 'ape' ? [site.z, -28, -26] : [site.z]) {
            const x = site.x
            const actor = new Action(site, thing(x, land.height(x, z), z, 0, 0, '', '', ''))
            actor.active = true
            actor.fellAt = 0
            for (let frame = 0; frame <= 60; frame++) {
                rig.count = 0
                articulate(rig, actor, frame / 60, land)
                results.record(clearance(skins[site.id].mesh, land, x, z, 1).low)
            }
        }
    }
    results.check()
})

test('repeated Back ends in a grounded fall against the wall', () => {
    const query = new URLSearchParams('boss=ape&people=60')
    const scene = build()
    const road = roadside(scene, game(scene, query), query)
    const { state } = road
    road.update(0, 0)
    road.challenge()
    road.update(0, 0)
    const fight = road.fight
    assert.ok(fight)
    const results = sweep()
    let tick = -1
    for (let i = 1; i < 3000 && road.fight; i++) {
        if (tick !== fight.tick) {
            tick = fight.tick
            road.command('back')
        }
        road.update(i / 60, 1 / 60)
        if (fight.left.hp) continue
        assert.equal(fight.left.tile, 0)
        const { hero, step, tool } = state
        rig.count = 0
        rig.pose(step, -step, step, tool, road.phase, i / 60, 0, 0, 0, playerBody, 0, 0, false, road.down)
        landPlayer(rig, road, scene.land)
        const body = clearance(coats.Pure.mesh, scene.land, hero.x, hero.z, -1)
        const gear = clearance(held(tool).mesh, scene.land, hero.x, hero.z, -1)
        results.record(Math.min(body.low, gear.low))
        if (road.down === 1) break
    }
    assert.equal(road.down, 1)
    results.check()
})

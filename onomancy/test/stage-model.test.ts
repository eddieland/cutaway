import { Mesh } from 'three'
import { describe, expect, it } from 'vitest'

import type { Hollow } from '@stage/world/hollow.ts'
import { createHollow } from '@stage/world/hollow.ts'
import { place, readModel } from '@stage/world/model.ts'
import { ink, Mold } from '@stage/world/mold.ts'
import { PLACES, SITE } from '@stage/world/terrain.ts'

/** Where the hammock and the washing are. The trees and the bathhouse decide it. */
const HAMMOCK = { x: 9.17, z: 10.13 }
/** On the chair, and in the corner of the barn. */
const CAT = { x: -4.79, z: -8.41 }
const BEAR = { x: -12.49, z: -2.09 }
const WASHING = { x: 9.91, z: -7.32 }

const files = import.meta.glob<string>('/src/stage/world/models/*.glb', {
    query: '?url&inline',
    import: 'default',
    eager: true,
})
const scripts = import.meta.glob(['/tools/models/*.py', '/tools/models/*.py.lock'], { query: '?raw' })

const TRIANGLE = { attributes: { POSITION: 0 }, indices: 1, material: 0 }
const POINTS = { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }
const CORNERS = { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' }

/** A model of one triangle, as a script writes it, with `change` in place of its own keys. */
function file(change: Record<string, unknown> = {}): string {
    const gltf = {
        nodes: [{ name: 'wood_leg', mesh: 0 }],
        meshes: [{ primitives: [TRIANGLE] }],
        materials: [{ name: 'oak' }],
        accessors: [POINTS, CORNERS],
        bufferViews: [{ byteOffset: 0 }, { byteOffset: 36 }],
        ...change,
    }
    const text = JSON.stringify(gltf)
    const json = text.padEnd(Math.ceil(text.length / 4) * 4)
    const bytes = new Uint8Array(20 + json.length + 8 + 44)
    const view = new DataView(bytes.buffer)
    view.setUint32(0, 0x46546c67, true)
    view.setUint32(4, 2, true)
    view.setUint32(8, bytes.length, true)
    view.setUint32(12, json.length, true)
    view.setUint32(16, 0x4e4f534a, true)
    bytes.set(new TextEncoder().encode(json), 20)
    const at = 20 + json.length + 8
    for (const [i, value] of [0, 0, 0, 1, 0, 0, 0, 1, 0].entries()) {
        view.setFloat32(at + i * 4, value, true)
    }
    for (const i of [0, 1, 2]) {
        view.setUint16(at + 36 + i * 2, i, true)
    }
    return `data:model/gltf-binary;base64,${btoa(String.fromCodePoint(...bytes))}`
}

/** How far above the ground each corner of a section is, for those within `reach` of a spot. */
function above(hollow: Hollow, section: string, at: { x: number; z: number }, reach: number): number[] {
    let found: Mesh | undefined
    hollow.group.traverse((object) => {
        if (object instanceof Mesh && object.name === `hollow-${section}`) {
            found = object
        }
    })
    const array = found?.geometry.getAttribute('position').array ?? []
    const heights: number[] = []
    for (let i = 0; i < array.length; i += 3) {
        if (Math.hypot(array[i] - at.x, array[i + 2] - at.z) < reach) {
            heights.push(array[i + 1] - hollow.heightAt(array[i], array[i + 2]))
        }
    }
    return heights
}

const within = (heights: number[], low: number, high: number): number =>
    heights.filter((y) => y > low && y < high).length

describe('a model file', () => {
    it('is small, is made of known stuff, and has the script that made it', () => {
        expect(Object.keys(files).length).toBeGreaterThan(0)
        for (const [path, url] of Object.entries(files)) {
            const triangles = readModel(url).reduce((sum, part) => sum + part.index.length / 3, 0)
            expect(triangles, `triangles of ${path}`).toBeLessThanOrEqual(4000)
            const script = path.replace('/src/stage/world/', '/tools/').replace('.glb', '.py')
            expect(Object.keys(scripts), `scripts of ${path}`).toEqual(
                expect.arrayContaining([script, `${script}.lock`]),
            )
        }
    })

    it('gives the points, the triangles, and the material of each corner', () => {
        expect(readModel(file())).toEqual([
            {
                name: 'wood_leg',
                stuff: 'wood',
                points: [0, 0, 0, 1, 0, 0, 0, 1, 0],
                index: [0, 1, 2],
                materials: ['oak', 'oak', 'oak'],
            },
        ])
    })

    it('joins the materials of one object into one part', () => {
        const [part] = readModel(
            file({
                meshes: [{ primitives: [TRIANGLE, { ...TRIANGLE, material: 1, indices: 2 }] }],
                materials: [{ name: 'oak' }, { name: 'elm' }],
                // The second list starts one corner later, in the same bytes.
                accessors: [POINTS, CORNERS, { ...CORNERS, byteOffset: 2, count: 2 }],
            }),
        )
        expect(part.points).toHaveLength(18)
        expect(part.index).toEqual([0, 1, 2, 4, 5])
        expect(part.materials).toEqual(['oak', 'oak', 'oak', 'elm', 'elm', 'elm'])
    })

    it('is refused when it holds something that the ranch would draw wrong', () => {
        const broken: [string, Record<string, unknown>][] = [
            ['images', { images: [{}] }],
            ['textures', { textures: [{}] }],
            ['extensionsUsed', { extensionsUsed: ['KHR_draco_mesh_compression'] }],
            ['no object', { nodes: [] }],
            ['COLOR_0', { meshes: [{ primitives: [{ ...TRIANGLE, attributes: { POSITION: 0, COLOR_0: 0 } }] }] }],
            ['plain triangles', { meshes: [{ primitives: [{ ...TRIANGLE, targets: [{ POSITION: 0 }] }] }] }],
            ['place applied', { nodes: [{ name: 'wood_leg', mesh: 0, translation: [1, 0, 0] }] }],
            ['start with a stuff', { nodes: [{ name: 'leg', mesh: 0 }] }],
            ['named material', { materials: [] }],
            ['plain list', { accessors: [] }],
            ['plain list', { accessors: [{ ...POINTS, sparse: { count: 1 } }, CORNERS] }],
        ]
        for (const [message, change] of broken) {
            expect(() => readModel(file(change)), `a file with bad ${message}`).toThrow(message)
        }
        expect(() => readModel('/armchair.glb')).toThrow('?url&inline')
        expect(() => readModel(file().slice(0, -8))).toThrow('whole')
    })

    it('goes where the mold is, in the colors that it is given', () => {
        const mold = new Mold('test')
        mold.at(2, 0, 0, 0, () => place(mold, readModel(file()), { oak: '#ff0000' }))
        const { position, color } = mold.finish()
        expect([...position].slice(0, 3)).toEqual([2, 0, 0])
        expect(color[0]).toBeGreaterThan(ink('#ff0000').r * 0.9)
        expect(color[1]).toBe(0)
        expect(() => place(mold, readModel(file()), {})).toThrow('oak')
        expect(() => place(mold, readModel(file()), { oak: '#ff0000', elm: '#00ff00' })).toThrow('elm')
    })

    it('stands on the ranch, and keeps its spot', () => {
        const hollow = createHollow({ quality: 'phone', upgrades: { orchard: 1, bathhouse: 0 } })
        const keeps = (at: { x: number; z: number }) =>
            hollow.blocked.some(({ x, z, radius }) => Math.hypot(x - at.x, z - at.z) < 0.1 && radius > 0.4)
        expect(keeps(SITE.armchair)).toBe(true)
        expect(keeps(SITE.sacks)).toBe(true)
        expect(keeps(SITE.partner)).toBe(true)
        // The hammock comes with its second tree, and the washing comes with the bathhouse.
        expect([keeps(HAMMOCK), keeps(WASHING)]).toEqual([false, false])
        hollow.setUpgrade('orchard', 2)
        hollow.setUpgrade('bathhouse', 1)
        expect([keeps(HAMMOCK), keeps(WASHING)]).toEqual([true, true])
        hollow.dispose()
    })

    it('is drawn, and is as high as what it stands on', () => {
        const hollow = createHollow({ quality: 'phone', upgrades: { bathhouse: 1, orchard: 2, barn: 1 } })
        const spots = [
            ['yard', SITE.armchair, 0.5, 0],
            ['yard', SITE.sacks, 0.3, 0],
            // The open sack, down the slope from the other two.
            ['yard', { x: -8.76, z: 3.95 }, 0.3, 0],
            ['bathhouse', WASHING, 0.3, 0],
            ['ring', SITE.partner, 0.4, 0],
            ['orchard', HAMMOCK, 0.4, 0.65],
        ] as const
        for (const [section, at, reach, high] of spots) {
            const heights = above(hollow, section, at, reach)
            expect(heights.length, `corners at ${at.x}, ${at.z}`).toBeGreaterThan(300)
            expect(Math.abs(Math.min(...heights) - high), `the gap under ${at.x}, ${at.z}`).toBeLessThan(0.06)
        }
        // The cat is on the seat, and the bear is on the straw. Other things are under them.
        expect(within(above(hollow, 'yard', CAT, 0.2), 0.58, 0.8), 'the cat').toBeGreaterThan(300)
        expect(within(above(hollow, 'yard', CAT, 0.2), 0.8, 1.6), 'above the cat').toBeLessThan(100)
        expect(within(above(hollow, 'barn', BEAR, 0.3), 0.4, 1), 'the bear').toBeGreaterThan(300)
        hollow.dispose()
    })

    it('keeps the partner clear of the fair', () => {
        const hollow = createHollow({ quality: 'phone' })
        const alone = above(hollow, 'ring', SITE.partner, 0.7).length
        hollow.setFair(true)
        expect(above(hollow, 'ring', SITE.partner, 0.7)).toHaveLength(alone)
        hollow.dispose()
    })

    it('leaves room for an animal at every place', () => {
        for (const model of [SITE.armchair, SITE.sacks, HAMMOCK, WASHING, SITE.partner]) {
            const apart = Object.values(PLACES).map(({ x, z }) => Math.hypot(x - model.x, z - model.z))
            expect(Math.min(...apart)).toBeGreaterThan(1.5)
        }
    })
})

import { BufferAttribute, BufferGeometry, Mesh } from 'three'

import { hashCell, hashToFloat } from '@cutaway/core'
import { INSTANCE_STRIDE, InstanceSet } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { createLandMaterial } from './scene.tsl.ts'
import { BIOMES, SIDE, SPACING_M } from './technique.ts'
import type { Terrain } from './technique.ts'

/** At most this many bushes: a forest everywhere would ask for about a thousand. */
const MAX_BUSHES = 2000

export interface LandScene {
    /** Write the terrain into the mesh and scatter its bushes. Returns how many bushes stand. */
    update: (terrain: Terrain, seed: number) => number
    dispose: () => void
}

/** One height-field mesh, a vertex per grid point, and one instanced run of kit bushes. */
export function buildLand(gfx: ExhibitGfx): LandScene {
    const points = SIDE * SIDE
    const positions = new Float32Array(points * 3)
    for (let j = 0; j < SIDE; j++) {
        for (let i = 0; i < SIDE; i++) {
            positions[(j * SIDE + i) * 3] = i * SPACING_M
            positions[(j * SIDE + i) * 3 + 2] = j * SPACING_M
        }
    }
    const indices = new Uint32Array((SIDE - 1) * (SIDE - 1) * 6)
    let k = 0
    for (let j = 0; j < SIDE - 1; j++) {
        for (let i = 0; i < SIDE - 1; i++) {
            const a = j * SIDE + i
            indices.set([a, a + SIDE, a + 1, a + 1, a + SIDE, a + SIDE + 1], k)
            k += 6
        }
    }
    const geometry = new BufferGeometry()
    const position = new BufferAttribute(positions, 3)
    const color = new BufferAttribute(new Float32Array(points * 3), 3)
    const biome = new BufferAttribute(new Float32Array(points * 3), 3)
    const temperature = new BufferAttribute(new Float32Array(points), 1)
    const moisture = new BufferAttribute(new Float32Array(points), 1)
    const nearestWeight = new BufferAttribute(new Float32Array(points), 1)
    geometry.setAttribute('position', position)
    geometry.setAttribute('color', color)
    geometry.setAttribute('biome', biome)
    geometry.setAttribute('temperature', temperature)
    geometry.setAttribute('moisture', moisture)
    geometry.setAttribute('nearestWeight', nearestWeight)
    geometry.setIndex(new BufferAttribute(indices, 1))
    const material = createLandMaterial(gfx.stage)
    const land = new Mesh(geometry, material)
    land.name = 'biomes-land'
    land.frustumCulled = false
    land.matrixAutoUpdate = false
    gfx.scene.add(land)

    const bush = gfx.artKit.model('bush')
    const bushes = new InstanceSet({
        kit: gfx.artKit,
        stage: gfx.stage,
        runs: [{ model: bush, start: 0, count: 0 }],
        data: new Float32Array(MAX_BUSHES * INSTANCE_STRIDE),
    })
    bushes.object.name = 'biomes-bushes'
    bushes.setDrawn(0, 0, 0)
    gfx.scene.add(bushes.object)

    return {
        update(terrain, seed) {
            for (let p = 0; p < points; p++) {
                positions[p * 3 + 1] = terrain.heightM[p] ?? 0
                const rgb = BIOMES[terrain.nearest[p] ?? 0]?.rgb ?? [0, 0, 0]
                biome.array[p * 3] = rgb[0]
                biome.array[p * 3 + 1] = rgb[1]
                biome.array[p * 3 + 2] = rgb[2]
                temperature.array[p] = terrain.fields[p * 2] ?? 0
                moisture.array[p] = terrain.fields[p * 2 + 1] ?? 0
                nearestWeight.array[p] = terrain.nearestWeight[p] ?? 1
            }
            color.array.set(terrain.rgb)
            for (const attribute of [position, color, biome, temperature, moisture, nearestWeight]) {
                attribute.needsUpdate = true
            }
            geometry.computeVertexNormals()

            // Bushes where the blended density says, by a hash of the point: the same land, the same bushes.
            let count = 0
            for (let p = 0; p < points && count < MAX_BUSHES; p++) {
                const i = p % SIDE
                const j = Math.floor(p / SIDE)
                const roll = hashToFloat(hashCell(seed + 3, i, j))
                if (roll >= (terrain.bushes[p] ?? 0) * SPACING_M * SPACING_M) {
                    continue
                }
                const at = count * INSTANCE_STRIDE
                const size = 1.4 + roll * 20
                bushes.data[at] = i * SPACING_M + 0.3
                bushes.data[at + 1] = (terrain.heightM[p] ?? 0) - bush.min[1] * size - 0.1
                bushes.data[at + 2] = j * SPACING_M + 0.3
                bushes.data[at + 3] = size
                bushes.data[at + 4] = roll * 40
                bushes.data[at + 5] = 0.12
                bushes.data[at + 6] = 0
                bushes.slots[count] = count
                count += 1
            }
            bushes.setDrawn(0, 0, count)
            bushes.commitData()
            bushes.commit()
            return count
        },
        dispose() {
            gfx.scene.remove(land, bushes.object)
            geometry.dispose()
            material.dispose()
            bushes.dispose()
        },
    }
}

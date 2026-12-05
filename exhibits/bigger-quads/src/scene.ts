import { BufferAttribute, BufferGeometry, Group, Mesh } from 'three'

import type { ExhibitGfx } from '@cutaway/kit'

import { createQuadMaterial } from './scene.tsl.ts'
import type { QuadMesh } from './technique.ts'

export interface QuadsScene {
    /** Put a chunk's new surface on screen, replacing the one it had. */
    setChunk: (key: string, mesh: QuadMesh) => void
    dispose: () => void
}

/** One mesh per chunk that has any surface, all sharing one material. */
export function buildQuadsScene(gfx: ExhibitGfx): QuadsScene {
    const material = createQuadMaterial(gfx.stage, gfx.artKit.texture)
    const group = new Group()
    group.name = 'bigger-quads-chunks'
    gfx.scene.add(group)
    const meshes = new Map<string, Mesh>()

    return {
        setChunk(key, chunk) {
            let mesh = meshes.get(key)
            if (chunk.quads === 0) {
                // A chunk that is all air, or all rock, has nothing to draw.
                if (mesh !== undefined) {
                    mesh.visible = false
                }
                return
            }
            const geometry = new BufferGeometry()
            geometry.setAttribute('position', new BufferAttribute(chunk.positions, 3))
            geometry.setAttribute('normal', new BufferAttribute(chunk.normals, 3))
            geometry.setAttribute('uv', new BufferAttribute(chunk.uvs, 2))
            geometry.setAttribute('rect', new BufferAttribute(chunk.rects, 4))
            geometry.setIndex(new BufferAttribute(chunk.indices, 1))
            if (mesh === undefined) {
                mesh = new Mesh(geometry, material)
                mesh.name = `bigger-quads-chunk-${key}`
                // Rule 4: culling is ours, and this exhibit has none.
                mesh.frustumCulled = false
                mesh.matrixAutoUpdate = false
                meshes.set(key, mesh)
                group.add(mesh)
            } else {
                mesh.geometry.dispose()
                mesh.geometry = geometry
            }
            mesh.visible = true
        },
        dispose() {
            gfx.scene.remove(group)
            for (const mesh of meshes.values()) {
                mesh.geometry.dispose()
            }
            material.dispose()
        },
    }
}

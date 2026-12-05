import { BufferAttribute, BufferGeometry, Group, Mesh } from 'three'

import type { ExhibitGfx } from '@cutaway/kit'

import type { MeshedMessage } from './protocol.ts'
import { createVoxelMaterial } from './scene.tsl.ts'

export interface BlocksScene {
    /** Put a chunk's new surface on screen, replacing the one it had. */
    setChunk: (key: string, meshed: MeshedMessage) => void
    /** Where the Lens cuts: a vertical plane through (x, z) whose normal (nx, nz) points at the camera. */
    setCut: (x: number, z: number, nx: number, nz: number) => void
    dispose: () => void
}

/** One mesh per chunk that has any surface, all sharing one material. */
export function buildBlocksScene(gfx: ExhibitGfx): BlocksScene {
    const { material, cut } = createVoxelMaterial(gfx.stage, gfx.artKit.texture)
    const group = new Group()
    group.name = 'blocks-chunks'
    gfx.scene.add(group)
    const meshes = new Map<string, Mesh>()

    return {
        setChunk(key, meshed) {
            let mesh = meshes.get(key)
            if (meshed.mesh.faces === 0) {
                // A chunk that is all air, or all rock, has nothing to draw.
                if (mesh !== undefined) {
                    mesh.visible = false
                }
                return
            }
            const geometry = new BufferGeometry()
            geometry.setAttribute('position', new BufferAttribute(meshed.mesh.positions, 3))
            geometry.setAttribute('normal', new BufferAttribute(meshed.mesh.normals, 3))
            geometry.setAttribute('uv', new BufferAttribute(meshed.mesh.uvs, 2))
            geometry.setIndex(new BufferAttribute(meshed.mesh.indices, 1))
            if (mesh === undefined) {
                mesh = new Mesh(geometry, material)
                mesh.name = `blocks-chunk-${key}`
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
        setCut(x, z, nx, nz) {
            cut.value.set(nx, nz, -(nx * x + nz * z))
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

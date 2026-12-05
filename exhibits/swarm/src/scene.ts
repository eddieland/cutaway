import { CircleGeometry, Mesh, PlaneGeometry } from 'three'
import { positionWorld, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, lit, swatch } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { createSwarmGpu } from './swarm.tsl.ts'
import type { SwarmGpu } from './swarm.tsl.ts'
import type { SwarmState } from './technique.ts'

export const GROUND_RADIUS_M = 42

export interface SwarmScene {
    readonly gpu: SwarmGpu
    readonly particles: Mesh
    dispose: () => void
}

/** The swarm, the panel that shows its buffer, and a dark disk of ground for it to fly over. */
export function buildSwarmScene(gfx: ExhibitGfx, state: SwarmState): SwarmScene {
    const gpu = createSwarmGpu(state, gfx.stage)

    // One quad, drawn once per particle: instance N reads particle N from the buffer. The sprite material turns
    // each copy to face the camera.
    const quad = new PlaneGeometry(1, 1)
    const particles = new Mesh(quad, gpu.material)
    particles.name = 'swarm-particles'
    // Rule 4: three's culling stays off. A sprite's bounds would be one particle's, not the swarm's.
    particles.frustumCulled = false
    particles.count = 0

    const panelGeometry = new PlaneGeometry(1, 1)
    const panel = new Mesh(panelGeometry, gpu.panelMaterial)
    panel.name = 'swarm-buffer-panel'
    panel.frustumCulled = false
    // Last, over everything: it is drawn in clip space, at the screen's edge.
    panel.renderOrder = 10

    const groundGeometry = new CircleGeometry(GROUND_RADIUS_M, 72)
    groundGeometry.rotateX(-Math.PI / 2)
    const groundMaterial = new MeshBasicNodeMaterial()
    const groundColor = lit(gfx.stage, swatch(PALETTE.stage.hex).mul(2.2), vec3(0, 1, 0))
    groundMaterial.colorNode = vec4(fogged(gfx.stage, groundColor, positionWorld), 1)
    groundMaterial.fog = false
    const ground = new Mesh(groundGeometry, groundMaterial)
    ground.name = 'swarm-ground'
    ground.frustumCulled = false
    ground.matrixAutoUpdate = false
    ground.updateMatrix()

    gfx.scene.add(ground, particles, panel)

    return {
        gpu,
        particles,
        dispose() {
            gfx.scene.remove(ground, particles, panel)
            groundGeometry.dispose()
            groundMaterial.dispose()
            panelGeometry.dispose()
            quad.dispose()
            gpu.material.dispose()
            gpu.panelMaterial.dispose()
            gpu.step.dispose()
        },
    }
}

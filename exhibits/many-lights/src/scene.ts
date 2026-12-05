import {
    AmbientLight,
    BoxGeometry,
    Color,
    Group,
    InstancedMesh,
    Matrix4,
    Mesh,
    PlaneGeometry,
    PointLight,
    SphereGeometry,
} from 'three'
import { MeshBasicNodeMaterial, MeshLambertNodeMaterial } from 'three/webgpu'

import type { Rng } from '@cutaway/core'

/** The town: blocks of buildings between streets, on a square this many meters across. */
export const TOWN_M = 96
const BLOCKS = 8
const STREET_M = 4
/** Most lights the scene can hold, and so the addon's light texture. */
export const MAX_LIGHTS = 512
/** How far a light reaches. Its sphere is what the addon sorts into cells. */
export const LIGHT_REACH_M = 6

/** One light's path: along a street, back and forth, bobbing. All a function of time, so a capture is exact. */
interface LightPath {
    /** Along x (0) or z (1). */
    readonly axis: number
    /** Which street across, and where along it the light starts. */
    readonly laneM: number
    readonly phase: number
    readonly speedMPerS: number
    readonly heightM: number
}

export interface NightTown {
    readonly group: Group
    readonly lights: readonly PointLight[]
    /** The lit materials, whose output the Lens replaces with the heat map. */
    readonly materials: readonly MeshLambertNodeMaterial[]
    /** Place every light at time t. Only the first `count` are on. */
    move: (timeS: number, count: number) => void
    dispose: () => void
}

const scratch = new Matrix4()

export function buildNightTown(rng: Rng): NightTown {
    const group = new Group()
    group.name = 'many-lights-town'

    // The ground and the buildings: plain lit materials, so three's lights (and its clustered lighting) light them.
    // Lambert, not standard: a town at night needs no highlights, it is cheaper per light on a phone, and three's
    // physical model makes a shared lookup texture on first use that is never freed (the leak check counts it).
    const groundGeometry = new PlaneGeometry(TOWN_M + 40, TOWN_M + 40)
    groundGeometry.rotateX(-Math.PI / 2)
    const groundMaterial = new MeshLambertNodeMaterial({ color: 0x2c3038 })
    const ground = new Mesh(groundGeometry, groundMaterial)
    ground.name = 'many-lights-ground'

    const cell = TOWN_M / BLOCKS
    const perBlock = 4
    const boxGeometry = new BoxGeometry(1, 1, 1)
    boxGeometry.translate(0, 0.5, 0)
    const buildingMaterial = new MeshLambertNodeMaterial({ color: 0x8a8f9c })
    const buildings = new InstancedMesh(boxGeometry, buildingMaterial, BLOCKS * BLOCKS * perBlock)
    buildings.name = 'many-lights-buildings'
    let b = 0
    for (let bx = 0; bx < BLOCKS; bx++) {
        for (let bz = 0; bz < BLOCKS; bz++) {
            // Each block is a 2 x 2 of buildings of random height, inside its streets.
            const inner = cell - STREET_M
            for (let k = 0; k < perBlock; k++) {
                const w = inner / 2 - 0.6
                const h = 3 + rng.next() ** 2 * 14
                const x = -TOWN_M / 2 + bx * cell + STREET_M / 2 + (k % 2) * (inner / 2) + inner / 4
                const z = -TOWN_M / 2 + bz * cell + STREET_M / 2 + Math.floor(k / 2) * (inner / 2) + inner / 4
                scratch.makeScale(w, h, w).setPosition(x, 0, z)
                buildings.setMatrixAt(b, scratch)
                b += 1
            }
        }
    }

    // A faint moonlight, so the dark between the lamps is not black. Not one of the clustered lights.
    const moon = new AmbientLight(0x5a6a9a, 0.35)
    moon.name = 'many-lights-moonlight'

    // The lights, and a small bright bead at each, so you can see where they are.
    const paths: LightPath[] = []
    const lights: PointLight[] = []
    const beadGeometry = new SphereGeometry(0.18, 8, 6)
    const beadMaterial = new MeshBasicNodeMaterial({ color: 0xffffff })
    const beads = new InstancedMesh(beadGeometry, beadMaterial, MAX_LIGHTS)
    beads.name = 'many-lights-light-beads'
    const color = new Color()
    for (let i = 0; i < MAX_LIGHTS; i++) {
        const street = Math.floor(rng.next() * (BLOCKS + 1))
        paths.push({
            axis: i % 2,
            laneM: -TOWN_M / 2 + street * cell + (rng.next() - 0.5) * (STREET_M - 1),
            phase: rng.next() * 1000,
            speedMPerS: 1.2 + rng.next() * 2.5,
            heightM: 0.8 + rng.next() * 3,
        })
        color.setHSL(rng.next(), 0.85, 0.6)
        const light = new PointLight(color.getHex(), 32, LIGHT_REACH_M, 2)
        light.name = `many-lights-light-${i}`
        lights.push(light)
        beads.setColorAt(i, color)
    }
    group.add(ground, buildings, moon, beads, ...lights)
    for (const object of [ground, buildings, beads]) {
        object.frustumCulled = false
    }

    const span = TOWN_M + 10
    return {
        group,
        lights,
        materials: [groundMaterial, buildingMaterial],
        move(timeS, count) {
            for (let i = 0; i < MAX_LIGHTS; i++) {
                const light = lights[i]
                const path = paths[i]
                if (light === undefined || path === undefined) {
                    continue
                }
                light.visible = i < count
                // Back and forth along the street: a triangle wave over the town's width.
                const t = (path.phase + timeS * path.speedMPerS) % (span * 2)
                const along = (t < span ? t : span * 2 - t) - span / 2
                const y = path.heightM + Math.sin(timeS * 1.3 + path.phase) * 0.3
                const x = path.axis === 0 ? along : path.laneM
                const z = path.axis === 0 ? path.laneM : along
                light.position.set(x, y, z)
                scratch.makeScale(i < count ? 1 : 0, i < count ? 1 : 0, i < count ? 1 : 0).setPosition(x, y, z)
                beads.setMatrixAt(i, scratch)
            }
            beads.instanceMatrix.needsUpdate = true
        },
        dispose() {
            group.removeFromParent()
            for (const geometry of [groundGeometry, boxGeometry, beadGeometry]) {
                geometry.dispose()
            }
            for (const material of [groundMaterial, buildingMaterial, beadMaterial]) {
                material.dispose()
            }
            buildings.dispose()
            beads.dispose()
            for (const light of lights) {
                light.dispose()
            }
        },
    }
}

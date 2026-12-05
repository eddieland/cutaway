import {
    BoxGeometry,
    DepthTexture,
    FloatType,
    Group,
    InstancedBufferAttribute,
    InstancedMesh,
    Matrix4,
    Mesh,
    OrthographicCamera,
    PlaneGeometry,
    Quaternion,
    RenderTarget,
    Scene,
    SphereGeometry,
    Vector3,
} from 'three'
import type { BufferGeometry, Material } from 'three'

import { BOUNCE_GROUND_ALBEDO, BOUNCE_LIGHT, BOUNCE_WALL, TOWN_KINDS } from '@cutaway/core'
import type { BounceTown } from '@cutaway/core'
import type { ArtKit, ProbeField, StageUniforms } from '@cutaway/gfx'

import { createBallMaterial, createCasterMaterial, createSunUniforms, createWorldMaterial } from './bounce.tsl.ts'
import type { SunUniforms } from './bounce.tsl.ts'

const SHADOW_MAP_PX = 2048
/** The sun's box: wide enough for the whole town. */
const SUN_HALF_M = 27
const SUN_DISTANCE_M = 50

const up = new Vector3(0, 1, 0)

export interface BounceScene {
    /** Everything kit's render draws. */
    readonly group: Group
    /** The same town with the depth material: the shadow pass's scene. */
    readonly casters: Scene
    readonly sun: OrthographicCamera
    readonly sunUniforms: SunUniforms
    readonly shadowTarget: RenderTarget
    /** The probes as balls. `count` is the number of probes in the grid on show. */
    readonly balls: InstancedMesh
    /** Per ball: 0 up to date, 1 stale, 2 inside a building. Set `needsUpdate` after writing. */
    readonly ballState: InstancedBufferAttribute
    /** The town's reach from the origin. */
    readonly radiusM: number
    /** Put the wall, and its shadow caster, at `offsetM` along x from the middle of the square. */
    moveWall: (offsetM: number) => void
    dispose: () => void
}

export function buildBounceScene(
    stage: StageUniforms,
    kit: ArtKit,
    town: BounceTown,
    field: ProbeField,
    clipZeroToOne: boolean,
): BounceScene {
    const geometries: BufferGeometry[] = []
    const materials: Material[] = []

    const shadowDepth = new DepthTexture(SHADOW_MAP_PX, SHADOW_MAP_PX)
    shadowDepth.type = FloatType
    const shadowTarget = new RenderTarget(SHADOW_MAP_PX, SHADOW_MAP_PX, { depthTexture: shadowDepth })
    shadowTarget.texture.name = 'bounce-shadow-map'
    const sunUniforms = createSunUniforms()
    sunUniforms.sizePx.value = SHADOW_MAP_PX

    const world = (surface: Parameters<typeof createWorldMaterial>[5]) => {
        const material = createWorldMaterial(stage, field, sunUniforms, shadowDepth, clipZeroToOne, surface)
        materials.push(material)
        return material
    }
    const townMaterial = world(kit.texture)
    const casterMaterial = createCasterMaterial()
    materials.push(casterMaterial)

    const group = new Group()
    group.name = 'bounce-town'
    const casters = new Scene()
    casters.name = 'bounce-casters'

    // ----- The town: one instanced mesh a kind, and its twin for the shadow pass -----
    const { placement, bounds } = town
    const matrix = new Matrix4()
    const rotation = new Quaternion()
    const at = new Vector3()
    const size = new Vector3()
    let radiusM = 0
    const instanced: InstancedMesh[] = []
    TOWN_KINDS.forEach((name, kind) => {
        const from = placement.kindStart[kind] ?? 0
        const to = placement.kindStart[kind + 1] ?? from
        if (to === from) {
            return
        }
        const model = kit.model(name)
        const mesh = new InstancedMesh(model.geometry, townMaterial, to - from)
        mesh.name = `bounce-${name}`
        mesh.frustumCulled = false
        for (let i = from; i < to; i++) {
            const x = placement.x[i] ?? 0
            const z = placement.z[i] ?? 0
            rotation.setFromAxisAngle(up, placement.yawRad[i] ?? 0)
            matrix.compose(at.set(x, bounds.groundY[i] ?? 0, z), rotation, size.setScalar(placement.scale[i] ?? 1))
            mesh.setMatrixAt(i - from, matrix)
            radiusM = Math.max(radiusM, Math.hypot(x, z))
        }
        mesh.instanceMatrix.needsUpdate = true
        group.add(mesh)
        // Same matrices, another material: the shadow pass's copy.
        const caster = new InstancedMesh(model.geometry, casterMaterial, to - from)
        caster.name = `bounce-${name}-caster`
        caster.frustumCulled = false
        caster.instanceMatrix = mesh.instanceMatrix
        casters.add(caster)
        instanced.push(mesh, caster)
    })

    // ----- Paving -----
    const groundGeometry = new PlaneGeometry(radiusM * 4, radiusM * 4)
    groundGeometry.rotateX(-Math.PI / 2)
    geometries.push(groundGeometry)
    const ground = new Mesh(groundGeometry, world(BOUNCE_GROUND_ALBEDO))
    ground.name = 'bounce-paving'
    ground.frustumCulled = false
    ground.matrixAutoUpdate = false
    group.add(ground)

    // ----- The red wall -----
    const wallGeometry = new BoxGeometry(BOUNCE_WALL.lengthM, BOUNCE_WALL.heightM, BOUNCE_WALL.thickM)
    geometries.push(wallGeometry)
    const wall = new Mesh(wallGeometry, world(BOUNCE_WALL.albedo))
    wall.name = 'bounce-red-wall'
    wall.frustumCulled = false
    group.add(wall)
    const wallCaster = new Mesh(wallGeometry, casterMaterial)
    wallCaster.name = 'bounce-red-wall-caster'
    wallCaster.frustumCulled = false
    casters.add(wallCaster)

    // ----- The probes, as balls -----
    const ballGeometry: BufferGeometry = new SphereGeometry(1, 10, 7)
    const ballState = new InstancedBufferAttribute(new Float32Array(field.capacity), 1)
    ballGeometry.setAttribute('probeState', ballState)
    geometries.push(ballGeometry)
    const ballMaterial = createBallMaterial(stage, field)
    materials.push(ballMaterial)
    const balls = new InstancedMesh(ballGeometry, ballMaterial, field.capacity)
    balls.name = 'bounce-probes'
    balls.frustumCulled = false
    balls.count = 0
    group.add(balls)
    instanced.push(balls)

    // ----- The sun, as a camera -----
    const sun = new OrthographicCamera(-SUN_HALF_M, SUN_HALF_M, SUN_HALF_M, -SUN_HALF_M, 1, SUN_DISTANCE_M * 2)
    sun.name = 'bounce-sun'
    sun.position.set(...BOUNCE_LIGHT.sun).multiplyScalar(SUN_DISTANCE_M)
    sun.lookAt(0, 0, 0)
    sun.updateMatrixWorld()

    return {
        group,
        casters,
        sun,
        sunUniforms,
        shadowTarget,
        balls,
        ballState,
        radiusM,
        moveWall(offsetM) {
            wall.position.set(town.squareX + offsetM, BOUNCE_WALL.heightM / 2, town.squareZ)
            wallCaster.position.copy(wall.position)
        },
        dispose() {
            group.removeFromParent()
            for (const mesh of instanced) {
                mesh.dispose()
            }
            for (const geometry of geometries) {
                geometry.dispose()
            }
            for (const material of materials) {
                material.dispose()
            }
            shadowTarget.dispose()
            shadowDepth.dispose()
        },
    }
}

import {
    CircleGeometry,
    Color,
    DepthTexture,
    FloatType,
    Group,
    HalfFloatType,
    InstancedMesh,
    Matrix4,
    Mesh,
    OrthographicCamera,
    PlaneGeometry,
    Quaternion,
    RenderTarget,
    Scene,
    SphereGeometry,
    Vector2,
    Vector3,
} from 'three'
import type { BufferGeometry, Material, Texture } from 'three'
import type { MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE, TOWN_KINDS, scatterTown } from '@cutaway/core'
import type { ArtKit, StageUniforms } from '@cutaway/gfx'

import {
    createBlurMaterial,
    createBrightMaterial,
    createBulbMaterial,
    createCompositeMaterial,
    createLayerMaterial,
    createShadowCasterMaterial,
    createShadowUniforms,
    createWorldMaterial,
} from './scene.tsl.ts'
import type { ShadowUniforms } from './scene.tsl.ts'

/** Objects in the town: four small blocks. */
const TOWN_OBJECTS = 520
/** The sun's box: wide enough for the whole town from any angle. */
const SUN_HALF_M = 22
const SUN_DISTANCE_M = 40
export const SUN_NEAR_M = 1
export const SUN_FAR_M = 90

const up = new Vector3(0, 1, 0)

/** Every target the frame's passes write, and the full-screen meshes that draw into them. */
export interface Frame {
    readonly world: Scene
    /** The same town drawn from the sun with the depth material: the shadow pass's scene. */
    readonly casters: Scene
    /** The sun, as a camera: what the shadow pass renders from. */
    readonly sun: OrthographicCamera
    readonly shadow: ShadowUniforms
    readonly shadowTarget: RenderTarget
    readonly casterMaterial: MeshBasicNodeMaterial
    readonly sceneTarget: RenderTarget
    readonly bloomA: RenderTarget
    readonly bloomB: RenderTarget
    readonly compositeTarget: RenderTarget
    /** One scene per full-screen pass, each holding one plane. */
    readonly bright: Scene
    readonly blurX: Scene
    readonly blurY: Scene
    readonly compositeOff: Scene
    /** The composite again, as a mesh for kit's own render to the screen. */
    readonly compositeOnScreen: Mesh
    readonly setBlurTexel: (widthPx: number, heightPx: number) => void
    /** The world's content, which moves between `world` and kit's scene when post-processing is off. */
    readonly town: Group
    /** Layer cards for the exploded view, in pass order: shadow, scene, bloom, composite. */
    readonly cards: readonly Mesh[]
    readonly townRadiusM: number
    dispose: () => void
}

/** The kit's streetlight has its lamp at the end of an arm; find it from the highest vertices. */
function lampHead(geometry: BufferGeometry): Vector3 {
    const position = geometry.getAttribute('position')
    let maxY = Number.NEGATIVE_INFINITY
    for (let i = 0; i < position.count; i++) {
        maxY = Math.max(maxY, position.getY(i))
    }
    const head = new Vector3()
    let n = 0
    for (let i = 0; i < position.count; i++) {
        if (position.getY(i) > maxY * 0.9) {
            head.x += position.getX(i)
            head.z += position.getZ(i)
            n += 1
        }
    }
    head.divideScalar(Math.max(1, n))
    // Just under the lamp's hood.
    head.y = maxY * 0.86
    return head
}

export function buildFrame(stage: StageUniforms, kit: ArtKit, seed: number): Frame {
    const geometries: BufferGeometry[] = []
    const materials: Material[] = []
    const targets: RenderTarget[] = []

    // ----- The passes' targets -----
    const shadowDepth = new DepthTexture(1024, 1024)
    shadowDepth.type = FloatType
    const shadowTarget = new RenderTarget(1024, 1024, { depthTexture: shadowDepth })
    shadowTarget.texture.name = 'where-the-milliseconds-go-shadow-map'
    const sceneDepth = new DepthTexture(1, 1)
    sceneDepth.type = FloatType
    const sceneTarget = new RenderTarget(1, 1, { type: HalfFloatType, depthTexture: sceneDepth })
    sceneTarget.texture.name = 'where-the-milliseconds-go-scene-color'
    const bloomA = new RenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false })
    bloomA.texture.name = 'where-the-milliseconds-go-bloom-a'
    const bloomB = new RenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false })
    bloomB.texture.name = 'where-the-milliseconds-go-bloom-b'
    const compositeTarget = new RenderTarget(1, 1, { depthBuffer: false })
    compositeTarget.texture.name = 'where-the-milliseconds-go-composite'
    targets.push(shadowTarget, sceneTarget, bloomA, bloomB, compositeTarget)

    // ----- The town -----
    const shadow = createShadowUniforms()
    const worldMaterial = createWorldMaterial(stage, kit.texture, shadow, shadowDepth)
    const groundMaterial = createWorldMaterial(stage, kit.texture, shadow, shadowDepth, [0.07, 0.075, 0.09])
    const casterMaterial = createShadowCasterMaterial(SUN_NEAR_M, SUN_FAR_M)
    const bulbMaterial = createBulbMaterial(stage)
    materials.push(worldMaterial, groundMaterial, casterMaterial, bulbMaterial)

    const town = new Group()
    town.name = 'where-the-milliseconds-go-town'
    const casters = new Scene()
    casters.name = 'where-the-milliseconds-go-casters'
    const placed = scatterTown(seed, TOWN_OBJECTS)
    const matrix = new Matrix4()
    const rotation = new Quaternion()
    const at = new Vector3()
    const size = new Vector3()
    let townRadiusM = 0
    const lamps: number[] = []
    let head = new Vector3()
    TOWN_KINDS.forEach((name, kind) => {
        const from = placed.kindStart[kind] ?? 0
        const to = placed.kindStart[kind + 1] ?? from
        if (to === from) {
            return
        }
        const model = kit.model(name)
        const mesh = new InstancedMesh(model.geometry, worldMaterial, to - from)
        mesh.name = `where-the-milliseconds-go-${name}`
        mesh.frustumCulled = false
        if (name === 'streetlight') {
            head = lampHead(model.geometry)
        }
        for (let i = from; i < to; i++) {
            const x = placed.x[i] ?? 0
            const z = placed.z[i] ?? 0
            const yaw = placed.yawRad[i] ?? 0
            const scale = placed.scale[i] ?? 1
            rotation.setFromAxisAngle(up, yaw)
            matrix.compose(at.set(x, 0, z), rotation, size.setScalar(scale))
            mesh.setMatrixAt(i - from, matrix)
            townRadiusM = Math.max(townRadiusM, Math.hypot(x, z))
            if (name === 'streetlight') {
                const lamp = at.copy(head).multiplyScalar(scale).applyQuaternion(rotation)
                lamps.push(x + lamp.x, lamp.y, z + lamp.z)
            }
        }
        mesh.instanceMatrix.needsUpdate = true
        town.add(mesh)
        // The shadow pass draws the same instances with another material: same matrices, a second mesh.
        const caster = new InstancedMesh(model.geometry, casterMaterial, to - from)
        caster.name = `where-the-milliseconds-go-${name}-caster`
        caster.frustumCulled = false
        caster.instanceMatrix = mesh.instanceMatrix
        casters.add(caster)
    })

    const groundGeometry = new CircleGeometry(townRadiusM * 1.6, 64)
    groundGeometry.rotateX(-Math.PI / 2)
    geometries.push(groundGeometry)
    const ground = new Mesh(groundGeometry, groundMaterial)
    ground.name = 'where-the-milliseconds-go-ground'
    ground.frustumCulled = false
    town.add(ground)

    const bulbGeometry = new SphereGeometry(0.11, 12, 8)
    geometries.push(bulbGeometry)
    const lampCount = lamps.length / 3
    const bulbs = new InstancedMesh(bulbGeometry, bulbMaterial, Math.max(1, lampCount))
    bulbs.name = 'where-the-milliseconds-go-lamp-bulbs'
    bulbs.frustumCulled = false
    bulbs.count = lampCount
    for (let i = 0; i < lampCount; i++) {
        matrix.makeTranslation(lamps[i * 3] ?? 0, lamps[i * 3 + 1] ?? 0, lamps[i * 3 + 2] ?? 0)
        bulbs.setMatrixAt(i, matrix)
    }
    town.add(bulbs)

    const world = new Scene()
    world.name = 'where-the-milliseconds-go-world'
    world.background = new Color(PALETTE.stage.hex)
    world.add(town)

    const sun = new OrthographicCamera(-SUN_HALF_M, SUN_HALF_M, SUN_HALF_M, -SUN_HALF_M, SUN_NEAR_M, SUN_FAR_M)
    sun.name = 'where-the-milliseconds-go-sun'
    sun.position.set(0, SUN_DISTANCE_M, 0)

    // ----- Full-screen passes -----
    const plane = new PlaneGeometry(1, 1)
    geometries.push(plane)
    const fullScreenScene = (name: string, material: MeshBasicNodeMaterial): Scene => {
        materials.push(material)
        const mesh = new Mesh(plane, material)
        mesh.name = `${name}-quad`
        mesh.frustumCulled = false
        const scene = new Scene()
        scene.name = name
        scene.add(mesh)
        return scene
    }
    const bright = fullScreenScene('where-the-milliseconds-go-bright', createBrightMaterial(sceneTarget.texture))
    const blurXMaterial = createBlurMaterial(bloomA.texture, new Vector2(1, 0))
    const blurYMaterial = createBlurMaterial(bloomB.texture, new Vector2(0, 1))
    const blurX = fullScreenScene('where-the-milliseconds-go-blur-x', blurXMaterial.material)
    const blurY = fullScreenScene('where-the-milliseconds-go-blur-y', blurYMaterial.material)
    const compositeMaterial = createCompositeMaterial(stage, sceneTarget.texture, bloomA.texture)
    const compositeOff = fullScreenScene('where-the-milliseconds-go-composite-off-screen', compositeMaterial)
    const compositeOnScreen = new Mesh(plane, compositeMaterial)
    compositeOnScreen.name = 'where-the-milliseconds-go-composite-quad'
    compositeOnScreen.frustumCulled = false

    // ----- The exploded view's cards -----
    const cardSources: [Texture, number, boolean][] = [
        [shadowTarget.texture, 1, false],
        [sceneTarget.texture, 1, true],
        [bloomA.texture, 2.5, false],
        [compositeTarget.texture, 1, false],
    ]
    const cards = cardSources.map(([picture, gain, curve], i) => {
        const material = createLayerMaterial(picture, gain, curve)
        materials.push(material)
        const card = new Mesh(plane, material)
        card.name = `where-the-milliseconds-go-layer-${['shadow', 'scene', 'bloom', 'composite'][i] ?? i}`
        card.frustumCulled = false
        card.visible = false
        return card
    })

    return {
        world,
        casters,
        sun,
        shadow,
        shadowTarget,
        casterMaterial,
        sceneTarget,
        bloomA,
        bloomB,
        compositeTarget,
        bright,
        blurX,
        blurY,
        compositeOff,
        compositeOnScreen,
        setBlurTexel(widthPx, heightPx) {
            blurXMaterial.setTexel(widthPx, heightPx)
            blurYMaterial.setTexel(widthPx, heightPx)
        },
        town,
        cards,
        townRadiusM,
        dispose() {
            town.removeFromParent()
            for (const child of [...town.children, ...casters.children]) {
                if (child instanceof InstancedMesh) {
                    child.dispose()
                }
            }
            for (const geometry of geometries) {
                geometry.dispose()
            }
            for (const material of materials) {
                material.dispose()
            }
            for (const target of targets) {
                target.dispose()
            }
            shadowDepth.dispose()
            sceneDepth.dispose()
        },
    }
}

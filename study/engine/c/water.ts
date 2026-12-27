import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js'
import { Constants } from '@babylonjs/core/Engines/constants.js'
import { Engine } from '@babylonjs/core/Engines/engine.js'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js'
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js'
import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { BloomEffect } from '@babylonjs/core/PostProcesses/bloomEffect.js'
import { PostProcessRenderPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipeline.js'
// oxlint-disable-next-line import/no-unassigned-import -- installs the scene pipeline manager.
import '@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent.js'
import { Scene } from '@babylonjs/core/scene.js'

import { createMood, moodAt, parts } from '../breaker/app/moods.ts'
import { ACROSS, FACE, ROWS, SHAPES, SLICES } from '../breaker/core/wave.ts'
import type { Eye } from '../breaker/eye.ts'
import { SIDE, pixels } from '../breaker/noise.ts'
import { AMBER, blocks, burst, COLUMNS, SHARDS } from '../breaker/room.ts'
import type { Ride } from '../breaker/room.ts'
import { SEA, columnsFor, grid, strips } from '../breaker/surface.ts'
import fragmentSource from './ocean.frag?raw'
import vertex from './surface.vert?raw'

const skyVertex = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
uniform vec3 eye;
varying vec3 where;
void main(){
    where=position+eye;
    gl_Position=worldViewProjection*vec4(position,1.);
}`

function coat(mesh: Mesh, material: StandardMaterial) {
    // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- StandardMaterial uses a mixin base.
    mesh.material = material
}

function tint(material: StandardMaterial, color: number) {
    material.emissiveColor.set((color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255)
}

export function water(canvas: HTMLCanvasElement, paint: (i: number) => number) {
    const engine = new Engine(canvas, false, { adaptToDeviceRatio: false, powerPreference: 'high-performance' })
    const scene = new Scene(engine)
    scene.useRightHandedSystem = true
    scene.skipPointerMovePicking = true
    scene.skipPointerDownPicking = true
    scene.skipPointerUpPicking = true
    const camera = new FreeCamera('eyes', Vector3.Zero(), scene)
    camera.minZ = 0.12
    camera.maxZ = 9000
    camera.rotationQuaternion = Quaternion.Identity()
    const pipeline = new PostProcessRenderPipeline(engine, 'glow')
    const bloom = new BloomEffect(scene, 0.5, 0.24, 48)
    bloom.threshold = 0.87
    pipeline.addEffect(bloom)
    scene.postProcessRenderPipelineManager.addPipeline(pipeline)
    scene.postProcessRenderPipelineManager.attachCamerasToRenderPipeline('glow', camera)
    const at = Vector3.Zero()
    const up = Vector3.Up()
    const basis = Matrix.Identity()

    const here = createMood()
    const names = parts()
    const data = new Float32Array(COLUMNS * 6 * 4)
    const fill = columnsFor(COLUMNS)
    const table = (array: Float32Array, width: number, height: number) =>
        RawTexture.CreateRGBATexture(
            array,
            width,
            height,
            scene,
            false,
            false,
            Constants.TEXTURE_NEAREST_SAMPLINGMODE,
            Constants.TEXTURETYPE_FLOAT,
        )
    const columns = table(data, COLUMNS, 6)
    const shapes = table(SLICES, ACROSS, ROWS * SHAPES.length)
    const ripples = RawTexture.CreateRGBATexture(pixels(), SIDE, SIDE, scene, true, false)
    ripples.wrapU = Constants.TEXTURE_WRAP_ADDRESSMODE
    ripples.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE
    ripples.anisotropicFilteringLevel = 1
    function shader(isSky: boolean) {
        const defines = Object.entries({ COLUMNS, ROWS, FACE, ACROSS, SEA }).map(([k, v]) => `#define ${k} ${v}`)
        if (isSky) {
            defines.push('#define SKY')
        }
        const material = new ShaderMaterial(
            isSky ? 'cloud' : 'glass',
            scene,
            { vertexSource: isSky ? skyVertex : vertex, fragmentSource },
            {
                attributes: ['position'],
                defines,
                uniforms: ['worldViewProjection', 'seconds', 'eye', 'exposure', ...names],
                samplers: isSky ? ['ripples'] : ['ripples', 'slices', 'tables'],
            },
        )
        material.backFaceCulling = false
        material.setTexture('ripples', ripples)
        if (!isSky) {
            material.setTexture('tables', columns).setTexture('slices', shapes)
        }
        return material
    }
    const sky = CreateSphere('sky', { diameter: 10400, segments: 24 }, scene)
    const sea = new Mesh('sea', scene)
    const { position, index } = grid(COLUMNS)
    sea.setVerticesData('position', position, false, 3)
    sea.setIndices(index)
    // Vertices move from grid to wave in the shader.
    sea.alwaysSelectAsActiveMesh = true
    const materials = [shader(true), shader(false)] as const
    sky.material = materials[0]
    sea.material = materials[1]

    function solid(name: string, color: number) {
        const mat = new StandardMaterial(name, scene)
        mat.disableLighting = true
        mat.backFaceCulling = false
        tint(mat, color)
        return mat
    }
    const board = new TransformNode('board', scene)
    const orient = Quaternion.Identity()
    board.rotationQuaternion = Quaternion.Identity()
    strips((name, color, positions, indices) => {
        const strip = new Mesh(name, scene)
        strip.setVerticesData('position', positions, false, 3)
        strip.setIndices(indices)
        coat(strip, solid(name, color))
        strip.parent = board
    })
    const white = solid('stripe', 0xfff6ca)
    const targets = blocks.map((p, i) => {
        const block = CreateBox(`block-${i}`, {}, scene)
        block.scaling.setAll(4.4)
        coat(block, solid(block.name, paint(i)))
        block.position.copyFromFloats(p.x, p.y, p.z)
        block.rotation.set(Math.PI / 4, 0.35, 0)
        const mark = CreateBox(`stripe-${i}`, {}, scene)
        coat(mark, white)
        mark.scaling.set(1.04, 0.23, 1.04)
        mark.parent = block
        return block
    })
    const sparks = solid('shards', AMBER)
    const shards = Array.from({ length: SHARDS }, (_, i) => {
        const shard = CreateBox(`fragment-${i}`, { size: 0.15 + (i % 3) * 0.06 }, scene)
        coat(shard, sparks)
        return shard
    })
    const forward = Vector3.Zero()
    const side = Vector3.Zero()
    const face = Vector3.Zero()
    let previous: Ride | undefined
    return {
        engine,
        scene,
        draw: (ride: Ride, eye: Eye, dt: number) => {
            const r = ride.rider
            camera.position.set(eye.at.x, eye.at.y, eye.at.z)
            camera.fov = (eye.fov * Math.PI) / 180
            at.set(eye.aim.x, eye.aim.y, eye.aim.z)
            up.set(eye.north.x, eye.north.y, eye.north.z).normalize()
            Matrix.LookAtRHToRef(camera.position, at, up, basis)
            basis.invert()
            if (camera.rotationQuaternion) {
                Quaternion.FromRotationMatrixToRef(basis, camera.rotationQuaternion)
            }
            sky.position.copyFrom(camera.position)
            fill(r, data)
            columns.update(data)
            moodAt(r.x, here, names)
            for (const material of materials) {
                material.setVector3('eye', camera.position)
                material.setFloat('seconds', r.timeS)
                material.setFloat('exposure', here.air[2] + 0.5 * r.inside)
                for (const name of names) {
                    const v = here[name]
                    material.setArray3(name, v)
                }
            }
            forward.set(r.vx, r.vy, r.vz).normalize()
            up.set(eye.up.x, eye.up.y, eye.up.z)
            Vector3.CrossToRef(forward, up, side)
            side.normalize()
            Vector3.CrossToRef(side, forward, face)
            Quaternion.RotationQuaternionFromAxisToRef(forward, face, side, orient)
            if (board.rotationQuaternion) {
                if (previous !== ride) {
                    board.rotationQuaternion.set(0, 0, 0, 1)
                }
                Quaternion.SlerpToRef(board.rotationQuaternion, orient, Math.min(1, dt * 14), board.rotationQuaternion)
            }
            previous = ride
            board.position.set(r.x + up.x * 0.12, r.y + up.y * 0.12, r.z + up.z * 0.12)
            for (const [i, target] of targets.entries()) {
                target.setEnabled(ride.next <= i)
            }
            tint(sparks, ride.color)
            for (const [i, mesh] of shards.entries()) {
                mesh.isVisible = burst(ride, i, mesh.position)
                mesh.rotation.set(i, r.timeS * 9, i * 0.7)
            }
            r.landed = 0
            scene.render()
        },
    }
}

import {
    Bone,
    BufferAttribute,
    BufferGeometry,
    DetachedBindMode,
    Group,
    Matrix4,
    Mesh,
    PlaneGeometry,
    Skeleton,
    SkinnedMesh,
} from 'three'

import type { CrowdClip } from '@cutaway/core'
import { CrowdInstances, createPoseWallMaterial } from '@cutaway/gfx'
import type { CrowdKit } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { createGroundMaterial, createSkinnedMaterial } from './crowd.tsl.ts'
import { HEIGHT_M, frameOffset, rowOf, unpackPoses } from './technique.ts'
import type { CrowdLayout } from './technique.ts'

/** The wall's size: the pose table is about seven times as wide as it is tall. */
export const WALL_WIDTH_M = 56
export const WALL_HEIGHT_M = 8
export const WALL_BASE_M = 1.5

export interface CrowdScene {
    readonly instances: CrowdInstances
    /** Stand the wall at this z: just behind however many characters are on show. */
    setWallZ: (z: number) => void
    /** Draw the first `count` characters from the baked table, in one draw. */
    showBaked: (count: number) => void
    /** Break it: draw the first `count` characters as ordinary skinned meshes instead. */
    showSkinned: (count: number) => void
    /** Pose the skinned meshes for this moment. Returns the bone matrices written. */
    poseSkinned: (timeS: number) => number
    /** Light up a clip's stretch of the wall and the column being read; -1 for none. */
    markWall: (clip: CrowdClip | null, row: number) => void
    dispose: () => void
}

export function buildCrowdScene(
    gfx: ExhibitGfx,
    kit: CrowdKit,
    layout: CrowdLayout,
    clips: readonly CrowdClip[],
): CrowdScene {
    const { manifest } = kit.asset
    const unit = HEIGHT_M / manifest.heightM

    // ----- The crowd, the technique's way: one draw -----
    const instances = new CrowdInstances(kit, gfx.stage, layout.count)
    instances.object.name = 'crowd-walkers'
    for (let i = 0; i < layout.count; i++) {
        const clip = clips[layout.clip[i] ?? 0]
        if (clip !== undefined) {
            instances.set(
                i,
                layout.x[i] ?? 0,
                layout.z[i] ?? 0,
                layout.yawRad[i] ?? 0,
                (layout.scale[i] ?? 1) * unit,
                clip,
                layout.phase[i] ?? 0,
                layout.ratePerS[i] ?? 0,
            )
        }
    }
    instances.commit()

    // ----- The ground -----
    const groundGeometry = new PlaneGeometry(600, 600)
    groundGeometry.rotateX(-Math.PI / 2)
    const groundMaterial = createGroundMaterial(gfx.stage)
    const ground = new Mesh(groundGeometry, groundMaterial)
    ground.name = 'crowd-ground'
    ground.frustumCulled = false
    ground.matrixAutoUpdate = false
    ground.renderOrder = -1

    // ----- The wall: the pose table, standing behind the crowd -----
    const wallGeometry = new PlaneGeometry(WALL_WIDTH_M, WALL_HEIGHT_M)
    const wall = createPoseWallMaterial(gfx.stage, kit.poses, manifest.bones, manifest.frames)
    const wallMesh = new Mesh(wallGeometry, wall.material)
    wallMesh.name = 'crowd-pose-wall'
    wallMesh.frustumCulled = false
    wallMesh.matrixAutoUpdate = false

    // ----- The crowd, the ordinary way: a skinned mesh, a skeleton and a draw call each -----
    const skinnedGroup = new Group()
    skinnedGroup.name = 'crowd-skinned-crowd'
    skinnedGroup.visible = false
    const skinnedMeshes: SkinnedMesh[] = []
    let skinnedGeometry: BufferGeometry | null = null
    let skinnedMaterial: ReturnType<typeof createSkinnedMaterial> | null = null
    let matrices: Float32Array | null = null
    let skinnedShown = 0
    const identity = new Matrix4()

    const addSkinned = (i: number): void => {
        if (skinnedGeometry === null) {
            // The same mesh; three wants four bone numbers and four weights per vertex.
            const skin = kit.geometry.getAttribute('skin')
            const index = new Uint16Array(skin.count * 4)
            const weight = new Float32Array(skin.count * 4)
            for (let v = 0; v < skin.count; v++) {
                index[v * 4] = skin.getX(v)
                index[v * 4 + 1] = skin.getY(v)
                weight[v * 4] = skin.getZ(v)
                weight[v * 4 + 1] = 1 - skin.getZ(v)
            }
            skinnedGeometry = new BufferGeometry()
            for (const name of ['position', 'normal', 'uv']) {
                skinnedGeometry.setAttribute(name, kit.geometry.getAttribute(name))
            }
            skinnedGeometry.setIndex(kit.geometry.getIndex())
            skinnedGeometry.setAttribute('skinIndex', new BufferAttribute(index, 4))
            skinnedGeometry.setAttribute('skinWeight', new BufferAttribute(weight, 4))
        }
        skinnedMaterial ??= createSkinnedMaterial(gfx.stage, kit.palette)
        const mesh = new SkinnedMesh(skinnedGeometry, skinnedMaterial)
        mesh.name = `crowd-skinned-${i}`
        mesh.frustumCulled = false
        const bones = Array.from({ length: manifest.bones }, (_, b) => {
            const bone = new Bone()
            bone.name = `crowd-bone-${i}-${b}`
            return bone
        })
        // The baked matrices already carry a vertex from the bind pose to the posed one, so the bind matrices
        // are identities and the bones need no parents: their world matrices are written directly.
        mesh.bindMode = DetachedBindMode
        mesh.bind(
            new Skeleton(
                bones,
                bones.map(() => new Matrix4()),
            ),
            identity,
        )
        mesh.position.set(layout.x[i] ?? 0, 0, layout.z[i] ?? 0)
        mesh.rotation.y = layout.yawRad[i] ?? 0
        mesh.scale.setScalar((layout.scale[i] ?? 1) * unit)
        mesh.matrixAutoUpdate = false
        mesh.updateMatrix()
        skinnedMeshes.push(mesh)
        skinnedGroup.add(mesh)
    }

    gfx.scene.add(ground, wallMesh, instances.object, skinnedGroup)

    return {
        instances,
        setWallZ(z) {
            if (wallMesh.position.z !== z || wallMesh.position.y === 0) {
                wallMesh.position.set(0, WALL_BASE_M + WALL_HEIGHT_M / 2, z)
                wallMesh.updateMatrix()
            }
        },
        showBaked(count) {
            skinnedGroup.visible = false
            skinnedShown = 0
            instances.setCount(count)
        },
        showSkinned(count) {
            instances.setCount(0)
            while (skinnedMeshes.length < count) {
                addSkinned(skinnedMeshes.length)
            }
            skinnedMeshes.forEach((mesh, i) => {
                mesh.visible = i < count
            })
            skinnedGroup.visible = true
            skinnedShown = count
        },
        poseSkinned(timeS) {
            matrices ??= unpackPoses(kit.asset)
            // What a frame costs the ordinary way, at its cheapest: for every character, find its frame and
            // copy a matrix per bone into its skeleton. three then uploads each skeleton and draws each mesh.
            for (let i = 0; i < skinnedShown; i++) {
                const bones = skinnedMeshes[i]?.skeleton.bones ?? []
                const from = frameOffset(kit.asset, rowOf(layout, clips, i, timeS))
                for (let b = 0; b < bones.length; b++) {
                    bones[b]?.matrixWorld.fromArray(matrices, from + b * 16)
                }
            }
            return skinnedShown * manifest.bones
        },
        markWall(clip, row) {
            wall.cursor.value = row
            wall.bandFirst.value = clip?.firstFrame ?? 0
            wall.bandFrames.value = clip?.frames ?? 0
        },
        dispose() {
            gfx.scene.remove(ground, wallMesh, instances.object, skinnedGroup)
            instances.dispose()
            groundGeometry.dispose()
            groundMaterial.dispose()
            wallGeometry.dispose()
            wall.material.dispose()
            for (const mesh of skinnedMeshes) {
                mesh.skeleton.dispose()
            }
            skinnedGeometry?.dispose()
            skinnedMaterial?.dispose()
        },
    }
}

import { ACESFilmicToneMapping, BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three'

import { createGfx } from './app/gfx.ts'
import { createGlow } from './app/glow.tsl.ts'
import { buildScene } from './app/scene.ts'
import type { Eye } from './eye.ts'
import { AMBER, blocks, burst, COLUMNS, SHARDS } from './room.ts'
import type { Ride } from './room.ts'

export async function water(canvas: HTMLCanvasElement, paint: (index: number) => number) {
    const gfx = await createGfx({ canvas, forceWebGL: true, offscreen: false })
    const sea = buildScene(COLUMNS, 2200)
    const { renderer } = gfx
    renderer.toneMapping = ACESFilmicToneMapping
    const camera = new PerspectiveCamera(80, 1, 0.12, 9000)
    camera.name = 'eyes'
    const up = new Vector3()
    const pipeline = createGlow(renderer, sea.scene, camera)
    const geometry = new BoxGeometry()
    const box = (name: string, color: number, size: number) => {
        const mesh = new Mesh(geometry, new MeshBasicMaterial({ color }))
        mesh.name = name
        mesh.scale.setScalar(size)
        sea.scene.add(mesh)
        return mesh
    }
    const targets = blocks.map((point, i) => {
        const target = box(`block-${i}`, paint(i), 4.4)
        target.position.copy(point)
        target.rotation.x = Math.PI / 4
        target.rotation.y = 0.35
        const mark = box(`stripe-${i}`, 0xfff6ca, 1)
        mark.scale.set(1.04, 0.23, 1.04)
        target.add(mark)
        return target
    })
    const shards = Array.from({ length: SHARDS }, (_, i) => box(`fragment-${i}`, AMBER, 0.15 + (i % 3) * 0.06))
    let previous: Ride | undefined
    return {
        resize: (w: number, h: number, ratio: number) => {
            gfx.resize(w, h, ratio)
            camera.aspect = w / Math.max(1, h)
            camera.updateProjectionMatrix()
        },
        draw(ride: Ride, eye: Eye, dt: number) {
            const { rider } = ride
            camera.position.copy(eye.at)
            camera.up.copy(eye.north).normalize()
            camera.lookAt(eye.aim.x, eye.aim.y, eye.aim.z)
            camera.fov = eye.fov
            camera.updateProjectionMatrix()
            if (previous !== ride) {
                sea.reset()
                previous = ride
            }
            sea.light.timeS.value = rider.timeS - dt
            sea.update(rider, camera, up.copy(eye.up), dt, 0)
            renderer.toneMappingExposure = sea.light.mood.air.value.z + 0.5 * rider.inside
            rider.landed = 0
            for (const [i, target] of targets.entries()) {
                target.visible = ride.next <= i
            }
            for (const [i, mesh] of shards.entries()) {
                mesh.visible = burst(ride, i, mesh.position)
                mesh.material.color.setHex(ride.color)
                mesh.rotation.set(i, rider.timeS * 9, i * 0.7)
            }
            pipeline.render()
        },
    }
}

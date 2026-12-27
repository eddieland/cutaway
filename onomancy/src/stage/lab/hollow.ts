import { BufferGeometry, InstancedBufferGeometry, Color, Mesh, MeshLambertMaterial, Vector3 } from 'three'

import { dress } from '../look/look.ts'
import { createStage } from '../look/stage.ts'
import type { Upgrade, Weather } from '../world/hollow.ts'
import { UPGRADES, WEATHERS, createHollow } from '../world/hollow.ts'
import { Mold, toGeometry } from '../world/mold.ts'

type View = readonly [eye: readonly [number, number, number], at: readonly [number, number, number]]

/** lab.html?view=hollow&cam=<one of these> */
const VIEWS: Record<string, View> = {
    meadow: [
        [0, 5.25, 7.8],
        [0, 1.3, 0],
    ],
    wide: [
        [9, 17, 31],
        [-0.8, 0, 1.2],
    ],
    top: [
        [0, 46, 6],
        [-2, 0, 2],
    ],
    house: [
        [1.2, 2.6, -3.2],
        [-2.7, 1.75, -10.6],
    ],
    armchair: [
        [-3.4, 1.7, -5.2],
        [-4.75, 0.6, -8.5],
    ],
    cat: [
        [-4, 1.25, -7],
        [-4.75, 0.72, -8.5],
    ],
    jar: [
        [1.6, 2.1, -3.6],
        [2.75, 1.35, -7.7],
    ],
    garden: [
        [0.2, 3.3, -8.2],
        [1.3, 0.6, -12.1],
    ],
    barn: [
        [-3.6, 2.7, -0.6],
        [-11.2, 1.3, -3.3],
    ],
    toy: [
        [-9.7, 1.3, -1.9],
        [-12.3, 0.45, -2.1],
    ],
    trough: [
        [-4.6, 2.3, 4.9],
        [-8.6, 0.5, 2.6],
    ],
    sacks: [
        [-6.3, 1.9, 6.4],
        [-9.2, 0.55, 4.5],
    ],
    pond: [
        [4.7, 2.9, 1.2],
        [10, 0, -2.9],
    ],
    bathhouse: [
        [8.6, 2.6, -4.3],
        [12, 1.2, -7.5],
    ],
    washing: [
        [8.4, 1.7, -4.6],
        [10, 0.4, -7.2],
    ],
    haul: [
        [-3.6, 2.7, 5],
        [-7.7, 0.5, 7.5],
    ],
    leap: [
        [7.4, 2.7, 5.8],
        [10.7, 0.2, 3.1],
    ],
    ponder: [
        [4.7, 2, -5.4],
        [6.6, 1.1, -9.4],
    ],
    balance: [
        [0.4, 2.3, 7.1],
        [2.7, 0.3, 11],
    ],
    brace: [
        [-4.6, 2.4, -5.4],
        [-8, 0.8, -8.6],
    ],
    orchard: [
        [4.9, 2.7, 4.6],
        [8.5, 1.3, 8.8],
    ],
    hammock: [
        [6, 1.7, 7.6],
        [9.1, 0.85, 10.4],
    ],
    gate: [
        [-1.2, 2.5, 8.4],
        [-2.3, 1.2, 14.4],
    ],
    partner: [
        [-10.6, 1.8, 19.6],
        [-11.43, 0.95, 23.1],
    ],
    ring: [
        [-4.9, 4.2, 10.6],
        [-11.4, 0.3, 17.2],
    ],
    back: [
        [0, 5.25, -7.8],
        [0, 1.3, 0],
    ],
    left: [
        [-7.8, 5.25, 0],
        [0, 1.3, 0],
    ],
    right: [
        [7.8, 5.25, 0],
        [0, 1.3, 0],
    ],
}

/** A stand-in about as big as a grown animal, so that the picture has its star. */
function standIn(): Mesh {
    const mold = new Mold('stand-in')
    const dip = { stuff: 'plain' as const, fleck: '#ffd9a0', fleckAmount: 0.5 }
    mold.rock(0, 0.62, 0, 0.52, 0.6, 0.48, '#e98a4e', { square: 0, res: 8, dip })
    mold.rock(0, 1.12, 0.12, 0.38, 0.34, 0.34, '#f09a5a', { square: 0, res: 7, dip })
    for (const side of [-1, 1]) {
        mold.tube(
            [
                [side * 0.2, 1.36, 0.1],
                [side * 0.34, 1.62, 0.05],
                [side * 0.5, 1.6, 0.02],
            ],
            (t) => 0.1 * (1 - t * 0.8),
            '#d8703c',
            { dip },
        )
        mold.rock(side * 0.15, 1.18, 0.42, 0.05, 0.07, 0.03, '#2c1a28', { square: 0, dip: { stuff: 'plain' } })
        mold.rock(side * 0.26, 0.12, 0.16, 0.17, 0.14, 0.24, '#c9622f', { square: 0.1, res: 3, dip })
    }
    const material = dress(new MeshLambertMaterial({ vertexColors: true }), { wrap: 0.7, snow: 0 })
    const mesh = new Mesh(toGeometry(mold.finish()), material)
    mesh.name = 'stand-in'
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
}

const number = (text: string | null, otherwise: number): number =>
    text === null || text === '' ? otherwise : Number(text)

export function run(params: URLSearchParams, canvas: HTMLCanvasElement): void {
    const stage = createStage(canvas)
    const { camera, scene } = stage
    const level = number(params.get('upgrades'), 1)
    const upgrades: Partial<Record<Upgrade, number>> = {}
    for (const name of UPGRADES) {
        upgrades[name] = number(params.get(name), level)
    }
    const started = performance.now()
    const isPhone = params.get('quality') === 'phone' || (params.get('quality') === null && innerWidth < innerHeight)
    const hollow = createHollow({ quality: isPhone ? 'phone' : 'full', upgrades, fair: params.has('fair') })
    // oxlint-disable-next-line eslint/no-console -- the capture tool prints this for whoever tunes the build time
    console.log(`built in ${Math.round(performance.now() - started)} ms`)
    scene.add(hollow.group)
    if (params.has('count')) {
        hollow.group.traverse((object) => {
            if (object instanceof Mesh) {
                const geometry: unknown = object.geometry
                const each = geometry instanceof BufferGeometry ? (geometry.getIndex()?.count ?? 0) / 3 : 0
                const copies = geometry instanceof InstancedBufferGeometry ? geometry.instanceCount : 1
                // oxlint-disable-next-line eslint/no-console -- asked for in the address
                console.log(`${object.name}: ${each} x ${copies} = ${each * copies}`)
            }
        })
    }
    scene.fog = hollow.fog
    scene.background = new Color('#000000')
    const weather = WEATHERS.find((name) => name === params.get('weather')) ?? 'clear'
    const order = (name: Weather, blendS: number): void =>
        hollow.setSky({
            hour: number(params.get('hour'), 9),
            season: number(params.get('season'), 0.3),
            weather: name,
            blendS,
        })
    order(weather, 0)
    hollow.setJarGlow(number(params.get('glow'), 0))

    const view = VIEWS[params.get('cam') ?? 'meadow'] ?? VIEWS['meadow']
    const target = new Vector3(...view[1])
    const offset = new Vector3(...view[0]).sub(target)
    const star = standIn()
    const [starX, starZ] = (params.get('star') ?? '0,0').split(',').map(Number)
    star.position.set(starX, hollow.heightAt(starX, starZ), starZ)
    if (params.get('star') !== 'none') {
        scene.add(star)
    }

    let turn = number(params.get('turn'), 0)
    let zoom = number(params.get('zoom'), 1)
    const place = (): void => {
        const portrait = stage.size.height > stage.size.width
        camera.fov = number(params.get('fov'), portrait ? 50 : 32)
        const c = Math.cos(turn)
        const s = Math.sin(turn)
        camera.position.set(offset.x * c + offset.z * s, offset.y, offset.z * c - offset.x * s)
        camera.position.multiplyScalar(zoom).add(target)
        camera.lookAt(target)
    }
    canvas.style.touchAction = 'none'
    canvas.addEventListener('pointermove', (event) => {
        if (event.buttons > 0) {
            turn -= event.movementX * 0.006
        }
    })
    canvas.addEventListener('wheel', (event) => {
        zoom = Math.min(3, Math.max(0.3, zoom * Math.exp(event.deltaY * 0.001)))
    })
    place()
    // Shaders and shadows settle before the first picture.
    hollow.update(1 / 30, camera.position)
    let clock = 0
    const walks = params.has('walk')
    stage.onFrame((dtS) => {
        clock += dtS
        place()
        if (walks) {
            star.position.x = Math.sin(clock * 0.5) * 3
            star.position.z = Math.cos(clock * 0.5) * 2
            star.position.y = hollow.heightAt(star.position.x, star.position.z)
        }
        hollow.playful(star.position.x, star.position.z)
        hollow.update(dtS, camera.position)
    })
    stage.ready()
}

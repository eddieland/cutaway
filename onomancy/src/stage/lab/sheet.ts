import type { Bone, Object3D } from 'three'
import {
    BufferAttribute,
    CircleGeometry,
    Color,
    DirectionalLight,
    HemisphereLight,
    Mesh,
    MeshLambertMaterial,
    PlaneGeometry,
    Vector3,
} from 'three'

import type { Body } from '../creature/body.ts'
import { buildBody } from '../creature/body.ts'
import { dress, look } from '../look/look.ts'
import { createStage } from '../look/stage.ts'
import type { LooksInput } from '../looks/looks.ts'
import { completeLooks } from '../looks/looks.ts'
import { looksFromWord } from '../looks/words.ts'

/**
 * A contact sheet of creatures.
 * ?words=marmalade,thunder &looks=<JSON of a LooksInput, or a list of them> &from=<a file that holds such a list>
 * &age=0.5 &girth=0 &angle=30 (degrees around) &above=0 (degrees from above: the ranch looks from about 25)
 * &zoom=body|face &cols=3 &detail=1 &pose=<JSON of face controls, such as {"jaw":1,"smile":[1,1]}> &flat=1 (black shapes)
 * &bend=1 (every joint turned, to see the skin follow) &sweep=ages (each word at four ages) &fields=<JSON merged into every one>
 */
export async function run(params: URLSearchParams, canvas: HTMLCanvasElement): Promise<void> {
    const stage = createStage(canvas)
    const { scene, camera } = stage
    const number = (key: string, fallback: number): number => Number(params.get(key) ?? fallback)
    const words = (
        params.get('words') ??
        (params.has('looks') || params.has('from') ? '' : 'marmalade,thunder,biscuit,pebble,moon,whisper')
    )
        .split(',')
        .filter((word) => word !== '')
    const file = params.get('from')
    const given = (file === null ? JSON.parse(params.get('looks') ?? '[]') : await (await fetch(file)).json()) as
        | LooksInput
        | LooksInput[]
    const fields = JSON.parse(params.get('fields') ?? '{}') as Partial<LooksInput>
    const all = [
        ...words.map((word) => {
            const own = looksFromWord(word)
            return completeLooks({
                ...own,
                ...fields,
                shape: { ...own.shape, ...fields.shape },
                eyes: { ...own.eyes, ...fields.eyes },
            })
        }),
        ...[given].flat().map((input) => completeLooks(input)),
    ]
    const ages = params.get('sweep') === 'ages' ? [0.05, 0.35, 0.6, 1] : [number('age', 0.6)]
    const cells = all.flatMap((looks) => ages.map((age) => ({ looks, age })))
    const cols = number('cols', ages.length > 1 ? ages.length : Math.ceil(Math.sqrt(cells.length)))
    const rows = Math.ceil(cells.length / cols)
    const angle = (number('angle', 30) * Math.PI) / 180
    const above = (number('above', 0) * Math.PI) / 180
    const face = params.get('zoom') === 'face'
    const flat = params.has('flat')
    const pose = JSON.parse(params.get('pose') ?? '{}') as Record<string, unknown>

    const wall = new Color('#efd9b8')
    scene.background = wall
    const sky = new HemisphereLight('#fff3e2', '#9a6f78', 2)
    sky.name = 'sheet-sky'
    const sun = new DirectionalLight('#fff1d6', 2.7)
    sun.name = 'sheet-sun'
    sun.castShadow = true
    sun.shadow.mapSize.set(4096, 4096)
    sun.shadow.normalBias = 0.02
    sun.shadow.radius = 5
    const fill = new DirectionalLight('#9fc4e8', 0.55)
    fill.name = 'sheet-fill'
    fill.position.set(-6, 2, 2)
    scene.add(sky, sun, sun.target, fill)

    // Each one stands on its own little round of felt, on shelves that step back and up out of each other's way.
    const pitchX = face ? 1.5 : 2.7
    const pitchY = face ? 1.35 : 2.6
    const bodies: Body[] = []
    let built = 0
    let slowest = 0
    for (const [i, { looks, age }] of cells.entries()) {
        const start = performance.now()
        const body = buildBody(looks, { age, girth: number('girth', 0) }, { detail: number('detail', 1) })
        const took = performance.now() - start
        built += took
        slowest = Math.max(slowest, took)
        if (params.has('bend')) {
            const turns: [Bone[], number, number, number][] = [
                [body.neck, 0.1, 0.25, 0],
                [[body.head], 0.15, 0.35, 0.2],
                [body.spine, 0, 0.12, 0],
                [body.tail, 0.1, 0.25, 0],
                [body.skirts.flat(), 0.15, 0, 0],
                [body.ears.flat(), -0.3, 0, 0],
            ]
            for (const [bones, x, y, z] of turns) {
                for (const bone of bones) {
                    bone.rotation.set(x, y, z)
                }
            }
            for (const limb of body.limbs) {
                const swing = Math.sin(limb.phase * Math.PI * 2) * 0.5
                limb.upper.rotation.x = swing
                limb.lower.rotation.x = Math.abs(swing) * (limb.bend.z > 0 ? 1 : -1)
                limb.foot.rotation.x = -swing * 0.5
            }
        }
        for (const [key, value] of Object.entries(pose)) {
            const at: unknown = Reflect.get(body.face, key)
            if (at instanceof Object && 'copy' in at && Array.isArray(value)) {
                body.face.gaze.set(Number(value[0]), Number(value[1]))
            } else {
                Reflect.set(body.face, key, value)
            }
        }
        body.face.apply()
        const x = ((i % cols) - (cols - 1) / 2) * pitchX
        const y = ((rows - 1) / 2 - Math.floor(i / cols)) * pitchY
        body.group.rotation.set(above, angle, 0)
        let ground = y - pitchY * 0.42
        if (face) {
            // Every face the same size, in the middle of its cell.
            const s = 0.42 / body.size.headM / (looks.plan === 'gawp' ? 1.3 : 1)
            body.group.scale.setScalar(s)
            const at = body.size.face
                .clone()
                .multiplyScalar(s)
                .applyAxisAngle(new Vector3(0, 1, 0), angle)
            body.group.position.set(x - at.x * 0.75, y - at.y + 0.05, -at.z)
            ground = body.group.position.y
        } else {
            body.group.position.set(x, ground, 0)
            // Turned about the middle of its body, which is not where its feet are counted from.
            const middle = body.size.middle.clone().applyAxisAngle(new Vector3(0, 1, 0), angle)
            body.group.position.x -= middle.x
            body.group.position.z -= middle.z
        }
        scene.add(body.group)
        bodies.push(body)
        if (!face) {
            const round = felt(x, ground, i)
            round.rotation.x += above
            scene.add(round)
        }
        if (flat) {
            blacken(body.group)
        }
    }
    const back = new Mesh(new PlaneGeometry(60, 40), new MeshLambertMaterial({ color: '#f0d3ab' }))
    back.name = 'sheet-wall'
    back.position.z = -9
    back.receiveShadow = true
    scene.add(back)

    const frameUp = (): void => {
        const high = rows * pitchY
        const wide = cols * pitchX
        const aspect = stage.size.width / stage.size.height
        camera.fov = 14
        const half = Math.tan((camera.fov * Math.PI) / 360)
        const far = Math.max(high / 2 / half, wide / 2 / half / aspect) * 1.06
        camera.position.set(0, far * 0.1, far)
        camera.lookAt(0, face ? 0 : 0.12, 0)
        sun.position.set(-wide * 0.35 - 2, high * 0.6 + 6, 7)
        const reach = Math.max(high, wide) * 0.62 + 1
        Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, far: 60 })
        sun.shadow.camera.updateProjectionMatrix()
        look.uSunDir.value.copy(sun.position).normalize()
    }
    frameUp()
    stage.onResize(frameUp)
    if (params.has('spin')) {
        stage.onFrame((dtS) => {
            for (const body of bodies) {
                body.group.rotation.y += dtS * 0.6
            }
        })
    }
    // oxlint-disable-next-line eslint/no-console -- the capture tool prints this: it is the page's report.
    console.log(
        `built ${cells.length} in ${built.toFixed(0)} ms, slowest ${slowest.toFixed(0)} ms;`,
        bodies.map((body) => `${body.looks.plan} ${triangles(body.group)}`).join(', '),
    )
    stage.ready()
}

function felt(x: number, y: number, i: number): Object3D {
    const geometry = new CircleGeometry(1.2, 48)
    const at = geometry.getAttribute('position')
    const color = new Float32Array(at.count * 3).fill(1)
    geometry.setAttribute('color', new BufferAttribute(color, 3))
    const tones = ['#7fa28a', '#c98a5c', '#8d86b0', '#c9a24f', '#7f9fb0', '#b8747a']
    const round = new Mesh(
        geometry,
        dress(new MeshLambertMaterial({ color: tones[i % tones.length] }), { mottle: 0.2, mottleScale: 14 }),
    )
    round.name = `sheet-felt-${i}`
    round.rotation.x = -Math.PI / 2
    round.position.set(x, y - 0.004, 0)
    round.receiveShadow = true
    return round
}

function blacken(root: Object3D): void {
    root.traverse((o) => {
        if (o instanceof Mesh) {
            o.material = new MeshLambertMaterial({ color: '#000000' })
        }
    })
}

function triangles(root: Object3D): string {
    let count = 0
    const each: string[] = []
    root.traverse((o) => {
        if (o instanceof Mesh) {
            const n = ((o.geometry as { index: BufferAttribute | null }).index?.count ?? 0) / 3
            count += n
            each.push(`${o.name.replace('creature-', '')} ${n}`)
        }
    })
    return `${count} (${each.join(' ')})`
}

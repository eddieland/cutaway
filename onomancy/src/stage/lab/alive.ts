import {
    CircleGeometry,
    Color,
    DirectionalLight,
    Group,
    HemisphereLight,
    Mesh,
    MeshLambertMaterial,
    Vector3,
} from 'three'

import type { Lively } from '../creature/creature.ts'
import { createCreature } from '../creature/creature.ts'
import { FOLK_MOVES } from '../creature/folk-moves.ts'
import { MOVES } from '../creature/moves.ts'
import type { ActionId } from '../creature/types.ts'
import { dress, look } from '../look/look.ts'
import { createStage } from '../look/stage.ts'
import type { Looks, LooksInput, PlanId, Temperament } from '../looks/looks.ts'
import { PLANS, completeLooks } from '../looks/looks.ts'
import { looksFromWord } from '../looks/words.ts'

/**
 * Creatures that move, as a contact strip: one row for each creature, move or feeling, one column for each moment.
 * ?word=marmalade,thunder or ?plan=all (or trundle,stilt; &seed=5) &act=greet,eat &feel=joy:1/fear:1,sad:0.5
 * ?looks=[{...}] draws exact looks, as the sheet does.
 * &from=0 &every=0.2 &n=6 (the columns, seconds) &walk=1 (a pace) &turn=1.5 (radians) &look=x,y,z &age=0.6 &girth=0
 * &warm=2 (seconds of life before the move) &angle=35 &temper=bold:1,busy:-1 &zoom=1 &resize=0.9 (an age to grow to)
 */
export function run(params: URLSearchParams, canvas: HTMLCanvasElement): void {
    const stage = createStage(canvas)
    const { scene, camera } = stage
    const number = (key: string, fallback: number): number => Number(params.get(key) ?? fallback)
    const list = (key: string, split = ','): string[] =>
        (params.get(key) ?? '').split(split).filter((item) => item !== '')
    const temperament: Partial<Temperament> & Record<string, number> = pairs(params.get('temper') ?? '')
    const plans = params.get('plan') === 'all' ? [...PLANS] : (list('plan') as PlanId[])
    const seed = number('seed', 5)
    const given = JSON.parse(params.get('looks') ?? '[]') as LooksInput[]
    const words = params.has('plan') || given.length > 0 ? list('word') : (params.get('word') ?? 'marmalade').split(',')
    const animals: Looks[] = [
        ...given.map((looks) => completeLooks(looks)),
        ...plans.map((plan, i) => completeLooks({ seed: seed + i, plan, temperament })),
        ...words.map((word) => {
            const own = looksFromWord(word)
            return completeLooks({ ...own, temperament: { ...own.temperament, ...temperament } })
        }),
    ]
    const acts: (ActionId | null)[] = params.has('act') ? (list('act') as ActionId[]) : [null]
    const feels = params.has('feel') ? list('feel', '/').map((item) => pairs(item)) : [{}]
    const rows = animals.flatMap((looks) => acts.flatMap((act) => feels.map((feel) => ({ looks, act, feel }))))
    const n = number('n', 6)
    const cells = rows.flatMap((row) => Array.from({ length: n }, (_, i) => ({ row, i })))
    // One row wraps, so that a long strip fits.
    const cols = number('cols', rows.length === 1 ? Math.ceil(Math.sqrt(n * 1.4)) : n)
    const lines = Math.ceil(cells.length / cols)
    const pitch = 2.75 / number('zoom', 1)

    scene.background = new Color('#efd9b8')
    const sky = new HemisphereLight('#fff3e2', '#9a6f78', 2)
    sky.name = 'alive-sky'
    const sun = new DirectionalLight('#fff1d6', 2.7)
    sun.name = 'alive-sun'
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.normalBias = 0.02
    scene.add(sky, sun, sun.target)

    const felt = new CircleGeometry(1.15, 40)
    const all: { creature: Lively; cell: Group; x: number; y: number }[] = []
    const heard: string[] = []
    for (const [at, { row, i }] of cells.entries()) {
        const x = ((at % cols) - (cols - 1) / 2) * pitch
        const y = ((lines - 1) / 2 - Math.floor(at / cols)) * pitch - pitch * 0.4
        const creature = createCreature(
            row.looks,
            { age: number('age', 0.6), girth: number('girth', 0) },
            { detail: number('detail', cells.length > 8 ? 0.5 : 1), heightAt: () => 0 },
        )
        const cell = new Group()
        cell.name = `alive-cell-${at}`
        cell.add(creature.root)
        scene.add(cell)
        const round = new Mesh(felt, dress(new MeshLambertMaterial({ color: '#7fa28a' }), { mottle: 0.2 }))
        round.name = `alive-felt-${at}`
        round.rotation.x = -Math.PI / 2
        round.position.set(x, y - 0.003, 0)
        round.receiveShadow = true
        scene.add(round)

        creature.root.rotation.y = (number('angle', 35) * Math.PI) / 180
        const facing = creature.root.rotation.y
        if (params.has('look')) {
            const [lx, ly, lz] = list('look').map(Number)
            creature.lookAt(new Vector3(lx, ly, lz))
        }
        advance(creature, 0.05)
        creature.feel(row.feel)
        advance(creature, number('warm', 1.5))
        if (row.act) {
            const length = creature.act(row.act)
            if (i === 0) {
                heard.push(`${row.looks.plan} ${row.act} ${length.toFixed(2)} s, beat ${creature.beatS.toFixed(2)}`)
                creature.onVoice = (kind, strength) => void heard.push(`  ${kind} ${strength.toFixed(2)}`)
            }
        }
        if (params.has('walk')) {
            creature.walkTo(Math.sin(facing) * 40, Math.cos(facing) * 40, number('walk', 1))
        }
        if (params.has('turn')) {
            creature.turnTo(facing + number('turn', 1.5))
        }
        const seconds = number('from', 0) + i * number('every', 0.2)
        if (params.has('resize')) {
            creature.setBody({ age: number('resize', 1), girth: number('girth', 0) })
        }
        advance(creature, seconds)
        all.push({ creature, cell, x, y })
    }
    const settle = (): void => {
        for (const { creature, cell, x, y } of all) {
            // A walker stays in its cell.
            cell.position.set(x - creature.root.position.x, y, -creature.root.position.z)
        }
    }
    settle()

    const frameUp = (): void => {
        const high = lines * pitch
        const wide = cols * pitch
        camera.fov = 14
        const half = Math.tan((camera.fov * Math.PI) / 360)
        const far = Math.max(high / 2 / half, wide / 2 / half / (stage.size.width / stage.size.height)) * 1.03
        camera.position.set(0, far * 0.12, far)
        camera.lookAt(0, 0, 0)
        sun.position.set(-wide * 0.35 - 2, high * 0.6 + 6, 7)
        const reach = Math.max(high, wide) * 0.62 + 1
        Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, far: 80 })
        sun.shadow.camera.updateProjectionMatrix()
        look.uSunDir.value.copy(sun.position).normalize()
    }
    frameUp()
    stage.onResize(frameUp)
    // Once every column has been seen as it was, the page goes on living: `--at 0.001` is the strip itself.
    stage.onFrame((dtS) => {
        for (const { creature, cell } of all) {
            // The feet stand in the world, so the cell goes home for the step.
            cell.position.set(0, 0, 0)
            creature.update(dtS)
            const again = rows.length === 1 ? rows[0].act : null
            if (again && creature.acting === null && !params.has('still') && Math.random() < dtS * 0.4) {
                creature.act(again)
            }
        }
        settle()
    })
    // oxlint-disable-next-line eslint/no-console -- the capture tool prints this: it is the page's report.
    console.log(`${Object.keys({ ...MOVES, ...FOLK_MOVES }).length} moves; ${heard.join('; ')}`)
    stage.ready()
}

function advance(creature: Lively, seconds: number): void {
    for (let left = seconds; left > 1e-6; left -= 1 / 60) {
        creature.update(Math.min(left, 1 / 60))
    }
}

/** `joy:1,sad:0.5` as an object. */
function pairs(text: string): Record<string, number> {
    return Object.fromEntries<number>(
        text
            .split(',')
            .filter((item) => item !== '')
            .map((item) => {
                const [key, value] = `${item}:1`.split(':')
                return [key, Number(value)] as const
            }),
    )
}

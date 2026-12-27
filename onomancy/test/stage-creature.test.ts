import type { BufferGeometry } from 'three'
import { SkinnedMesh, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import type { Body } from '@stage/creature/body.ts'
import { buildBody } from '@stage/creature/body.ts'
import type { Looks, PlanId } from '@stage/looks/looks.ts'
import { KEEPSAKES, PLANS, completeLooks } from '@stage/looks/looks.ts'

const COATS = ['plush', 'shaggy', 'slick', 'plated', 'downy'] as const
const PATTERNS = ['plain', 'saddle', 'spots', 'stripes', 'mask', 'dapple', 'socks'] as const
const EARS = ['none', 'round', 'long', 'droop', 'tuft', 'fin', 'leaf'] as const
const HORNS = ['none', 'nubs', 'curl', 'prong', 'antler', 'single'] as const
const TAILS = ['none', 'stub', 'whip', 'brush', 'paddle', 'club', 'curl'] as const
const BACKS = ['none', 'moss', 'caps', 'shell', 'quills', 'stones', 'crystals', 'blooms', 'fins', 'mane'] as const
const MOUTHS = ['beak', 'muzzle', 'wide', 'button', 'jowl', 'tusks'] as const
const COUNTS = [1, 2, 3, 4] as const
const AGES = [0, 0.05, 0.35, 0.6, 1] as const
const GIRTHS = [-1, 0, 1] as const

const pick = <T>(list: readonly T[], n: number): T => {
    const item = list[n % list.length]
    if (item === undefined) {
        throw new Error('an empty list')
    }
    return item
}

const meshes = (body: Body): SkinnedMesh[] => {
    const out: SkinnedMesh[] = []
    body.group.traverse((o) => {
        if (o instanceof SkinnedMesh) {
            out.push(o as SkinnedMesh)
        }
    })
    return out
}

/** Every vertex and triangle, by mesh. */
const shape = (body: Body | undefined): unknown =>
    body && meshes(body).map((m) => [m.name, m.geometry.getAttribute('position').array, m.geometry.index?.array])

const triangles = (geometry: BufferGeometry): number => (geometry.index?.count ?? 0) / 3

/** Six times the volume in the hard parts. What is inside out counts as less than nothing. */
function volume(seed: number, odd: Looks['odd']): number {
    const body = buildBody(completeLooks({ seed, plan: 'loom', odd }), { age: 0.6, girth: 0 }, { detail: 0.4 })
    const geometry = meshes(body).find((mesh) => mesh.name === 'creature-hard')?.geometry
    const corners = geometry?.getAttribute('position')
    if (!geometry?.index || !corners) {
        throw new Error('nothing hard on it')
    }
    const at = [...geometry.index.array].map((n) => new Vector3().fromBufferAttribute(corners, n))
    let sum = 0
    for (let i = 0; i < at.length; i += 3) {
        const [a, b, c] = at.slice(i, i + 3)
        sum += a.dot(b.cross(c))
    }
    body.dispose()
    return sum
}

/** What is wrong with a body, or nothing. */
function faults(body: Body): string[] {
    const out: string[] = []
    let total = 0
    const at = new Vector3()
    for (const mesh of meshes(body)) {
        const { geometry } = mesh
        total += triangles(geometry)
        for (const [name, attribute] of Object.entries(geometry.attributes)) {
            if ([...attribute.array].some((x) => !Number.isFinite(x))) {
                out.push(`${mesh.name} ${name} is not finite`)
            }
        }
        const position = geometry.getAttribute('position')
        for (let i = 0; i < position.count; i++) {
            at.fromBufferAttribute(position, i)
            if (at.y < -0.02 || at.length() > 5) {
                out.push(
                    `${mesh.name} has a vertex at ${at
                        .toArray()
                        .map((x) => x.toFixed(2))
                        .join(' ')}`,
                )
                break
            }
        }
    }
    if (total > 60_000) {
        out.push(`${total} triangles`)
    }
    if (meshes(body).length > 7) {
        out.push(`${meshes(body).length} meshes`)
    }
    return out
}

/** Steps of different sizes through every list, so that each plan meets each part. */
const mixed = (n: number): Looks =>
    completeLooks({
        seed: n * 7919 + 1,
        plan: pick(PLANS, n),
        coat: pick(COATS, n + Math.floor(n / 7)),
        pattern: pick(PATTERNS, n * 2 + Math.floor(n / 7)),
        ears: pick(EARS, n * 3 + Math.floor(n / 7)),
        horns: pick(HORNS, n + Math.floor(n / 42)),
        tail: pick(TAILS, n * 4 + Math.floor(n / 7)),
        back: pick(BACKS, n + Math.floor(n / 70)),
        mouth: pick(MOUTHS, n * 5 + Math.floor(n / 42)),
        eyes: { count: pick(COUNTS, n + Math.floor(n / 28)) },
    })

const DRESS = {
    hairColor: '#3a2622',
    grey: '#b9aea3',
    hatColor: '#6f6257',
    scarf: '#c23f2c',
    shirt: '#eedfbd',
    over: '#6d4a35',
    legs: '#33426b',
    boots: '#3f2a20',
    trim: '#e2a93f',
    rolled: 0.8,
}

describe('a creature body', () => {
    it('builds from any mix of parts, at any age and girth', () => {
        const wrong: string[] = []
        for (let n = 0; n < 70; n++) {
            const looks = mixed(n)
            const body = buildBody(
                looks,
                { age: pick(AGES, n + Math.floor(n / 5)), girth: pick(GIRTHS, n + Math.floor(n / 3)) },
                { detail: n % 10 === 0 ? 1 : 0.4 },
            )
            const { plan, coat, back, tail } = looks
            wrong.push(...faults(body).map((fault) => `${n} ${plan} ${coat} ${back} ${tail}: ${fault}`))
            body.dispose()
        }
        expect(wrong).toEqual([])
    }, 120_000)

    it('builds every plan from any seed of 32 bits, as the word of a player gives', () => {
        const wrong: string[] = []
        for (const plan of PLANS) {
            for (let n = 1; n <= 12; n++) {
                const seed = Math.imul(n, 0x9e3779b1) >>> 0
                const body = buildBody(completeLooks({ seed, plan }), { age: 0.6, girth: 0 }, { detail: 0.3 })
                wrong.push(...faults(body).map((fault) => `${plan} ${seed}: ${fault}`))
                body.dispose()
            }
        }
        expect(wrong).toEqual([])
    }, 120_000)

    it('puts something odd on the head of any of them, and stars on any coat', () => {
        const wrong: string[] = []
        const odds = Object.values(KEEPSAKES).filter((odd) => odd !== 'none')
        for (const [n, plan] of PLANS.entries()) {
            for (const odd of [pick(odds, n), pick(odds, n + 5)]) {
                const looks = completeLooks({ seed: n + 1, plan, odd, rare: 'starry' })
                const body = buildBody(looks, { age: 0.6, girth: 0 })
                wrong.push(...faults(body).map((fault) => `${plan} ${odd}: ${fault}`))
                body.dispose()
            }
        }
        expect(wrong).toEqual([])
    }, 60_000)

    it('wears its hat before it has moved at all', () => {
        const body = buildBody(completeLooks({ seed: 3, plan: 'tumble', odd: 'cap' }), { age: 0.6, girth: 0 })
        expect(body.group.getObjectByName('perch')?.scale.x).toBe(1)
        body.dispose()
    })

    it('stays light, however big and round a word makes it', () => {
        const wrong: string[] = []
        for (const plan of ['loom', 'trundle'] as const) {
            for (const seed of [2, 5, 7, 8]) {
                const big = { size: 1.3, round: 1, bulk: 1, length: 1, head: 1, legs: 1, belly: 1 }
                const body = buildBody(completeLooks({ seed, plan, shape: big, coat: 'shaggy' }), { age: 1, girth: 1 })
                wrong.push(...faults(body).map((fault) => `${plan} ${seed}: ${fault}`))
                body.dispose()
            }
        }
        expect(wrong).toEqual([])
    }, 60_000)

    it('makes every hat with its outside on the outside, whichever way it leans', () => {
        const wrong: string[] = []
        for (let seed = 1; seed <= 8; seed++) {
            const bare = volume(seed, 'none')
            for (const odd of ['cap', 'lid', 'chimney', 'bell'] as const) {
                if (!(volume(seed, odd) > bare)) {
                    wrong.push(`${odd} ${seed}`)
                }
            }
        }
        expect(wrong).toEqual([])
    }, 60_000)

    it('builds a person in clothes without a fault', () => {
        for (const detail of [1, 0.4]) {
            const looks = completeLooks({ seed: 5, plan: 'folk', coat: 'slick', mouth: 'lips', dress: DRESS })
            const body = buildBody(looks, { age: 0.6, girth: 0 }, { detail })
            expect(faults(body)).toEqual([])
            body.dispose()
        }
        // Clothes and a person belong together.
        expect(() => completeLooks({ seed: 5, plan: 'folk' })).toThrow('wears')
        expect(() => completeLooks({ seed: 5, plan: 'lump', dress: DRESS })).toThrow('wears')
    })

    it('is the same every time from the same looks', () => {
        const [a, b] = [mixed(12), mixed(12)].map((looks) => buildBody(looks, { age: 0.5, girth: 0.2 }))
        expect(shape(a)).toEqual(shape(b))
    })

    it('changes with the seed alone', () => {
        const [a, b] = [1, 2].map((seed) =>
            buildBody(completeLooks({ ...mixed(8), seed }), { age: 0.5, girth: 0 }, { detail: 0.5 }),
        )
        expect(shape(a)).not.toEqual(shape(b))
    })

    it('costs less in a crowd', () => {
        const [full, half] = [1, 0.5].map((detail) => {
            const body = buildBody(mixed(3), { age: 0.5, girth: 0 }, { detail })
            return meshes(body).reduce((sum, m) => sum + triangles(m.geometry), 0)
        })
        expect(half).toBeLessThan((full ?? 0) * 0.7)
    })

    it('gives an animator the limbs each plan stands on', () => {
        const feet: Record<PlanId, number> = {
            trundle: 4,
            stilt: 2,
            dawdle: 6,
            gawp: 4,
            skulk: 4,
            drift: 0,
            lump: 2,
            folk: 2,
            tumble: 2,
            inch: 0,
            flutter: 2,
            lodge: 0,
            sprout: 2,
            loom: 4,
            spindle: 6,
            simmer: 3,
            toll: 0,
        }
        for (const plan of [...PLANS, 'folk'] as const) {
            const worn = plan === 'folk' ? { dress: DRESS } : {}
            const body = buildBody(completeLooks({ seed: 5, plan, ...worn }), { age: 0.5, girth: 0 }, { detail: 0.5 })
            const standing = body.limbs.filter((limb) => limb.kind === 'leg')
            expect([plan, standing.length]).toEqual([plan, feet[plan]])
            for (const limb of body.limbs) {
                expect(limb.upperM + limb.lowerM).toBeGreaterThan(0.05)
            }
        }
    }, 60_000)

    it('keeps the hands of a lump clear of its hips and belly', () => {
        for (const [seed, girth] of [
            [5, 0],
            [11, 1],
            [23, -1],
        ] as const) {
            const body = buildBody(completeLooks({ seed, plan: 'lump' }), { age: 0.6, girth }, { detail: 0.5 })
            const skin = pick(meshes(body), 0)
            const names = skin.skeleton.bones.map((bone) => bone.name)
            const bone = skin.geometry.getAttribute('skinIndex')
            const share = skin.geometry.getAttribute('skinWeight')
            const total = (i: number, of: RegExp): number =>
                [0, 1, 2, 3].reduce(
                    (sum, k) => sum + (of.test(names[bone.getComponent(i, k)] ?? '') ? share.getComponent(i, k) : 0),
                    0,
                )
            let shared = 0
            for (let i = 0; i < bone.count; i++) {
                const both = Math.min(total(i, /^arm-.*-(lower|foot)$/u), total(i, /^(leg-|pelvis)/u))
                shared = Math.max(shared, both)
            }
            // Above the elbow a trace of both is right. A hand that is stuck to a hip shares about half.
            expect(shared).toBeLessThan(0.1)
        }
    })

    it('puts the jaw and both lids where the face says', () => {
        const body = buildBody(mixed(9), { age: 0.5, girth: 0 }, { detail: 0.5 })
        const rest = body.jaw.quaternion.clone()
        body.face.jaw = 1
        body.face.apply()
        expect(body.jaw.quaternion.angleTo(rest)).toBeGreaterThan(0.3)
        body.face.jaw = 0
        body.face.apply()
        expect(body.jaw.quaternion.angleTo(rest)).toBeLessThan(0.05)
    })
})

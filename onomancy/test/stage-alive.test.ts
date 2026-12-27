import { SkinnedMesh, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import type { CreatureOptions, Lively } from '@stage/creature/creature.ts'
import { createCreature } from '@stage/creature/creature.ts'
import { PLAN } from '@stage/creature/plans.ts'
import type { ActionId } from '@stage/creature/types.ts'
import type { PlanId } from '@stage/looks/looks.ts'
import { PLANS, completeLooks } from '@stage/looks/looks.ts'

const ACTIONS: readonly ActionId[] = [
    'greet',
    'eat',
    'refuse',
    'nap',
    'wake',
    'shake',
    'sniff',
    'dig',
    'play',
    'dance',
    'sulk',
    'startle',
    'nuzzle',
    'yawn',
    'scratch',
    'proud',
    'cower',
    'haul',
    'leap',
    'ponder',
    'balance',
    'brace',
    'rush',
    'slam',
    'trick',
    'guard',
    'dodge',
    'taunt',
    'hit',
    'fall',
    'win',
]
const FRAME_S = 1 / 60
/** Those that go without steps: they float, roll, or creep. */
const FOOTLESS: ReadonlySet<PlanId> = new Set(['drift', 'tumble', 'inch', 'flutter', 'lodge', 'toll'])
/** With these there are moments when no foot carries the body. */
const SLIDES: ReadonlySet<PlanId> = new Set([...FOOTLESS, 'lump', 'stilt'])

const make = (plan: PlanId, options: CreatureOptions = {}): Lively =>
    createCreature(completeLooks({ seed: 11, plan }), { age: 0.6, girth: 0 }, { detail: 0.3, ...options })

const live = (creature: Lively, seconds: number, each?: () => void): void => {
    for (let t = 0; t < seconds; t += FRAME_S) {
        creature.update(FRAME_S)
        each?.()
    }
}

/** The bones whose jumps an eye would catch. */
const spots = (creature: Lively): Vector3[] => {
    const { body } = creature
    return [body.pelvis, body.chest, body.head, body.jaw, ...body.limbs.map((limb) => limb.foot)].map((bone) =>
        new Vector3().setFromMatrixPosition(bone.matrixWorld),
    )
}

const skinOf = (creature: Lively): SkinnedMesh => {
    const skin = creature.body.group.children.find((child): child is SkinnedMesh => child instanceof SkinnedMesh)
    if (!skin) {
        throw new Error('it has no skin')
    }
    return skin
}

/** Points of its skin, in the world: some of all of them, or all that one bone holds. */
const points = (creature: Lively, bone?: number): Vector3[] => {
    creature.root.updateMatrixWorld(true)
    const skin = skinOf(creature)
    const at = skin.geometry.getAttribute('position')
    const held = skin.geometry.getAttribute('skinIndex')
    const out: Vector3[] = []
    for (let i = 0; i < at.count; i += bone === undefined ? 11 : 1) {
        if (bone === undefined || held.getX(i) === bone) {
            const point = new Vector3(at.getX(i), at.getY(i), at.getZ(i))
            out.push(skin.applyBoneTransform(i, point).applyMatrix4(skin.matrixWorld))
        }
    }
    return out
}

/** Points of everything on it that is not its skin, in the world: a bell, a house, hair. */
const worn = (creature: Lively): Vector3[] => {
    creature.root.updateMatrixWorld(true)
    const skin = skinOf(creature)
    return creature.body.group.children
        .filter((child): child is SkinnedMesh => child instanceof SkinnedMesh && child !== skin)
        .flatMap((mesh) => {
            const at = mesh.geometry.getAttribute('position')
            return Array.from({ length: Math.floor(at.count / 7) }, (_, i) => {
                const point = new Vector3(at.getX(i * 7), at.getY(i * 7), at.getZ(i * 7))
                return mesh.applyBoneTransform(i * 7, point).applyMatrix4(mesh.matrixWorld)
            })
        })
}

describe('a living creature', () => {
    it('plays every action on every plan without a jump, a hole in the ground, or a bad number', () => {
        const wrong: string[] = []
        for (const plan of PLANS) {
            const creature = make(plan)
            // One that digs goes as deep as it is tall, and only that one.
            const deepM = (PLAN[plan].manner.tuck?.sink ?? 0) * creature.body.size.crown.y
            live(creature, 0.5)
            for (const action of ACTIONS) {
                const lengthS = creature.act(action)
                if (!(lengthS >= 0.8 && lengthS <= 4.8)) {
                    wrong.push(`${plan} ${action} takes ${lengthS} s`)
                }
                let was = spots(creature)
                let fastest = 0
                let lowest = 1
                live(creature, lengthS + 0.05, () => {
                    const now = spots(creature)
                    for (const [i, at] of now.entries()) {
                        const before = was[i]
                        fastest = Math.max(fastest, before ? at.distanceTo(before) / FRAME_S : 0)
                        lowest = Math.min(lowest, at.y)
                    }
                    was = now
                })
                if (!(fastest < 22)) {
                    wrong.push(`${plan} ${action} moves at ${fastest.toFixed(1)} m/s`)
                }
                if (!(lowest > -0.06 - deepM)) {
                    wrong.push(`${plan} ${action} goes ${lowest.toFixed(2)} m down`)
                }
                if (creature.acting !== null) {
                    wrong.push(`${plan} ${action} does not end`)
                }
            }
            creature.dispose()
        }
        expect(wrong).toEqual([])
    }, 60_000)

    it('lies on the ground, and not in it, with all that it wears', () => {
        const wrong: string[] = []
        for (const plan of PLANS.filter((id) => (PLAN[id].manner.tuck?.sink ?? 0) === 0)) {
            const creature = make(plan)
            live(creature, 0.5)
            for (const action of ['fall', 'nap'] as const) {
                live(creature, creature.act(action) - 0.1)
                const lowest = Math.min(...worn(creature).map((at) => at.y))
                if (!(lowest > -0.25)) {
                    wrong.push(`${plan} ${action} lies ${lowest.toFixed(2)} m down`)
                }
                live(creature, 1)
            }
            creature.dispose()
        }
        expect(wrong).toEqual([])
    }, 60_000)

    it('lies down when it falls, and does not hang in the air', () => {
        const high: string[] = []
        for (const plan of PLANS) {
            for (const seed of [2, 9]) {
                const creature = createCreature(completeLooks({ seed, plan }), { age: 0.6, girth: 0 }, { detail: 0.3 })
                live(creature, 0.3)
                live(creature, creature.act('fall') - 0.1)
                const { body } = creature
                const { bones } = skinOf(creature).skeleton
                const trunk = [body.pelvis, ...body.spine, body.chest, body.head]
                const lowest = Math.min(
                    ...trunk.flatMap((bone) => points(creature, bones.indexOf(bone)).map((at) => at.y)),
                )
                if (lowest > 0.2) {
                    high.push(`${plan} ${seed} is ${lowest.toFixed(2)} m up`)
                }
                creature.dispose()
            }
        }
        expect(high).toEqual([])
    }, 60_000)

    it('folds its legs under it, and puts no foot through the ground', () => {
        const deep: string[] = []
        // One word for each way that a Stiltskein stands, and one Bedlurk.
        const looks = [2, 1, 15, 5].map((seed) => completeLooks({ seed, plan: 'spindle' }))
        for (const [n, look] of [...looks, completeLooks({ seed: 2, plan: 'loom' })].entries()) {
            const creature = createCreature(look, { age: 0.6, girth: 0 }, { detail: 0.2 })
            for (const action of ['nap', 'plonk', 'dance'] as const) {
                let lowest = 1
                live(creature, creature.act(action), () => {
                    lowest = Math.min(
                        lowest,
                        ...spots(creature)
                            .slice(4)
                            .map((at) => at.y),
                    )
                })
                if (lowest < -0.05) {
                    deep.push(`${n} ${action} ${lowest.toFixed(2)} m`)
                }
            }
            creature.dispose()
        }
        expect(deep).toEqual([])
    }, 60_000)

    it('keeps the sock of a Bedlurk out of the ground, whatever its horns are', () => {
        const wrong: string[] = []
        // One word for each kind of horns.
        for (const seed of [1, 4, 6, 9]) {
            for (const age of [0, 0.6]) {
                const creature = createCreature(
                    completeLooks({ seed, plan: 'loom' }),
                    { age, girth: 0 },
                    { detail: 0.3 },
                )
                const chain = skinOf(creature).skeleton.bones.filter((bone) => bone.name.startsWith('skirt-'))
                for (const action of ['nap', 'eat', 'greet', 'slam'] as const) {
                    let lowest = 1
                    live(creature, creature.act(action), () => {
                        lowest = Math.min(lowest, ...chain.map((bone) => bone.getWorldPosition(new Vector3()).y))
                    })
                    if (lowest < 0.01) {
                        wrong.push(`${seed} at ${age}, ${action}: ${lowest.toFixed(2)} m`)
                    }
                }
                creature.dispose()
            }
        }
        expect(wrong).toEqual([])
    }, 60_000)

    it('rolls over nothing that it wears on its head', () => {
        const looks = completeLooks({ seed: 11, plan: 'tumble', odd: 'chimney' })
        const creature = createCreature(looks, { age: 0.6, girth: 0 }, { detail: 0.3 })
        live(creature, 0.1)
        creature.walkTo(2, 6)
        let lowest = 1
        let frame = 0
        live(creature, 5, () => {
            if (frame++ % 4 === 0) {
                lowest = Math.min(lowest, ...worn(creature).map((at) => at.y))
            }
        })
        creature.dispose()
        expect(lowest).toBeGreaterThan(-0.12)
    }, 60_000)

    it('keeps a foot that slides on the ground, and never in it', () => {
        const deep: string[] = []
        for (const plan of PLANS.filter((id) => PLAN[id].manner.gait === 'slide')) {
            const creature = make(plan)
            for (const action of ACTIONS) {
                let lowest = 1
                let frame = 0
                live(creature, creature.act(action), () => {
                    if (frame++ % 5 === 0) {
                        lowest = Math.min(lowest, ...points(creature).map((point) => point.y))
                    }
                })
                if (lowest < -0.08) {
                    deep.push(`${plan} ${action} ${lowest.toFixed(2)} m`)
                }
            }
            creature.dispose()
        }
        expect(deep).toEqual([])
    }, 60_000)

    it('shuts the door of the cottage when it goes in, and opens it again', () => {
        const creature = make('lodge')
        const index = skinOf(creature).skeleton.bones.findIndex((bone) => bone.name === 'door')
        expect(index).toBeGreaterThan(0)
        /** How far the middle of the door is from the middle of the doorway, to the side. */
        const aside = (): number => {
            const held = points(creature, index)
            expect(held.length).toBeGreaterThan(4)
            return Math.abs(held.reduce((sum, spot) => sum + spot.x, 0) / held.length)
        }
        live(creature, 0.5)
        const open = aside()
        live(creature, creature.act('guard') * 0.4)
        const shut = aside()
        live(creature, 3)
        expect(shut).toBeLessThan(open * 0.4)
        expect(Math.abs(aside() - open)).toBeLessThan(0.05)
    })

    it('walks to where it is sent and keeps its planted feet still', () => {
        const bad: string[] = []
        for (const plan of PLANS) {
            const creature = make(plan, { heightAt: (x, z) => 0.1 * Math.sin(x + z) })
            const steps: number[] = []
            creature.onStep = (foot) => void steps.push(foot)
            live(creature, 0.1)
            creature.walkTo(1.6, 2.2)
            const slides: number[] = []
            let was = spots(creature).slice(4)
            live(creature, 9, () => {
                const feet = spots(creature).slice(4)
                if (creature.moving && !SLIDES.has(plan)) {
                    // At any moment some foot carries it.
                    slides.push(Math.min(...feet.map((at, i) => at.distanceTo(was[i] ?? at) / FRAME_S)))
                }
                was = feet
            })
            expect([plan, creature.moving]).toEqual([plan, false])
            const { x, z } = creature.root.position
            expect(Math.hypot(x - 1.6, z - 2.2)).toBeLessThan(0.35)
            expect(steps.length > 4).toBe(!FOOTLESS.has(plan))
            if (Math.max(...slides, 0) > 0.6) {
                bad.push(plan)
            }
            creature.dispose()
        }
        expect(bad).toEqual([])
    }, 60_000)

    it('does the same thing every time from the same seeds, and something else from another', () => {
        const [a, b, c] = [1, 1, 2].map((seed) => {
            const creature = make('skulk', { seed })
            live(creature, 12)
            return spots(creature).map((at) => at.toArray())
        })
        expect(a).toEqual(b)
        expect(a).not.toEqual(c)
    })

    it('keeps its feelings, its place and what it carries when its body changes', () => {
        const creature = make('trundle')
        const thing = new Vector3()
        creature.feel({ fear: 1 })
        creature.walkTo(0, 1)
        live(creature, 1.2)
        const before = creature.root.position.clone()
        creature.setBody({ age: 1, girth: 0.6 })
        live(creature, FRAME_S)
        expect(creature.root.position.distanceTo(before)).toBeLessThan(0.05)
        expect(creature.body.face.pupil).toBeLessThan(0.3)
        expect(creature.face.distanceTo(thing)).toBeGreaterThan(0.2)
        creature.dispose()
    })

    it('says something at the right moment of a move', () => {
        const creature = make('lump')
        const heard: string[] = []
        creature.onVoice = (kind) => void heard.push(kind)
        const lengthS = creature.act('eat')
        live(creature, lengthS)
        expect(heard).toEqual(['munch', 'munch', 'munch', 'munch', 'happy'])
        expect(creature.beatS).toBeGreaterThan(0)
        expect(creature.beatS).toBeLessThan(lengthS)
    })
})

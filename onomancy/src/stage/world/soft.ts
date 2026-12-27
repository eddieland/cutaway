import type { Vector3 } from 'three'

import { block, rope } from './kit.ts'
import type { Site } from './kit.ts'
import type { ModelPart } from './model.ts'
import { place, readModel } from './model.ts'
import catUrl from './models/cat.glb?url&inline'
import hammockUrl from './models/hammock.glb?url&inline'
import partnerUrl from './models/partner.glb?url&inline'
import sacksUrl from './models/sacks.glb?url&inline'
import toyUrl from './models/toy.glb?url&inline'
import washingUrl from './models/washing.glb?url&inline'
import type { P3 } from './mold.ts'
import type { TrunkAt } from './plants.ts'
import { SITE, heightAt } from './terrain.ts'

const CORD = '#d9b77c'
const SACKS = {
    jute: '#c79a5e',
    flour: '#ead9b4',
    stripe: '#b8503c',
    grain: '#e8cf94',
    scoop: '#8a5a3a',
} as const
const HAMMOCK = {
    cream: '#f3e2bd',
    coral: '#e0694a',
    teal: '#2f8783',
    mustard: '#e9a93a',
    plum: '#7d4f80',
    cord: CORD,
} as const
const WASHING = {
    wicker: '#d3a159',
    dark: '#9c6a38',
    teal: '#4fa39c',
    linen: '#f3e8d0',
    coral: '#e88f6a',
} as const

const CAT = {
    ginger: '#e08a3c',
    stripe: '#b85f28',
    cream: '#f6e6c8',
    pink: '#e59a94',
    dark: '#4a2c22',
} as const
const TOY = {
    fur: '#b98552',
    belly: '#ecd2a0',
    button: '#3f7fa8',
    dark: '#4a2c22',
    patch: '#c4532d',
} as const
const PARTNER = {
    cover: '#2f8783',
    boots: '#6a412d',
    belt: '#e9a93a',
    hat: '#c9412f',
    face: '#f3e2bd',
    dark: '#3a2430',
    plaster: '#e8a58c',
    patch: '#7d4f80',
    straw: '#e3b45a',
} as const

const models = new Map<string, ModelPart[]>()
function read(url: string): ModelPart[] {
    const model = models.get(url) ?? readModel(url)
    models.set(url, model)
    return model
}

/** Draws `make` at a spot, and lets it follow the slope there, so that no end of it hangs in the air. */
function onGround(site: Site, x: number, z: number, turn: number, make: () => void): void {
    const y = heightAt(x, z)
    const follow = (p: Vector3): void => {
        p.y += heightAt(p.x, p.z) - y
    }
    site.mold.bend(follow, () => site.mold.at(x, y, z, turn, make))
}

/** Feed for the trough: two full sacks, one on the other, and an open one with the scoop in it. */
export function buildSacks(site: Site): void {
    const { x, z, turn } = SITE.sacks
    onGround(site, x, z, turn, () => {
        place(site.mold, read(sacksUrl), SACKS)
        block(site, 0, 0, 0.45, true)
        block(site, 0.68, 0.1, 0.3, true)
    })
}

const HAMMOCK_HIGH_M = 1.12

/** A hammock between two trees, tied with whatever rope there was. */
export function buildHammock(site: Site, trunks: readonly [TrunkAt, TrunkAt]): void {
    const { mold } = site
    const model = read(hammockUrl)
    const knot = model.find(({ name }) => name === 'cloth_knot1')
    if (!knot) {
        throw new Error('hammock: has no knot to tie')
    }
    const from = trunks[0](HAMMOCK_HIGH_M + 0.2)
    const to = trunks[1](HAMMOCK_HIGH_M + 0.2)
    const [x, z] = [(from.at[0] + to.at[0]) / 2, (from.at[2] + to.at[2]) / 2]
    const y = (from.at[1] + to.at[1]) / 2 - 0.2
    const turn = -Math.atan2(to.at[2] - from.at[2], to.at[0] - from.at[0])
    mold.at(x, y, z, turn, () => place(mold, model, HAMMOCK))
    // The model hangs along x, with a knot at each end.
    const reach = Math.max(...knot.points.filter((_, i) => i % 3 === 0)) - 0.05
    const tie = ({ at, radius }: ReturnType<TrunkAt>, side: number): void => {
        rope(mold, [x + Math.cos(turn) * side * reach, y, z - Math.sin(turn) * side * reach], at, 0.02, 0.022, CORD)
        // Round the trunk, three times.
        for (let i = 0; i < 3; i++) {
            const ring = Array.from({ length: 9 }, (_, k): P3 => [
                at[0] + Math.cos((k / 8) * Math.PI * 2) * (radius + 0.015),
                at[1] + (i - 1) * 0.045,
                at[2] + Math.sin((k / 8) * Math.PI * 2) * (radius + 0.015),
            ])
            mold.tube(ring, () => 0.024, CORD, { sides: 5, steps: 10, knob: 0.1, dip: { stuff: 'cloth' } })
        }
    }
    tie(from, -1)
    tie(to, 1)
    site.blocked.push({ x, z, radius: 0.6 })
}

/** Washing that is waiting for a dry day. Call it at the bathhouse's own place. */
export function buildWashing(site: Site): void {
    const { mold } = site
    mold.at(-1.15, 0, 1.75, 0.35, () => {
        place(mold, read(washingUrl), WASHING)
        block(site, 0, 0, 0.42, true)
    })
}

/** The cat has the good chair. Nobody can say when it came. */
export function buildCat(site: Site): void {
    const { x, z, turn } = SITE.armchair
    site.mold.at(x, heightAt(x, z), z, turn, () =>
        site.mold.at(-0.07, 0.555, 0.07, 0.15, () => place(site.mold, read(catUrl), CAT)),
    )
}

/** Something to hold on to in the night. Call it at the barn's own place. */
export function buildToy(site: Site): void {
    site.mold.at(-1.5, 0.15, -0.8, 0.5, () => place(site.mold, read(toyUrl), TOY))
}

/** A partner that never tires: it goes down, and it gets up again. It waits outside the ropes. */
export function buildPartner(site: Site): void {
    const { x, z, turn } = SITE.partner
    onGround(site, x, z, turn, () => {
        place(site.mold, read(partnerUrl), PARTNER)
        block(site, 0, 0, 0.5)
    })
}

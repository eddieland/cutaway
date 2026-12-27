import type { Site } from './kit.ts'
import { block } from './kit.ts'
import type { ModelPart } from './model.ts'
import { place, readModel } from './model.ts'
import url from './models/armchair.glb?url&inline'
import { SITE, heightAt } from './terrain.ts'

const COLORS = {
    cover: '#b5475a',
    worn: '#cf7a7c',
    welt: '#e9c98a',
    button: '#e9c98a',
    foot: '#6a412d',
    brick: '#b9562f',
    wool: '#f3e2bd',
    cream: '#f3e2bd',
    teal: '#2f8783',
    mustard: '#e9a93a',
    rust: '#d8653a',
    plum: '#7d4f80',
} as const

let model: ModelPart[] | null = null

/** Somebody carried it out for one evening, years ago. It has three feet and two bricks. */
export function buildArmchair(site: Site): void {
    model ??= readModel(url)
    const { x, z, turn } = SITE.armchair
    site.mold.at(x, heightAt(x, z), z, turn, () => {
        place(site.mold, model ?? [], COLORS)
        block(site, 0, 0, 0.6)
    })
}

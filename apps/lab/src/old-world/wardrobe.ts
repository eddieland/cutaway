import { figure, pose } from './actors.ts'
import { outfits } from './clothes.ts'
import { outline } from './distance.ts'
import { freight } from './freight.ts'
import { clamp } from './mesh.ts'
import type { renderer } from './renderer.ts'

// Thresholds in apparent height. Both instances share a rig and complementary
// screen samples. No sorting, transparent edges, or per-resident mesh uploads.
export function detailAt(px: number) {
    return clamp((px - 51) / 13) + clamp((px - 175) / 42)
}

export function wardrobe(gpu: ReturnType<typeof renderer>, capacity: number) {
    const suits = outfits.map((_, style) => [
        gpu.upload(outline(style, true), capacity),
        gpu.upload(figure(style), capacity),
        gpu.upload(figure(style, true), capacity),
    ])
    const packs = [1, 2, 3].map((load) => gpu.upload(freight(load), capacity))
    function wear(
        style: number,
        detail: number,
        x: number,
        y: number,
        z: number,
        yaw: number,
        coat: number,
        pants: number,
        skin: number,
        hair: number,
        row: number,
        left: number,
        right: number,
        tool: number,
        seed: number,
        mood: number,
        load = 0,
        propFade = 0,
    ) {
        const outfit = suits[style]
        const hat = style > 3 ? 0 : style
        const level = Math.floor(detail)
        const mix = Math.round((detail - level) * 8)
        const low = outfit?.[level]
        const high = outfit?.[level + 1]
        if (low && mix < 8) {
            pose(low, x, y, z, yaw, coat, pants, skin, hair, row, left, right, hat + 4 * tool, seed, mood, mix)
        }
        if (high && mix > 0) {
            pose(
                high,
                x,
                y,
                z,
                yaw,
                coat,
                pants,
                skin,
                hair,
                row,
                left,
                right,
                hat + 4 * tool,
                seed,
                mood,
                mix === 8 ? 0 : 8 + mix,
            )
        }
        const pack = packs[load - 1]
        if (pack) {
            pose(pack, x, y, z, yaw, coat, pants, skin, hair, row, 0, 0, hat, seed, 0, propFade)
        }
    }
    function draw() {
        for (const outfit of suits) {
            for (const batch of outfit) {
                gpu.draw(batch, 1)
            }
        }
        for (const pack of packs) {
            gpu.draw(pack, 1)
        }
    }
    return { wear, draw }
}

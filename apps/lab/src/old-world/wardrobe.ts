import { figure, pose } from './actors.ts'
import { outfits } from './clothes.ts'
import { outline } from './distance.ts'
import { freight } from './freight.ts'
import { clamp } from './mesh.ts'
import { maxRigs } from './motion.ts'
import type { Batch, renderer } from './renderer.ts'

// Thresholds in apparent height. Both instances share a rig and complementary
// screen samples. No sorting, transparent edges, or per-resident mesh uploads.
export function detailAt(px: number) {
    return clamp((px - 51) / 13) + clamp((px - 175) / 42)
}

export function wardrobe(
    gpu: ReturnType<typeof renderer>,
    capacity: number | readonly { style: number }[],
    playerCoat?: Batch,
) {
    // Residents keep their trade when the population slider moves. Budget each
    // stack once for its own wearers, even when all of them enter the same band.
    const sizes = outfits.map(() => (typeof capacity === 'number' ? capacity : 0))
    if (typeof capacity !== 'number') {
        for (const wearer of capacity) {
            sizes[wearer.style] = (sizes[wearer.style] ?? 0) + 1
        }
    }
    const suits = sizes.map((size, style) => [
        gpu.upload(outline(style, true), size),
        gpu.upload(figure(style), size),
        gpu.upload(figure(style, true), size),
    ])
    const carriers = typeof capacity === 'number' ? capacity : maxRigs
    const packs = [1, 2, 3].map((load) => gpu.upload(freight(load), carriers))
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
        const player = style === 0 && seed === 17 ? playerCoat : undefined
        const low = level === 2 && player ? player : outfit?.[level]
        const high = level === 1 && player ? player : outfit?.[level + 1]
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
        if (playerCoat) {
            gpu.draw(playerCoat, 1)
        }
        for (const pack of packs) {
            gpu.draw(pack, 1)
        }
    }
    return { wear, draw }
}

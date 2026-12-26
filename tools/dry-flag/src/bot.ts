import { createRng } from '@cutaway/core'

import { Beach, BUDGET, SPACING, PERIOD } from '../../../apps/lab/src/dry-flag/tide.ts'

export const plans = ['idle', 'random', 'ditch', 'wall', 'ring', 'pack', 'outer', 'tight', 'channel'] as const
export type Plan = (typeof plans)[number]

// The bots only see the beach and the approaching break. Every point costs the same
// as a tap, with two ticks between taps, including when switching tools.
function curve(beach: Beach, plan: Plan, x: number): void {
    const radius = plan === 'tight' ? 5.03 : 5.45
    const angle = x / radius + beach.aim * 0.016
    // Every third wave, close the back against water curling around the sides.
    if (beach.score % 3 === 2) {
        const a = angle * 0.7 + Math.PI
        beach.dab('heap', radius * Math.sin(a), -radius * Math.cos(a))
    } else if (plan === 'outer' && beach.score > 5 && beach.score % 3 === 1) {
        beach.dab('heap', x, -10)
    } else {
        const pat = plan === 'pack' && beach.score > 3 && beach.score % 3 === 1
        beach.dab(pat ? 'pat' : 'heap', radius * Math.sin(angle), -radius * Math.cos(angle))
    }
}

export function play(seed: number, plan: Plan): number {
    const beach = new Beach(seed)
    const rng = createRng(seed).fork('random strokes')
    for (;;) {
        if (beach.score >= 40) {
            throw new Error('Tide never reached the flag')
        }
        const offset = rng.range(-5, 5)
        const distance = rng.range(6, 14)
        const slant = rng.range(-0.84, 0.84)
        for (let t = 0; t < PERIOD; t++) {
            if (t === 0 && beach.gift && ['ring', 'pack', 'outer', 'tight'].includes(plan)) {
                beach.dab('gift', beach.aim * (plan === 'ring' ? 0.55 : 0.52), -6)
            }
            if (t >= 2 && t <= BUDGET * 2 && t % 2 === 0) {
                const j = t / 2 - 1
                const x = (j - (BUDGET - 1) / 2) * SPACING
                switch (plan) {
                    case 'idle': {
                        break
                    }
                    case 'random': {
                        beach.dab('dig', offset + x * Math.cos(slant), -distance + x * Math.sin(slant))
                        break
                    }
                    case 'ditch': {
                        beach.dab('dig', x, -9)
                        break
                    }
                    case 'channel': {
                        // A slanted outlet from the beach center, draining toward one flank.
                        const side = beach.aim > 0 ? 1 : -1
                        beach.dab('dig', side * (x * 0.9 + 3), -10 - x * 0.42)
                        break
                    }
                    case 'wall': {
                        beach.dab('heap', x, -7)
                        break
                    }
                    case 'ring': {
                        const angle = (x + 12 * (beach.score % 2)) / 6
                        beach.dab('heap', 6 * Math.sin(angle), -6 * Math.cos(angle))
                        break
                    }
                    case 'pack':
                    case 'outer':
                    case 'tight': {
                        curve(beach, plan, x)
                        break
                    }
                }
            }
            beach.step()
            if (beach.lost) {
                return beach.score
            }
        }
    }
}

if (import.meta.main) {
    const rows = Array.from({ length: 50 }, (_, i) => plans.map((plan) => play(i + 1, plan)))
    console.table(
        rows.map(([idle, random, ditch, wall, ring, pack, outer, tight, channel], i) => ({
            seed: i + 1,
            idle,
            random,
            ditch,
            wall,
            ring,
            pack,
            outer,
            tight,
            channel,
        })),
    )
    console.table(
        plans.map((plan, j) => {
            const scores = rows.map((row) => row[j] ?? 0)
            return {
                plan,
                mean: scores.reduce((s, x) => s + x, 0) / rows.length,
                min: Math.min(...scores),
                max: Math.max(...scores),
                wins: rows.filter((row) => row[j] === Math.max(...row)).length,
            }
        }),
    )
}

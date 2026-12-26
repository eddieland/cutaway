// Keep the original bouts for the boat counterfactual, hostile player and yard controls.
import { bout, rivals, styles, timer } from '../combat/bout.ts'
import type { Build, Rival, Style } from '../combat/bout.ts'
import { dice } from '../mesh.ts'

const yard: Rival[] = ['mudPie', 'MrsKnife', 'SirSock', 'teaTax', 'oldMoss', 'Kiln ram']
const encounters = { field: ['Kiln ram'], yard, rival: yard.slice(1, 5) } satisfies Record<string, Rival[]>
export const profiles: Build[] = ['Pure', 'Half', 'Round']

function sample(build: Build, style: Style, rival: Rival, seed: number) {
    const game = bout(style, build, rival, seed)
    const { left, right } = game
    while (left.hp && right.hp && game.beat < 120) {
        game.step(timer(left, right, game.beat), rivals[rival].smart ? timer(right, left, game.beat) : 'wait')
    }
    return {
        win: Number(left.hp > 0 && !right.hp),
        beats: game.beat,
        roll: 2 - left.food,
        cut: left.used.Blade,
        shaft: left.used.Bow,
        chip: left.used.Spark,
    }
}
export type Load = ReturnType<typeof sample>
export const loads = new Map<string, Load[]>()
for (const [place, foes] of Object.entries(encounters)) {
    for (const build of profiles) {
        for (const style of styles) {
            const random = dice(68543)
            const rows = Array.from({ length: 6000 }, (_, i) =>
                sample(build, style, foes[i % foes.length] ?? 'Kiln ram', Math.floor(random() * 2 ** 32)),
            )
            loads.set(place + build + style, rows)
        }
    }
}

// 5157aeb, hunt.test.ts. Same dice(7962) for each hunt, same 9,000 timed trials.
// Group i % 9 in order Pure, Half, Round, each Blade, Bow, Spark. Each row totals
// wins, rolls eaten, attempts with the starting weapon and beats across 1,000 trials.
// Dividing the summed columns by 9,000 recovers the dated COMBAT.md table.
const hunts = {
    'Malt rook': [
        [1000, 153, 3775, 7216],
        [1000, 143, 3503, 7124],
        [1000, 129, 3018, 6398],
        [1000, 275, 4222, 8941],
        [1000, 529, 3786, 9673],
        [1000, 354, 3258, 8867],
        [1000, 764, 4782, 14110],
        [1000, 904, 4154, 15520],
        [1000, 819, 3633, 15984],
    ],
    'Kiln ram': [
        [931, 1744, 11117, 30672],
        [957, 1416, 6968, 22253],
        [892, 1526, 5906, 22810],
        [783, 1895, 12128, 35279],
        [897, 1748, 7658, 26640],
        [807, 1812, 6407, 27257],
        [769, 1884, 13305, 41030],
        [778, 1865, 8447, 34163],
        [760, 1820, 7085, 34589],
    ],
    'Fen latch': [
        [801, 1899, 8479, 20590],
        [571, 1687, 6433, 18587],
        [573, 1591, 5585, 17688],
        [245, 1922, 9936, 28612],
        [163, 1984, 7195, 25252],
        [272, 1885, 5868, 24042],
        [77, 1997, 10121, 32682],
        [138, 1997, 6837, 27901],
        [70, 1999, 5647, 28101],
    ],
    'Prize bout': [
        [521, 549, 6927, 20069],
        [904, 575, 4527, 14898],
        [861, 344, 3920, 15648],
        [370, 662, 7299, 21253],
        [844, 765, 4805, 16202],
        [813, 459, 4055, 16670],
        [219, 632, 7691, 23227],
        [637, 950, 4786, 18909],
        [666, 648, 4117, 18948],
    ],
} as const

export type Hunt = keyof typeof hunts
export const sites: Hunt[] = ['Malt rook', 'Fen latch', 'Prize bout', 'Kiln ram', 'Kiln ram']

// Preserve the exact per-build totals. Distribute fractional units evenly and
// permute each column separately, since the table loses within-bout correlations.
function portion(total: number, i: number) {
    return Math.floor(((i + 1) * total) / 1000) - Math.floor((i * total) / 1000)
}
for (const [name, entries] of Object.entries(hunts)) {
    for (const [id, [wins, food, attempts, beats]] of entries.entries()) {
        const build = profiles[Math.floor(id / 3)] ?? 'Pure'
        const style = styles[id % 3] ?? 'Blade'
        const rows = Array.from({ length: 1000 }, (_, i) => {
            const n = portion(attempts, (i * 157) % 1000)
            return {
                win: Number(i < wins),
                roll: portion(food, (i * 383) % 1000),
                beats: portion(beats, i),
                cut: style === 'Blade' ? n : 0,
                shaft: style === 'Bow' ? n : 0,
                chip: style === 'Spark' ? n : 0,
            }
        })
        loads.set(name + build + style, rows)
    }
}

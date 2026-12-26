// Change the encounter sample here. The market consumes complete player-side ledgers so a
// miss still costs a shaft, a switch wears the right weapon and a double fall keeps its bill.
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

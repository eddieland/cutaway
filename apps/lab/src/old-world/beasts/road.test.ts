import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Order, Style } from '../combat/bout.ts'
import { styles } from '../combat/bout.ts'
import { dice } from '../mesh.ts'
import { contest, gate, kits } from './road.ts'
import type { Contest, Kit } from './road.ts'

function choose(g: Contest, policy: number): Order {
    const a = g.left
    const due = g.right.due === g.tick + 1
    if (policy === 3 && due && g.move === 'pound' && a.tile > 0) {
        return 'back'
    }
    if (policy === 3 && a.tile < 3 && g.right.tile > 3) {
        return 'close'
    }
    const fixed = (g.tick + 1) % 4 === 0
    if (a.bells && !a.muted && (policy === 1 ? fixed : policy >= 2 && due && g.bell && !g.caught)) {
        return 'answer'
    }
    if (policy > 0 && a.charge === 3 && !a.armed) {
        return 'flare'
    }
    if (a.food && a.hp <= a.max - 8) {
        return 'eat'
    }
    return 'wait'
}
function duel(kit: Kit, style: Style, policy: number, seed: number) {
    const g = contest(gate, kit, style, seed)
    while (g.tick < 120 && g.left.hp && g.right.hp) {
        g.step(choose(g, policy))
    }
    return Number(g.left.hp > 0 && g.right.hp === 0)
}
test('North gate, paired dice across policies and gear', () => {
    for (const kit of kits) {
        const win = []
        for (let policy = 0; policy < 4; policy++) {
            const random = dice(631)
            let n = 0
            for (let i = 0; i < 6000; i++) {
                n += duel(kit, styles[i % 3] ?? 'Blade', policy, Math.floor(random() * 2 ** 32))
            }
            win.push(n)
        }
        console.log(kit.name, win)
        const [click = 0, fixed = 0, read = 0, moved = 0] = win
        assert.ok(kit.level === 40 ? click > 0 : click === 0, kit.name)
        assert.ok(click <= fixed && fixed < read && read < moved, kit.name)
        if (kit === kits[0]) {
            assert.ok(moved > 600 && moved < 3000)
        }
    }
})

import { createRng } from '@cutaway/core'

import { endBeat, section } from './clock.ts'
import type { Call, Order } from './clock.ts'

const turns = section / 8

/** The state at a call, including the result of the preceding answer. */
export interface Battle {
    seed: number
    turn: number
    stage: number
    hp: number
    foe: number
    maxFoe: number
    boss: boolean
    gap: number
    wind: number
    danger: boolean
    combo: number
    frenzy: boolean
    score: number
    kills: number
    crowns: number
    cleared: boolean
    done: boolean
    damage: number
    hurt: number
    heal: number
    steps: number
    result: string
}

function encounter(stage: number, boss: boolean) {
    const foe = boss ? 216 + 23 * stage : 68 + 12 * stage
    return { stage, boss, foe, maxFoe: foe, gap: boss ? 3 : 4, cleared: false }
}

export function start(seed: number): Battle {
    return {
        ...encounter(0, false),
        seed,
        turn: 0,
        hp: 100,
        wind: 0,
        danger: false,
        combo: 0,
        frenzy: false,
        score: 0,
        kills: 0,
        crowns: 0,
        done: false,
        damage: 0,
        hurt: 0,
        heal: 0,
        steps: 0,
        result: '',
    }
}

/** A hint made only from things a player can already see or hear. */
export function suggest(s: Battle): Order {
    if (s.danger) {
        return 'Guard'
    }
    if (s.cleared && s.wind < 0) {
        return 'Bloom'
    }
    if (s.hp <= 36 || (s.hp <= 70 && (s.wind < 0 || s.cleared))) {
        return 'Bloom'
    }
    return s.gap > 0 || s.cleared ? 'March' : 'Strike'
}

function action(s: Battle, call: Call, power: number): string {
    switch (call.order) {
        case 'Miss': {
            return 'Oops!'
        }
        case 'March': {
            const stride = s.wind > 0 ? 2 : 1
            s.steps = s.cleared ? stride : Math.min(s.gap, stride)
            s.gap -= s.cleared ? 0 : s.steps
            if (s.cleared) {
                return 'Parade!'
            }
            return s.steps === 0 ? 'Blocked!' : s.steps === 2 ? 'Gust!' : 'March!'
        }
        case 'Strike': {
            if (s.gap || s.cleared) {
                return 'Too far!'
            }
            if (s.danger) {
                return 'Deflected!'
            }
            s.damage = Math.min(s.foe, Math.round((22 + s.wind * 7) * power))
            return s.wind > 0 ? 'Smash!' : s.wind < 0 ? 'Glance!' : 'Strike!'
        }
        case 'Guard': {
            if (!s.danger) {
                return 'No blow!'
            }
            s.damage = Math.min(s.foe, Math.round(28 * power))
            return 'Counter!'
        }
        case 'Bloom': {
            s.heal = Math.min(100 - s.hp, Math.round((s.wind < 0 ? 32 : 18) * power))
            // The wind brings seeds back after the giant falls. Even at full HP the chorus can gather them.
            if (s.cleared && s.wind < 0) {
                s.score += 100
                return 'Harvest!'
            }
            return s.heal ? 'Bloom!' : 'Full!'
        }
    }
}

// Each three-turn phrase contains one possible blow, never two in a row. No rerolling
// the weather by choosing another order. Lookahead can resolve a call without changing the live state.
function forecast(s: Battle): void {
    const rng = createRng(s.seed).fork(String(Math.floor(s.turn / 3)))
    s.danger = !s.done && !s.cleared && !s.gap && s.turn % 3 === 1 + rng.int(2)
    const shift = rng.fork('gust').int(3)
    s.wind = s.turn < 4 ? 0 : ((s.turn + shift) % 3) - 1
}

export function resolve(before: Battle, call: Call): Battle {
    if (before.done) {
        return before
    }
    const combo = call.quality >= 0.68 ? before.combo + 1 : 0
    const frenzy = combo >= 3
    const power = (0.8 + 0.2 * call.quality) * (frenzy ? 1.15 : 1)
    const s = { ...before, turn: before.turn + 1, combo, frenzy, damage: 0, hurt: 0, heal: 0, steps: 0 }
    s.result = action(s, call, power)
    s.foe -= s.damage
    if (before.danger && call.order !== 'Guard') {
        s.hurt = s.boss ? 24 : 16
    } else if (before.turn >= 4 && call.order === 'Miss') {
        s.hurt = 4
    }
    s.hurt = Math.min(s.hurt, before.hp + s.heal)
    s.hp += s.heal - s.hurt
    s.score += 4 * s.damage + 40 * s.steps
    if (!s.foe && !s.cleared) {
        s.kills++
        s.score += s.boss ? 900 : 300
        if (s.boss) {
            s.crowns++
            s.cleared = true
        }
    }

    s.done = s.turn === endBeat / 8 || s.hp === 0
    if (!s.done) {
        // Keep the music moving even for a struggling drummer. The sentry retreats
        // halfway through the song and the giant always gets a chance to sing.
        if (s.turn % turns === 0) {
            Object.assign(s, encounter(s.stage + 1, false))
        } else if (!s.boss && (!s.foe || s.turn % turns === turns / 2)) {
            Object.assign(s, encounter(s.stage, true))
        }
    }
    forecast(s)
    return s
}

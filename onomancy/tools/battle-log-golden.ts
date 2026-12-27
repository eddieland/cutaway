/**
 * Regenerates `test/fixtures/battle-log-golden.json`: one battle, told.
 *
 * The combatants are hand-fixed rather than replayed from a keyword, so a
 * training or shrine tuning change cannot move the fixture: it moves only
 * when combat does, which is what "a readable diff of combat changes" asks
 * for. They are chosen so the log exercises every beat and every outcome at
 * least once -- a tired challenger, a ward raised and blocked, a counter, a
 * glancing hit on a guard wall, a clean hit, and a miss -- and the golden
 * test asserts that coverage as well, so a later edit cannot quietly narrow
 * what the fixture guards.
 *
 * Regenerate it only in a commit that changes battle resolution, the
 * technique content the fixture names, or a `battle.*` tuning key, and that
 * says in its message that it moves the golden log.
 *
 * `pnpm tsx tools/battle-log-golden.ts`
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Content, StatId, TechniqueClass } from '@content/schema/index.ts'
import { STAT_IDS } from '@content/schema/index.ts'
import { loadContent } from '@content/validate.ts'
import type { BattleEvent, Combatant, Stats } from '@sim/index.ts'
import { narrateBattle } from '@sim/index.ts'
import { seedRng } from '@sim/rng.ts'

interface Corner {
    readonly name: string
    readonly stats: Stats
    readonly fatigue: number
    readonly techniques: readonly string[]
    readonly stance: TechniqueClass
}

function block(values: Partial<Record<StatId, number>>): Stats {
    const stats: Record<StatId, number> = { might: 0, guard: 0, pace: 0, wit: 0, grit: 0, poise: 0 }
    for (const stat of STAT_IDS) {
        stats[stat] = values[stat] ?? 0
    }
    return stats
}

/**
 * A tired rammer against a patient wall, chosen so that every beat and every
 * outcome happens and so that a change to either side of combat moves the
 * log.
 *
 * The challenger arrived past the ring's fatigue threshold, so the log opens
 * with a `fatigue` beat, and its worn might sits where `ram`'s `power` is the
 * difference between one damage figure and the next: change that field and
 * the fixture moves. It fights in `strike`, so `ram` is every action.
 *
 * The wall fights in `ward`, so it braces and swings by turns: the
 * challenger's blow lands `clean` when the wall is open and `blocked` when it
 * is not, and `stone-wall` answers the blocked one. Its own might is nothing
 * against the challenger's guard, so its blows `glance`. Neither side hits
 * every time, which is where `evaded` comes from.
 */
const CHALLENGER: Corner = {
    name: 'tired rammer',
    stats: block({ might: 72, guard: 90, pace: 90, wit: 40, grit: 140, poise: 40 }),
    fatigue: 60,
    techniques: ['plain-blow', 'ram'],
    stance: 'strike',
}

const OPPONENT: Corner = {
    name: 'patient wall',
    stats: block({ might: 30, guard: 50, pace: 30, wit: 40, grit: 60, poise: 40 }),
    fatigue: 0,
    techniques: ['plain-blow', 'stone-wall'],
    stance: 'ward',
}

/**
 * Fixed with the combatants. The battle it produces shows every beat and
 * every outcome -- the generator refuses to write a fixture that does not --
 * and it is one whose draws sit close enough to the hit chances that a
 * nudge to `battle.hit.base` moves it.
 */
const SEED = 16

function combatant(corner: Corner, content: Content): Combatant {
    return {
        stats: corner.stats,
        fatigue: corner.fatigue,
        techniques: corner.techniques.map((id) => {
            const technique = content.techniques.find((candidate) => candidate.id === id)
            if (technique === undefined) {
                throw new Error(`battle-log-golden: content has no technique '${id}'`)
            }
            return technique
        }),
        stance: corner.stance,
    }
}

/** One event per line, so a diff of the fixture is a diff of the battle. */
function render(events: readonly BattleEvent[]): string {
    return events.map((event) => `      ${JSON.stringify(event)}`).join(',\n')
}

function main(): void {
    const content = loadContent()
    const told = narrateBattle(
        combatant(CHALLENGER, content),
        combatant(OPPONENT, content),
        content.tuning,
        seedRng(SEED),
    )

    const beats = new Set(told.log.events.map((event) => event.beat))
    const outcomes = new Set(told.log.events.flatMap((event) => ('outcome' in event ? [event.outcome] : [])))
    const wanted = ['wind_up', 'impact', 'reaction', 'fatigue']
    const wantedOutcomes = ['clean', 'glancing', 'blocked', 'evaded', 'staggered', 'held', 'countered']
    const missing = [
        ...wanted.filter((beat) => !beats.has(beat as BattleEvent['beat'])),
        ...wantedOutcomes.filter((outcome) => !outcomes.has(outcome as never)),
    ]
    if (missing.length > 0) {
        throw new Error(`battle-log-golden: the chosen battle never shows ${missing.join(', ')}`)
    }

    const head = JSON.stringify(
        {
            tuningVersion: content.tuning.version,
            seed: SEED,
            challenger: CHALLENGER,
            opponent: OPPONENT,
        },
        null,
        2,
    ).slice(1, -1)

    const document = `{${head},
  "log": {
    "version": ${String(told.log.version)},
    "winner": ${JSON.stringify(told.log.winner)},
    "events": [
${render(told.log.events)}
    ]
  }
}
`

    const path = join('test', 'fixtures', 'battle-log-golden.json')
    writeFileSync(path, document, 'utf8')
    console.log(`battle-log-golden: ${String(told.log.events.length)} events, winner ${told.log.winner} -> ${path}`)
}

main()

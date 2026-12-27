/** Numbers and ids of the portal's views, said in the page's words. */
import type { Content, Opponent } from '@content/schema/index.ts'
import { isBenefit, isDrawback } from '@content/schema/index.ts'
import type { CharacterView, MonthView } from '@portal/index.ts'

import { cast, part } from './cast.ts'

const MONTHS = ['Early spring', 'Spring', 'Late spring', 'Early summer', 'High summer', 'Late summer']
const LATER = ['Early autumn', 'Autumn', 'Late autumn', 'First frost', 'Midwinter', 'Thaw']

export function monthName(monthOfYear: number): string {
    return [...MONTHS, ...LATER][monthOfYear % 12]
}

/** The two strongest leanings, as words. A creature near the middle of all four is hard to read. */
export function temperWords(temper: CharacterView['temper']): string {
    const strong = temper
        .toSorted((a, b) => Math.abs(b.value) - Math.abs(a.value))
        .filter((axis) => Math.abs(axis.value) * 5 >= axis.limit)
        .slice(0, 2)
        .map((axis) => part(cast.tempers, axis.id)[axis.value < 0 ? 'low' : 'high'])
    return strong.length === 0 ? 'hard to read' : strong.join(' and ')
}

export interface Change {
    text: string
    good: boolean
}

function change(name: string, before: number, after: number, goodUp = true): Change[] {
    const by = after - before
    return by === 0 ? [] : [{ text: `${name} ${by > 0 ? '+' : '−'}${String(Math.abs(by))}`, good: by > 0 === goodUp }]
}

/** What an action did, in the order a player asks. */
export function changes(before: MonthView, after: MonthView): Change[] {
    return [
        ...change('Coins', before.money, after.money),
        ...after.stats.flatMap((stat, i) =>
            change(part(cast.stats, stat.id), before.stats[i]?.value ?? stat.value, stat.value),
        ),
        ...change('Tired', before.fatigue.value, after.fatigue.value, false),
        ...change('Strain', before.stress.value, after.stress.value, false),
        ...change('Spirits', before.spirits.value, after.spirits.value),
        ...change('Fed', before.fullness.value, Math.max(before.fullness.value, after.fullness.value)),
        ...change('Bond', before.bond.value, after.bond.value),
    ]
}

/** What a habit is worth, good things first. Amounts are in scale units, but coins are coins. */
export function effectWords(effects: CharacterView['habits'][number]['effects'], scale: number, now: boolean): string {
    return effects
        .filter((effect) => {
            const amount = Math.abs(now ? effect.now : effect.full)
            return effect.kind === 'coins' ? amount > 0 : Math.round((amount * 100) / scale) > 0
        })
        .map((effect) => {
            const amount = now ? effect.now : effect.full
            const what = part(cast.effects, effect.kind).replace(
                'STAT',
                effect.stat === null ? '' : part(cast.stats, effect.stat),
            )
            const sign = amount < 0 ? '−' : '+'
            const size = Math.abs(amount)
            return effect.kind === 'coins'
                ? `${sign}${String(size)} ${what}`
                : `${what} ${sign}${String(Math.round((size * 100) / scale))}%`
        })
        .join(', ')
}

/** A habit's largest gain and its largest price, in words. The numbers are on the page about the creature. */
export function trade(habitId: string, content: Content): string {
    const effects = content.habits.find((habit) => habit.id === habitId)?.effects ?? []
    const by = effects.toSorted((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
    const word = (side: 'good' | 'bad'): string => {
        const effect = by.find((one) => (side === 'good' ? isBenefit(one) : isDrawback(one)))
        if (!effect) {
            return ''
        }
        const stat = 'stat' in effect ? part(cast.stats, effect.stat).toLowerCase() : ''
        return part(cast.trades, effect.kind)[side].replace('STAT', stat)
    }
    return `${word('good')}, but ${word('bad')}`
}

const FAR = 0.7
const EVEN = 0.92

function strongest(rivals: readonly Opponent[]): Opponent | undefined {
    return rivals.toSorted((a, b) => sum(Object.values(b.stats)) - sum(Object.values(a.stats)))[0]
}

/** 1 is as strong as the best of them. */
function strength(month: MonthView, rivals: readonly Opponent[]): number {
    const best = strongest(rivals)
    return best ? sum(month.stats.map((stat) => stat.value)) / Math.max(1, sum(Object.values(best.stats))) : 1
}

function sum(list: readonly number[]): number {
    return list.reduce((total, value) => total + value, 0)
}

/** What costs it time off its life when a month ends like this. */
export function tooMuch(month: MonthView, content: Content): string[] {
    const { mistreatment } = content.tuning
    return [
        month.fatigue.value >= mistreatment.fatigue.threshold ? 'too tired' : '',
        month.stress.value >= mistreatment.stress.threshold ? 'too strained' : '',
        month.fullness.value < mistreatment.fullness.threshold ? 'hungry' : '',
    ].filter((word) => word !== '')
}

/** After a lost round: what the other one has more of. Nothing when the two are close. */
export function outdone(month: MonthView, rival: Opponent): string {
    const most = month.stats
        .map((stat) => ({ id: stat.id, by: rival.stats[stat.id] - stat.value }))
        .toSorted((a, b) => b.by - a.by)[0]
    return most && most.by > 0
        ? `${rival.name} has ${String(most.by)} more ${part(cast.stats, most.id).toLowerCase()}, ${part(cast.uses, most.id)}.`
        : 'It was close.'
}

/** Whether the best of a meet is so much stronger that nobody should point at it. */
export function hopeless(month: MonthView, rivals: readonly Opponent[]): boolean {
    return strength(month, rivals) < FAR
}

/** How a creature compares with the best of a meet, in words. A sum says little about a fight, and enough about a wall. */
export function chances(month: MonthView, rivals: readonly Opponent[], name: string): string {
    const best = strongest(rivals)
    if (!best) {
        return ''
    }
    const ratio = strength(month, rivals)
    // It meets the weaker one first, and that one can be too strong as well.
    const all = rivals.length > 1 && rivals.every((rival) => strength(month, [rival]) < EVEN)
    if (ratio < FAR) {
        return all ? 'They are all stronger, some by far. Not yet.' : `${best.name} is far stronger. Not yet.`
    }
    if (ratio < EVEN) {
        return all
            ? 'They are all stronger. Good calls help, and more Work helps more.'
            : `${best.name} is stronger. Your calls have to be good.`
    }
    return ratio < 1.12 ? `${best.name} is about even.` : `${name} is the strongest here.`
}

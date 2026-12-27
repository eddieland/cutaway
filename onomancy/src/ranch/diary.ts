/**
 * What the rancher writes about a day. It is made from the actions of the farm and from nothing else, so a farm that
 * comes in a link can tell its first day too.
 */
import type { Content } from '@content/schema/index.ts'
import type { Session } from '@portal/index.ts'
import { characterView, monthView, stateAt } from '@portal/index.ts'
import { reduce } from '@sim/index.ts'

import { nameOf, part } from './cast.ts'
import type { Blanks } from './lead.ts'
import { fill, lead } from './lead.ts'
import { h } from './panel.ts'

const nameIn = (list: readonly { id: string; name: string }[], id: string): string =>
    (list.find((one) => one.id === id)?.name ?? '').toLowerCase()

/**
 * The first month of the first creature, in a few lines. Empty while nothing has happened. A day that is not over
 * says nothing about a supper that can still come.
 */
export function firstDay(session: Session, content: Content, isOver = false): string[] {
    const { wrote, habits } = lead.day
    let state = stateAt(session, 0)
    const { keyword } = state.creature.origin
    const doings: string[] = []
    let evening = ''
    let over = isOver
    const note = (says: string, blanks: Blanks = {}): string =>
        fill(says, { NAME: nameOf(keyword), WORD: keyword, ...blanks })
    for (const action of session.actions) {
        if (action.type === 'advance_month') {
            over = true
            break
        }
        state = reduce(state, action, content)
        if (action.type === 'play') {
            doings.push(note(wrote.played, { THING: nameIn(content.pastimes, action.pastime) }))
        } else if (action.type === 'train') {
            doings.push(note(wrote.worked, { THING: nameIn(content.drills, action.drill) }))
        } else if (action.type === 'rest') {
            doings.push(note(wrote.rested))
        } else if (action.type === 'feed') {
            const { loves, hates } = characterView(state, content)
            const how = loves?.food === action.food ? 'loves' : hates?.food === action.food ? 'hates' : 'ate'
            evening = note(wrote[how], { FOOD: nameIn(content.foods, action.food) })
        }
    }
    if (doings.length === 0) {
        return []
    }
    const { moment, fed } = monthView(state, content).ledger
    if (moment) {
        const said = moment.answer === 'praise' ? wrote.praised : moment.answer === 'scold' ? wrote.scolded : ''
        doings.push(`${part(habits, moment.habit)} ${said}`.trim())
    }
    if (fed) {
        doings.push(evening)
    } else if (over) {
        doings.push(note(wrote.hungry))
    }
    return [note(wrote.came), ...doings]
}

/** A page of the book: the lines, and the picture of that day when the browser still has it. */
export function diaryPage(title: string, lines: readonly string[], print?: { url: string; name: string }): Node {
    return h(
        'section',
        { class: 'diary' },
        print ? h('img', { src: print.url, alt: `A picture of ${print.name}` }) : null,
        h('div', {}, h('h3', {}, title), ...lines.map((line) => h('p', {}, line))),
    )
}

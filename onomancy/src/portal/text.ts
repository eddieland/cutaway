/**
 * The reference renderer: every view, printed.
 *
 * It is built by walking the views rather than by templating them, which is
 * what makes completeness structural. It cannot print a fact a view does not
 * hold, because it has nothing else to read; and it cannot omit one, because
 * the walk visits every leaf. A screen that needs a fact this cannot print
 * has found a missing sim query, not a missing line (ADR 0014).
 *
 * Line-oriented, one fact per line, fixed order, no wrapping: a diff of two
 * renders is a diff of facts. That is the whole point -- it is what lets an
 * agent that cannot see a screen check one, because the same leaf walk runs
 * against the accessibility tree of the React client.
 */
import type { Content } from '@content/schema/index.ts'
import type { EnterTournamentAction, State } from '@sim/index.ts'

import type { Move } from './moves.ts'
import { moves, successions } from './moves.ts'
import type { Session } from './session.ts'
import {
    calendarView,
    characterView,
    kitView,
    lineageView,
    meetView,
    monthView,
    pastimesView,
    rosterView,
    successionView,
} from './views.ts'

/** What a walk bottoms out at. Everything a view holds is one of these. */
export type Leaf = string | number | boolean | null

export interface Fact {
    /** Dotted path to the value: `stats.0.value`, `ledger.result.won`. */
    readonly path: string
    readonly value: Leaf
}

function isLeaf(value: unknown): value is Leaf {
    return value === null || ['string', 'number', 'boolean'].includes(typeof value)
}

/**
 * Every leaf of a view, with the path that reaches it, in a deterministic
 * order: array entries by index, object entries in declaration order.
 *
 * Shared by the renderer and by every completeness test, so "what the
 * renderer prints" and "what the test looks for" are one function and cannot
 * drift apart.
 */
export function leaves(view: unknown, prefix = ''): readonly Fact[] {
    if (isLeaf(view)) {
        return [{ path: prefix, value: view }]
    }
    if (view === undefined) {
        return []
    }

    const under = (key: string) => (prefix === '' ? key : `${prefix}.${key}`)

    if (Array.isArray(view)) {
        return (view as readonly unknown[]).flatMap((entry, index) => leaves(entry, under(String(index))))
    }
    return Object.entries(view as Record<string, unknown>).flatMap(([key, entry]) => leaves(entry, under(key)))
}

/** `  month.stats.0.value  19`. Two spaces, so a value with a space in it still reads. */
export function factLine(fact: Fact): string {
    return `  ${fact.path}  ${JSON.stringify(fact.value)}`
}

/**
 * A section header and one line per leaf, each path carried from the
 * section's own name down.
 *
 * The prefix is not decoration: `keyword` is a leaf of the month view and of
 * the succession view, and a completeness test searching for a bare
 * `keyword` line would pass with one of them missing.
 */
function section(title: string, view: unknown): readonly string[] {
    return [title, ...leaves(view, title).map((fact) => factLine(fact))]
}

/**
 * One move: its action's fields, then the sim's verdict.
 *
 * The action is walked like any other value, so an action that gains a field
 * shows it here without this function knowing the field exists.
 */
function moveLine(move: Move): string {
    const { type, ...payload } = move.action as { type: string } & Record<string, Leaf>
    const fields = leaves(payload)
        .map((fact) => `${fact.path}=${String(fact.value)}`)
        .join(' ')
    const verdict = move.applicability.ok ? 'ok' : `refused ${move.applicability.reason}`
    return `  ${[type, fields].filter((part) => part !== '').join(' ')}  ${verdict}`
}

/**
 * The whole state as text: every view, then every move with its verdict.
 *
 * The succession section is rendered for the creature's own keyword, whether
 * or not it is dead -- it is the line's keyword, the one a disposition would
 * pass, and rendering it unconditionally keeps the page one shape. Every
 * succession is refused with `alive` while the creature lives, which is a
 * fact worth printing.
 */
export function renderText(state: State, content: Content): string {
    const keyword = state.creature.origin.keyword

    return [
        ...section('month', monthView(state, content)),
        ...section('character', characterView(state, content)),
        ...section('pastimes', pastimesView(state, content)),
        ...section('kit', kitView(state, content)),
        ...section('calendar', calendarView(state, content)),
        ...section('roster', rosterView(state, content)),
        ...section('succession', successionView(state, content, keyword)),
        'moves',
        ...moves(state, content).map((move) => moveLine(move)),
        ...successions(state, content, keyword).map((move) => moveLine(move)),
        '',
    ].join('\n')
}

/** The meet this entry would be: the same walk over the meet view. */
export function renderMeet(state: State, action: EnterTournamentAction, content: Content): string {
    return [...section('meet', meetView(state, action, content)), ''].join('\n')
}

/** The farm's past creatures: the same walk over the lineage of a session. */
export function renderLineage(session: Session): string {
    return [...section('lineage', lineageView(session)), ''].join('\n')
}

/**
 * Every fact the renderer would print for this state, as data.
 *
 * The completeness tests read this rather than the string: a fact is "on the
 * page" when its own leaf is, and a test that searched the text for a bare
 * `0` would pass on anything.
 */
export function facts(state: State, content: Content): readonly Fact[] {
    const keyword = state.creature.origin.keyword
    return [
        ...leaves(monthView(state, content), 'month'),
        ...leaves(characterView(state, content), 'character'),
        ...leaves(pastimesView(state, content), 'pastimes'),
        ...leaves(kitView(state, content), 'kit'),
        ...leaves(calendarView(state, content), 'calendar'),
        ...leaves(rosterView(state, content), 'roster'),
        ...leaves(successionView(state, content, keyword), 'succession'),
    ]
}

/** Every move and succession this state offers, in the order the page lists them. */
export function allMoves(state: State, content: Content): readonly Move[] {
    const keyword = state.creature.origin.keyword
    return [...moves(state, content), ...successions(state, content, keyword)]
}

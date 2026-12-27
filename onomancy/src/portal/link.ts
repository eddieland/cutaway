/**
 * A farm as a short piece of text, for the end of a link (ADR 0020).
 *
 * It holds what a save holds: the seed, the keyword, and the log. The log is
 * short because the reader has the rules as well. At each step the text says
 * only which of the moves the sim allows was taken, so a month costs about ten
 * bits. The reader replays the log to find out what the next number means.
 *
 * The text also holds a check of the state that the log ends in. A link that a
 * chat cut short, or one from before a change of rules or tuning, replays to
 * something else. `fromLink` refuses it. A creature that is quietly another one
 * is worse than a link that does not open.
 */
import type { Content, TechniqueClass } from '@content/schema/index.ts'
import { TECHNIQUE_CLASSES } from '@content/schema/index.ts'
import type { Action, EnterTournamentAction, State } from '@sim/index.ts'
import { isAlive, keywordDigest } from '@sim/index.ts'

import { LEGACIES, moves, withCalls } from './moves.ts'
import type { Session } from './session.ts'
import { dispatch, startSession } from './session.ts'

/** Bumped when the numbers below change their order or their meaning. The check notices a change of the rules. */
export const LINK_VERSION = 1

/** Letters and digits only: a chat can take a mark at the end of a link for the end of a sentence. */
const RADIX = 36
const CHECK_SIZE = 2 ** 32
const SEED_SIZE = 2 ** 53
const ASCII_SIZE = 2 ** 7
const UNIT_SIZE = 2 ** 16

/**
 * One number after another, each below a size that the reader also knows, as
 * one large number. A reader that has used all of it reads 0 forever, and each
 * list below ends at a 0. Reading therefore ends, whatever the text is.
 */
class Writer {
    private readonly parts: (readonly [value: number, size: number])[] = []

    put(value: number, size: number): void {
        this.parts.push([value, size])
    }

    text(): string {
        const total = this.parts.reduceRight((sum, [value, size]) => sum * BigInt(size) + BigInt(value), 0n)
        return total.toString(RADIX)
    }
}

class Reader {
    private rest: bigint

    constructor(text: string) {
        this.rest = [...text].reduce((sum, digit) => sum * BigInt(RADIX) + BigInt(Number.parseInt(digit, RADIX)), 0n)
    }

    take(size: number): number {
        const value = Number(this.rest % BigInt(size))
        this.rest /= BigInt(size)
        return value
    }
}

function check(state: State): number {
    return keywordDigest(JSON.stringify(state)).lo
}

/** The moves of a living creature. A succession is written on its own, because it has a keyword. */
function open(state: State, content: Content): readonly Action[] {
    return moves(state, content).flatMap((move) => (move.applicability.ok ? [move.action] : []))
}

/** A move as text, without the calls. A save and the portal can write its fields in another order. */
function nameOfMove(action: Action): string {
    return Object.entries(action)
        .flatMap(([field, value]) => (field === 'calls' ? [] : [`${field}=${String(value)}`]))
        .toSorted()
        .join(' ')
}

/** By UTF-16 unit, because any string is a keyword, half of a pair included. */
function putKeyword(out: Writer, keyword: string): void {
    for (let i = 0; i < keyword.length; i++) {
        // oxlint-disable-next-line unicorn/prefer-code-point -- a code point is up to two units, and one can be alone
        const unit = keyword.charCodeAt(i)
        const ascii = unit < ASCII_SIZE
        out.put(ascii ? 1 : 2, 3)
        out.put(unit, ascii ? ASCII_SIZE : UNIT_SIZE)
    }
    out.put(0, 3)
}

function takeKeyword(from: Reader): string {
    let keyword = ''
    for (let kind = from.take(3); kind !== 0; kind = from.take(3)) {
        // oxlint-disable-next-line unicorn/prefer-code-point -- see `putKeyword`
        keyword += String.fromCharCode(from.take(kind === 1 ? ASCII_SIZE : UNIT_SIZE))
    }
    return keyword
}

function putCalls(out: Writer, calls: EnterTournamentAction['calls']): void {
    out.put(calls === undefined ? 0 : 1, 2)
    if (calls === undefined) {
        return
    }
    for (const battle of calls) {
        out.put(1, 2)
        for (const call of battle) {
            out.put(TECHNIQUE_CLASSES.indexOf(call) + 1, TECHNIQUE_CLASSES.length + 1)
        }
        out.put(0, TECHNIQUE_CLASSES.length + 1)
    }
    out.put(0, 2)
}

function takeCalls(from: Reader, entry: EnterTournamentAction): EnterTournamentAction {
    if (from.take(2) === 0) {
        return entry
    }
    const calls: TechniqueClass[][] = []
    while (from.take(2) === 1) {
        const battle: TechniqueClass[] = []
        let call = TECHNIQUE_CLASSES[from.take(TECHNIQUE_CLASSES.length + 1) - 1]
        while (call !== undefined) {
            battle.push(call)
            call = TECHNIQUE_CLASSES[from.take(TECHNIQUE_CLASSES.length + 1) - 1]
        }
        calls.push(battle)
    }
    return withCalls(entry, calls)
}

function putAction(out: Writer, state: State, action: Action, content: Content): void {
    if (action.type === 'succeed') {
        out.put(LEGACIES.indexOf(action.legacy) + 1, LEGACIES.length + 1)
        out.put(action.replace === undefined ? 0 : action.replace + 1, state.coaches.length + 1)
        putKeyword(out, action.keyword)
        return
    }
    const name = nameOfMove(action)
    const list = open(state, content)
    out.put(list.findIndex((move) => nameOfMove(move) === name) + 1, list.length + 1)
    if (action.type === 'enter_tournament') {
        putCalls(out, action.calls)
    }
}

/** The next action, or `null` at the end of the log. */
function takeAction(from: Reader, state: State, content: Content): Action | null {
    if (!isAlive(state)) {
        const legacy = LEGACIES[from.take(LEGACIES.length + 1) - 1]
        if (legacy === undefined) {
            return null
        }
        const seat = from.take(state.coaches.length + 1)
        const keyword = takeKeyword(from)
        return { type: 'succeed', legacy, keyword, ...(seat === 0 ? {} : { replace: seat - 1 }) }
    }
    const list = open(state, content)
    const action = list[from.take(list.length + 1) - 1] ?? null
    return action?.type === 'enter_tournament' ? takeCalls(from, action) : action
}

/** The farm as letters, digits, and one hyphen. */
export function toLink(session: Session): string {
    const { content, seed, keyword, actions, state } = session
    const out = new Writer()
    out.put(check(state), CHECK_SIZE)
    out.put(seed < 0 ? 1 : 0, 2)
    out.put(Math.abs(seed), SEED_SIZE)
    putKeyword(out, keyword)
    let farm = startSession(seed, keyword, content)
    for (const action of actions) {
        putAction(out, farm.state, action, content)
        farm = dispatch(farm, action)
    }
    return `${String(LINK_VERSION)}-${out.text()}`
}

/** The farm that `toLink` wrote, or `null` when this text does not lead to it under this content. Never throws. */
export function fromLink(text: string, content: Content): Session | null {
    const [, version, body] = /^(\d+)-([\da-z]+)$/iu.exec(text) ?? []
    if (version !== String(LINK_VERSION) || body === undefined) {
        return null
    }
    const from = new Reader(body)
    const expected = from.take(CHECK_SIZE)
    const negative = from.take(2) === 1
    const size = from.take(SEED_SIZE)
    let session = startSession(negative ? -size : size, takeKeyword(from), content)
    for (;;) {
        const action = takeAction(from, session.state, content)
        const next = action === null ? session : dispatch(session, action)
        // `null`, or a move that does nothing. Neither is in a log that `toLink` wrote before its end.
        if (next === session) {
            break
        }
        session = next
    }
    return check(session.state) === expected ? session : null
}

/**
 * Interactive play: `pnpm sim --play`.
 *
 * A line parser and a loop. The parser turns words into an action and hands
 * it to the portal; the portal dispatches it and renders the result. No game
 * logic lives here -- every number the play mode prints came out of
 * `renderText`, and every action it builds it builds from content's own ids.
 *
 * It is the surface an agent reads. That is why it prints the whole render
 * after every command rather than a diff: the text renderer is the reference
 * renderer, and a play session is a sequence of its outputs.
 *
 * Deterministic under a scripted stdin: the same script produces the same
 * bytes, which is what lets `test/play.test.ts` pin one against a golden.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'

import type { Content, TechniqueClass } from '@content/schema/index.ts'
import { INTENSITIES, TECHNIQUE_CLASSES } from '@content/schema/index.ts'
import type { Session } from '@portal/index.ts'
import {
    canonicalKeyword,
    dispatch,
    fromSave,
    moves,
    parseSave,
    refused,
    renderLineage,
    renderText,
    startSession,
    successions,
    toSave,
    undo,
} from '@portal/index.ts'
import type { Action, Legacy } from '@sim/index.ts'
import { applicability } from '@sim/index.ts'

/** The three legacies a succession chooses between. */
const LEGACIES: readonly Legacy[] = ['coach', 'offspring', 'none']

/**
 * Where a bare `train <drill>` lands: the middle intensity of the three, read
 * off the schema rather than named, so a fourth intensity moves the default
 * rather than leaving it pointing at one of four.
 */
const [, DEFAULT_INTENSITY] = INTENSITIES

/** Where a bare `enter <meet>` lands: the first class in canonical order. */
const DEFAULT_STANCE: TechniqueClass = TECHNIQUE_CLASSES[0]

const COMMANDS = [
    'train <drill> [<intensity>]   spend the month in the gym',
    'rest                          spend the month recovering',
    'play <pastime>                spend the month on something else',
    'praise | scold                answer what the creature just did',
    "feed <food>                   the month's one meal",
    "enter <meet> [<stance>]       fight this month's bracket",
    'next                          end the month',
    'succeed <legacy> <keyword>    seat the successor  [--replace <slot>]',
    'undo                          take back the last action',
    'moves                         list what would apply right now',
    'lineage                       the creatures this farm has buried',
    'save <path> | load <path>     the action log, on disk',
    'quit                          stop',
]

/** What one line of input asked for. */
type Command =
    | { readonly kind: 'blank' }
    | { readonly kind: 'action'; readonly action: Action }
    | { readonly kind: 'undo' }
    | { readonly kind: 'moves' }
    | { readonly kind: 'lineage' }
    | { readonly kind: 'save'; readonly path: string }
    | { readonly kind: 'load'; readonly path: string }
    | { readonly kind: 'quit' }
    | { readonly kind: 'unknown'; readonly message: string }

function unknown(message: string): Command {
    return { kind: 'unknown', message }
}

/**
 * The one id in `ids` that `prefix` names, or a refusal that says which.
 *
 * Prefix matching so `train stone` works, exact-first so an id that is a
 * prefix of another is still reachable by typing all of it.
 */
function resolve<T extends string>(prefix: string, ids: readonly T[], kind: string): T | { readonly error: string } {
    const matched = ids.filter((id) => id === prefix)
    if (matched.length === 0) {
        matched.push(...ids.filter((id) => id.startsWith(prefix)))
    }
    const [only] = matched
    if (only === undefined) {
        return { error: `no ${kind} starts with '${prefix}'` }
    }
    if (matched.length > 1) {
        return { error: `'${prefix}' names ${String(matched.length)} ${kind}s: ${matched.join(', ')}` }
    }
    return only
}

function isError(value: string | { readonly error: string }): value is { readonly error: string } {
    return typeof value !== 'string'
}

/**
 * A line, parsed against the session's content.
 *
 * A keyword typed here is canonicalised, because a player typed it. A keyword
 * given as a flag is not, because the headless CLI is the sim's own door
 * (ADR 0015).
 */
export function parseCommand(line: string, session: Session): Command {
    const words = line
        .trim()
        .split(/\s+/u)
        .filter((word) => word !== '')
    const [verb, ...rest] = words
    if (verb === undefined) {
        return { kind: 'blank' }
    }

    const { content } = session

    switch (verb) {
        case 'train': {
            const [named, intensity] = rest
            if (named === undefined) {
                return unknown('train needs a drill')
            }
            const drill = resolve(
                named,
                content.drills.map((entry) => entry.id),
                'drill',
            )
            if (isError(drill)) {
                return unknown(drill.error)
            }
            if (intensity === undefined) {
                return { kind: 'action', action: { type: 'train', drill, intensity: DEFAULT_INTENSITY } }
            }
            const chosen = resolve(intensity, INTENSITIES, 'intensity')
            if (isError(chosen)) {
                return unknown(chosen.error)
            }
            return { kind: 'action', action: { type: 'train', drill, intensity: chosen } }
        }
        case 'rest': {
            return { kind: 'action', action: { type: 'rest' } }
        }
        case 'play': {
            const [named] = rest
            if (named === undefined) {
                return unknown('play needs a pastime')
            }
            const pastime = resolve(
                named,
                content.pastimes.map((entry) => entry.id),
                'pastime',
            )
            if (isError(pastime)) {
                return unknown(pastime.error)
            }
            return { kind: 'action', action: { type: 'play', pastime } }
        }
        case 'praise':
        case 'scold': {
            return { kind: 'action', action: { type: 'respond', answer: verb } }
        }
        case 'feed': {
            const [named] = rest
            if (named === undefined) {
                return unknown('feed needs a food')
            }
            const food = resolve(
                named,
                content.foods.map((entry) => entry.id),
                'food',
            )
            if (isError(food)) {
                return unknown(food.error)
            }
            return { kind: 'action', action: { type: 'feed', food } }
        }
        case 'enter': {
            const [named, stance] = rest
            if (named === undefined) {
                return unknown('enter needs a meet')
            }
            const tournament = resolve(
                named,
                content.tournaments.map((entry) => entry.id),
                'meet',
            )
            if (isError(tournament)) {
                return unknown(tournament.error)
            }
            if (stance === undefined) {
                return { kind: 'action', action: { type: 'enter_tournament', tournament, stance: DEFAULT_STANCE } }
            }
            const chosen = resolve(stance, TECHNIQUE_CLASSES, 'stance')
            if (isError(chosen)) {
                return unknown(chosen.error)
            }
            return { kind: 'action', action: { type: 'enter_tournament', tournament, stance: chosen } }
        }
        case 'next': {
            return { kind: 'action', action: { type: 'advance_month' } }
        }
        case 'succeed': {
            return parseSucceed(rest)
        }
        case 'undo': {
            return { kind: 'undo' }
        }
        case 'moves': {
            return { kind: 'moves' }
        }
        case 'lineage': {
            return { kind: 'lineage' }
        }
        case 'save':
        case 'load': {
            const [path] = rest
            if (path === undefined) {
                return unknown(`${verb} needs a path`)
            }
            return { kind: verb, path }
        }
        case 'quit': {
            return { kind: 'quit' }
        }
        default: {
            return unknown(`no command '${verb}'`)
        }
    }
}

/**
 * `succeed <legacy> <keyword...> [--replace <slot>]`.
 *
 * The keyword is everything left after the legacy and the flag, joined back
 * with single spaces and canonicalised: a keyword may contain a space, and
 * the prompt is where a player types one.
 */
function parseSucceed(rest: readonly string[]): Command {
    const words: string[] = []
    let replace: number | undefined

    for (let index = 0; index < rest.length; index += 1) {
        const word = rest[index]
        if (word === '--replace') {
            const slot = rest[index + 1]
            const parsed = Number(slot)
            if (slot === undefined || !Number.isSafeInteger(parsed)) {
                return unknown('--replace needs a roster slot')
            }
            replace = parsed
            index += 1
            continue
        }
        if (word !== undefined) {
            words.push(word)
        }
    }

    const [named, ...keywordWords] = words
    if (named === undefined) {
        return unknown('succeed needs a legacy')
    }
    const legacy = resolve(named, LEGACIES, 'legacy')
    if (isError(legacy)) {
        return unknown(legacy.error)
    }

    const keyword = canonicalKeyword(keywordWords.join(' '))
    return {
        kind: 'action',
        action:
            replace === undefined
                ? { type: 'succeed', legacy, keyword }
                : { type: 'succeed', legacy, keyword, replace },
    }
}

/** Where a line's output goes, and how a save reaches a disk. Injected, so a test can watch. */
export interface PlayIo {
    readonly write: (text: string) => void
    readonly readFile: (path: string) => string
    readonly writeFile: (path: string, text: string) => void
}

export const nodeIo: PlayIo = {
    write: (text) => {
        process.stdout.write(text)
    },
    readFile: (path) => readFileSync(path, 'utf8'),
    writeFile: (path, text) => {
        writeFileSync(path, text)
    },
}

/** One move, as the `moves` command lists it: the words that would produce it. */
function moveWords(action: Action): string {
    switch (action.type) {
        case 'train': {
            return `train ${action.drill} ${action.intensity}`
        }
        case 'rest': {
            return 'rest'
        }
        case 'play': {
            return `play ${action.pastime}`
        }
        case 'respond': {
            return action.answer
        }
        case 'feed': {
            return `feed ${action.food}`
        }
        case 'enter_tournament': {
            return `enter ${action.tournament} ${action.stance}`
        }
        case 'advance_month': {
            return 'next'
        }
        case 'succeed': {
            return `succeed ${action.legacy}${action.replace === undefined ? '' : ` --replace ${String(action.replace)}`} ${action.keyword}`
        }
    }
}

/**
 * One command against one session. Returns the session it leaves behind and
 * whether the loop should stop.
 *
 * A refused action prints the sim's reason and changes nothing -- the session
 * comes back by reference, which is how the portal says the same thing.
 */
export function step(
    session: Session,
    command: Command,
    io: PlayIo,
): { readonly session: Session; readonly quit: boolean } {
    const stay = (next: Session = session) => ({ session: next, quit: false })

    switch (command.kind) {
        case 'blank': {
            return stay()
        }
        case 'quit': {
            return { session, quit: true }
        }
        case 'unknown': {
            io.write(`? ${command.message}\n${COMMANDS.map((line) => `  ${line}`).join('\n')}\n`)
            return stay()
        }
        case 'moves': {
            const keyword = session.state.creature.origin.keyword
            const open = [
                ...moves(session.state, session.content),
                ...successions(session.state, session.content, keyword),
            ]
                .filter((move) => move.applicability.ok)
                .map((move) => `  ${moveWords(move.action)}`)
            io.write(open.length === 0 ? 'nothing applies\n' : `${open.join('\n')}\n`)
            return stay()
        }
        case 'lineage': {
            io.write(renderLineage(session))
            return stay()
        }
        case 'action': {
            const next = dispatch(session, command.action)
            if (next === session) {
                const verdict = applicability(session.state, command.action, session.content)
                io.write(`refused ${verdict.ok ? '' : verdict.reason}\n`)
                return stay()
            }
            io.write(renderText(next.state, next.content))
            return stay(next)
        }
        case 'undo': {
            const next = undo(session)
            if (next === session) {
                io.write('nothing to undo\n')
                return stay()
            }
            io.write(renderText(next.state, next.content))
            return stay(next)
        }
        case 'save': {
            io.writeFile(command.path, `${JSON.stringify(toSave(session), null, 2)}\n`)
            io.write(`saved ${String(session.actions.length)} action(s) to ${command.path}\n`)
            return stay()
        }
        case 'load': {
            const loaded = loadFrom(command.path, session.content, io)
            if (loaded === undefined) {
                return stay()
            }
            io.write(renderText(loaded.state, loaded.content))
            return stay(loaded)
        }
    }
}

/**
 * The session a save at `path` replays to, or `undefined` with the reason
 * printed. Never throws on a bad file: a path typed at a prompt is not an
 * exceptional condition.
 */
export function loadFrom(path: string, content: Content, io: PlayIo): Session | undefined {
    let raw: string
    try {
        raw = io.readFile(path)
    } catch {
        io.write(`cannot read ${path}\n`)
        return undefined
    }

    let value: unknown
    try {
        value = JSON.parse(raw)
    } catch {
        io.write(`${path} is not JSON\n`)
        return undefined
    }

    const save = parseSave(value)
    if (refused(save)) {
        io.write(`${path} is not a save: ${save.error}\n`)
        return undefined
    }

    const loaded = fromSave(save, content)
    if (loaded.skipped > 0) {
        io.write(`${String(loaded.skipped)} action(s) in ${path} no longer apply\n`)
    }
    return loaded.session
}

/** The session a `--play` run starts from: a save if one was named, else the shrine. */
export function startPlay(
    options: { readonly seed: number; readonly keyword: string; readonly load?: string },
    content: Content,
    io: PlayIo,
): Session {
    if (options.load !== undefined) {
        const loaded = loadFrom(options.load, content, io)
        if (loaded !== undefined) {
            return loaded
        }
    }
    // The flag is exact. Only a keyword typed at the prompt is canonicalised.
    return startSession(options.seed, options.keyword, content)
}

/**
 * The loop: one command per line, the render after each.
 *
 * Every line is echoed back before its output, so a piped script and its
 * results read as one transcript -- which is what a golden of a play session
 * is, and what an agent reading the play mode would read.
 */
export async function play(start: Session, io: PlayIo = nodeIo): Promise<void> {
    let session = start
    io.write(renderText(session.state, session.content))

    const lines = createInterface({ input: process.stdin, terminal: false })
    for await (const line of lines) {
        io.write(`> ${line}\n`)
        const outcome = step(session, parseCommand(line, session), io)
        session = outcome.session
        if (outcome.quit) {
            break
        }
    }
    lines.close()
}

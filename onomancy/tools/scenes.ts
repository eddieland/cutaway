/**
 * Regenerates `src/portal/scenes.json`: committed action logs, one per
 * state worth looking at.
 *
 * Each scene is `(seed, keyword, actions)` from the harness's reference
 * keyword and one fixed seed, driven by a scripted policy until a named
 * condition holds. `test/scenes.test.ts` replays each and asserts that
 * condition, so a sim or content change that breaks a scene's premise is a
 * red test naming the scene -- and the answer is to run this and read the
 * diff, never to loosen the test.
 *
 * These are fixtures, like `battle-vectors.json` and the golden log. Do not
 * run this to make a failing test pass. A scene moves in a commit that says
 * it moves a scene.
 *
 * `pnpm tsx tools/scenes.ts`
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Content } from '@content/schema/index.ts'
import { loadContent } from '@content/validate.ts'
import { REFERENCE_KEYWORD } from '@harness/reference.ts'
import type { Policy } from '@policies/index.ts'
import { balanced } from '@policies/index.ts'
import type { Session } from '@portal/index.ts'
import { dispatch, moves, startSession } from '@portal/index.ts'
import type { Action, EnterTournamentAction, State } from '@sim/index.ts'
import { applicability, calendar, rankIndex, techniqueProspects } from '@sim/index.ts'

/** One fixed seed for every scene, so a scene differs by its log alone. */
const SEED = 42

/** A month is long enough that no scene should ever need this many. */
const MONTH_LIMIT = 600

interface SceneSpec {
    readonly id: string
    readonly title: string
    readonly note: string
    readonly build: (content: Content) => { session: Session; entry?: EnterTournamentAction }
}

function fresh(content: Content): Session {
    return startSession(SEED, REFERENCE_KEYWORD, content)
}

/** Whether the state is at a month boundary: nothing spent, nothing eaten. */
function atBoundary(state: State): boolean {
    return state.ledger.regimen === 'none' && !state.ledger.fed
}

/**
 * Drives a player, `balanced` unless told otherwise, and stops at the first month boundary where `done` holds.
 *
 * Checked at boundaries only, so every scene's log ends on a whole month and
 * the state a golden is taken on is one a player would actually be looking at.
 */
function driveBalanced(
    session: Session,
    content: Content,
    done: (state: State) => boolean,
    player: Policy = balanced,
    limit = MONTH_LIMIT,
): Session {
    let current = session
    let months = 0

    while (!(atBoundary(current.state) && done(current.state))) {
        if (months > limit) {
            throw new Error('scenes: a driver ran past its month limit')
        }
        const action = player(current.state, content)
        const next = dispatch(current, action)
        if (next === current) {
            throw new Error(`scenes: the player stalled at month ${String(current.state.month)}`)
        }
        if (action.type === 'advance_month') {
            months += 1
        }
        current = next
    }

    return current
}

/** The lowest entry fee among the meets at the creature's own rank. */
function ownRankFee(state: State, content: Content): number {
    const own = content.tournaments.filter((meet) => meet.rank === state.creature.rank)
    return own.reduce((lowest, meet) => Math.min(lowest, meet.entryFee), Number.POSITIVE_INFINITY)
}

/** The first entry this month the creature's own rank would be promoted by. */
function ownRankEntry(state: State, content: Content): EnterTournamentAction | undefined {
    for (const move of moves(state, content)) {
        const action = move.action
        if (action.type !== 'enter_tournament') {
            continue
        }
        if (!move.applicability.ok) {
            continue
        }
        const meet = content.tournaments.find((candidate) => candidate.id === action.tournament)
        if (meet?.rank === state.creature.rank) {
            return action
        }
    }
    return undefined
}

/**
 * The greedy driver behind the purse scene: feed (it is free and does not
 * spend the regimen), enter this month's meet if the creature has climbed far
 * enough to be promoted by it, and otherwise train hard.
 *
 * It skips meets *below* the creature's rank, and that is a finding rather
 * than a detail. Design D11 had the driver enter every affordable meet
 * including the ones below rank; on the committed economy that is a money
 * pump -- the rank E meets are free and a trained creature wins them -- so
 * the purse never empties and the scene is unreachable. Chasing only the
 * meets that would promote it is what a greedy player actually does, and it
 * empties the purse around month 16.
 */
function driveGreedy(session: Session, content: Content): Session {
    const drill = content.drills[0]
    const food = content.foods[0]
    if (drill === undefined) {
        throw new Error('scenes: content has no drills')
    }

    let current = session

    while (current.state.creature.lifespan > 0) {
        if (atBoundary(current.state) && current.state.money < ownRankFee(current.state, content)) {
            return current
        }
        if (food !== undefined) {
            current = dispatch(current, { type: 'feed', food: food.id })
        }

        let entered = false
        for (const meet of calendar(current.state, content)) {
            if (meet.monthsUntil !== 0) {
                continue
            }
            if (rankIndex(meet.tournament.rank) < rankIndex(current.state.creature.rank)) {
                continue
            }
            const action: Action = {
                type: 'enter_tournament',
                tournament: meet.tournament.id,
                stance: content.techniques[0]?.class ?? 'strike',
            }
            if (!applicability(current.state, action, content).ok) {
                continue
            }
            current = dispatch(current, action)
            entered = true
        }
        if (!entered) {
            current = dispatch(current, { type: 'train', drill: drill.id, intensity: 'hard' })
        }
        current = dispatch(current, { type: 'advance_month' })
    }

    throw new Error('scenes: the greedy driver died before the purse emptied')
}

/**
 * The first month in which the creature does something, stopped before anyone
 * answers. Mid-month on purpose: a moment is gone once the month turns.
 */
function toMoment(content: Content): Session {
    let current = fresh(content)
    for (let step = 0; step < MONTH_LIMIT; step += 1) {
        if (current.state.ledger.moment !== null) {
            return current
        }
        current = dispatch(current, balanced(current.state, content))
    }
    throw new Error('scenes: the creature never did anything')
}

/** `balanced`, but in a month of training it goes where the creature can still learn something. */
const curious: Policy = (state, content) => {
    const action = balanced(state, content)
    const drill = techniqueProspects(state.creature, content)[0]?.drill
    return action.type === 'train' && drill !== undefined ? { ...action, drill } : action
}

/** The farm at its creature's death, driven by `balanced`. */
function toDeath(content: Content): Session {
    return driveBalanced(fresh(content), content, (state) => state.creature.lifespan === 0)
}

const SPECS: readonly SceneSpec[] = [
    {
        id: 'first-month',
        title: 'The first month',
        note: 'A farm at month 0: an empty log, an empty ledger, and every move still open.',
        build: (content) => ({ session: fresh(content) }),
    },
    {
        id: 'open-moment',
        title: 'It did something',
        note: 'The creature has done something this month and nobody has answered: praise and scold are both open.',
        build: (content) => ({ session: toMoment(content) }),
    },
    {
        id: 'full-kit',
        title: 'Nothing left to learn',
        note: 'A mid-life creature whose breed has taught it everything it can: the kit view with no prospects.',
        build: (content) => ({
            session: driveBalanced(
                fresh(content),
                content,
                (state) => techniqueProspects(state.creature, content).length === 0,
                curious,
            ),
        }),
    },
    {
        id: 'meet-month',
        title: 'A meet at its own rank',
        note: 'The month a meet the creature could be promoted by is open: the entry to pace.',
        build: (content) => {
            const session = driveBalanced(
                fresh(content),
                content,
                (state) => ownRankEntry(state, content) !== undefined,
            )
            const entry = ownRankEntry(session.state, content)
            if (entry === undefined) {
                throw new Error('scenes: the meet scene reached no entry')
            }
            return { session, entry }
        },
    },
    {
        id: 'purse-empty',
        title: 'The purse runs out',
        note: 'A greedy creature that cannot pay the cheapest meet at its own rank, and is still alive.',
        build: (content) => ({ session: driveGreedy(fresh(content), content) }),
    },
    {
        id: 'death',
        title: 'The end of a life',
        note: 'Lifespan 0, first generation: every move but a succession refused with `dead`.',
        build: (content) => ({ session: toDeath(content) }),
    },
    {
        id: 'succession',
        title: 'The month after',
        note: 'The second creature, one month in, with its predecessor seated as a coach.',
        build: (content) => {
            const dead = toDeath(content)
            const keyword = dead.state.creature.origin.keyword
            const seated = dispatch(dead, { type: 'succeed', legacy: 'coach', keyword })
            if (seated === dead) {
                throw new Error('scenes: the succession was refused')
            }
            const arrival = seated.state.month
            return {
                session: driveBalanced(seated, content, (state) => state.month > arrival),
            }
        },
    },
]

function main(): void {
    const content = loadContent()
    const scenes = SPECS.map((spec) => {
        const built = spec.build(content)
        return {
            id: spec.id,
            title: spec.title,
            note: spec.note,
            seed: built.session.seed,
            keyword: built.session.keyword,
            actions: built.session.actions,
            // JSON.stringify drops the key when a scene has no entry.
            entry: built.entry,
        }
    })

    const path = join('src', 'portal', 'scenes.json')
    writeFileSync(path, `${JSON.stringify({ version: 1, scenes }, null, 2)}\n`)

    for (const scene of scenes) {
        console.log(`${scene.id}: ${String(scene.actions.length)} actions`)
    }
    console.log(`scenes: wrote ${String(scenes.length)} scenes -> ${path}`)
}

main()

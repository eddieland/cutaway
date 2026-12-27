import { join } from 'node:path'

/**
 * The scenes and their goldens.
 *
 * Each scene is a committed action log that reaches a state worth looking at,
 * and each has a condition that says which state that is. The conditions are
 * the point: a sim or content change that breaks one is a red test naming the
 * scene, and the answer is `pnpm tsx tools/scenes.ts`, then reading the diff.
 *
 * A failing golden here is never a test to fix.
 */
import { describe, expect, it } from 'vitest'

import type { Session } from '@portal/index.ts'
import {
    facts,
    factLine,
    renderLineage,
    renderMeet,
    renderText,
    SCENES,
    SCENE_IDS,
    sceneById,
    sceneSession,
} from '@portal/index.ts'
import { ANSWERS, applicability, EMPTY_LEDGER, rankIndex, techniqueProspects } from '@sim/index'

import { content, tuning } from './helpers.ts'

const EXPECTED_IDS = [
    'first-month',
    'open-moment',
    'full-kit',
    'meet-month',
    'purse-empty',
    'death',
    'succession',
] as const

/** The scene's session, or a failure that names the scene. */
function sessionOf(id: string): Session {
    const session = sceneSession(id, content)
    if (session === undefined) {
        throw new Error(`no scene '${id}'`)
    }
    return session
}

describe('the committed scenes', () => {
    it('are the ones named here, in order', () => {
        expect(SCENE_IDS).toEqual([...EXPECTED_IDS])
    })

    it('each carry a title, a note, and a log from one seed and one keyword', () => {
        const seeds = new Set(SCENES.map((scene) => scene.seed))
        const keywords = new Set(SCENES.map((scene) => scene.keyword))
        expect(seeds.size).toBe(1)
        expect(keywords.size).toBe(1)
        for (const scene of SCENES) {
            expect(scene.title.length).toBeGreaterThan(0)
            expect(scene.note.length).toBeGreaterThan(0)
        }
    })

    it('replay with nothing skipped: every logged action still applies', () => {
        for (const scene of SCENES) {
            expect({ id: scene.id, logged: sessionOf(scene.id).actions.length }).toEqual({
                id: scene.id,
                logged: scene.actions.length,
            })
        }
    })
})

describe('each scene meets its condition', () => {
    it('first-month is month 0, with an empty ledger and an empty log', () => {
        const { state, actions } = sessionOf('first-month')
        expect(state.month).toBe(0)
        expect(actions).toEqual([])
        expect(state.ledger).toEqual(EMPTY_LEDGER)
    })

    it('open-moment waits for an answer, and both answers apply', () => {
        const { state } = sessionOf('open-moment')
        expect(state.ledger.moment?.answer).toBe('none')
        for (const answer of ANSWERS) {
            expect(applicability(state, { type: 'respond', answer }, content)).toEqual({ ok: true })
        }
    })

    it('full-kit has nothing left to learn, and is alive', () => {
        const { state } = sessionOf('full-kit')
        expect(techniqueProspects(state.creature, content)).toEqual([])
        expect(state.creature.lifespan).toBeGreaterThan(0)
        expect(state.creature.techniques.length).toBeGreaterThan(1)
    })

    it('meet-month has an applicable entry at the creature`s own rank', () => {
        const scene = sceneById('meet-month')
        const { state } = sessionOf('meet-month')
        const entry = scene?.entry
        if (entry === undefined) {
            throw new Error('the meet scene names no entry')
        }

        expect(applicability(state, entry, content)).toEqual({ ok: true })
        const meet = content.tournaments.find((candidate) => candidate.id === entry.tournament)
        expect(meet?.rank).toBe(state.creature.rank)
        // A meet with battles to pace, not an empty bracket.
        expect(renderMeet(state, entry, content)).toContain('meet.battles.0.beats.0')
    })

    it('purse-empty cannot pay the cheapest meet at its own rank, and is alive', () => {
        const { state } = sessionOf('purse-empty')
        const own = content.tournaments.filter((meet) => meet.rank === state.creature.rank)
        expect(own.length).toBeGreaterThan(0)
        const cheapest = Math.min(...own.map((meet) => meet.entryFee))

        expect(state.money).toBeLessThan(cheapest)
        expect(state.creature.lifespan).toBeGreaterThan(0)
        // It got there by climbing: a rank E creature cannot be too poor for a
        // free meet, so the scene is only reachable above the bottom rung.
        expect(rankIndex(state.creature.rank)).toBeGreaterThan(0)
    })

    it('death is lifespan 0 in the first generation', () => {
        const { state } = sessionOf('death')
        expect(state.creature.lifespan).toBe(0)
        expect(state.generation).toBe(0)
    })

    it('succession is the second creature, one month in, with a coach seated', () => {
        const { state } = sessionOf('succession')
        expect(state.generation).toBe(1)
        expect(state.month - state.arrival).toBe(1)
        expect(state.coaches).toHaveLength(1)
        expect(state.coaches.length).toBeLessThanOrEqual(tuning.coach.slots)
    })
})

describe('scenes are bit-identical', () => {
    it('replay to deeply equal states and byte-identical renders', () => {
        for (const scene of SCENES) {
            const first = sessionOf(scene.id)
            const second = sessionOf(scene.id)
            expect(second.state).toEqual(first.state)
            expect(renderText(second.state, content)).toBe(renderText(first.state, content))
        }
    })

    it('put every fact of every view on the page', () => {
        for (const scene of SCENES) {
            const { state } = sessionOf(scene.id)
            const page = renderText(state, content)
            for (const fact of facts(state, content)) {
                expect({ scene: scene.id, path: fact.path, on: page.includes(factLine(fact)) }).toEqual({
                    scene: scene.id,
                    path: fact.path,
                    on: true,
                })
            }
        }
    })
})

describe('the scene goldens', () => {
    // Relative to this file, which is how `toMatchFileSnapshot` resolves a path.
    const goldens = join('fixtures', 'scenes')

    for (const id of EXPECTED_IDS) {
        it(`renders ${id} as its committed golden`, async () => {
            await expect(renderText(sessionOf(id).state, content)).toMatchFileSnapshot(join(goldens, `${id}.txt`))
        })
    }

    for (const id of EXPECTED_IDS) {
        it(`renders the lineage of ${id} as its committed golden`, async () => {
            await expect(renderLineage(sessionOf(id))).toMatchFileSnapshot(join(goldens, `${id}.lineage.txt`))
        })
    }

    it('renders the meet scene`s battles as their committed golden', async () => {
        const entry = sceneById('meet-month')?.entry
        if (entry === undefined) {
            throw new Error('the meet scene names no entry')
        }
        await expect(renderMeet(sessionOf('meet-month').state, entry, content)).toMatchFileSnapshot(
            join(goldens, 'meet-month.meet.txt'),
        )
    })
})

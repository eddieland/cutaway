/**
 * The save is the action log, as ADR 0002 promised.
 *
 * Four fields and nothing else: the version, the two inputs the shrine and
 * the RNG need, and the log. No state, because a state is not a log and
 * cannot be undone; no content hash, no tuning version, no `stateVersion`,
 * because AGENTS.md refuses save-format speculation beyond a version field
 * and what a log *does* under other content is already defined -- an action
 * naming something content no longer has is the identity, so `fromSave`
 * counts those and the client says how many were skipped.
 *
 * `parseSave` is the door. It is a zod schema of the sim's action union whose
 * inferred type is asserted mutually assignable with `Action` below, so a
 * seventh action added to the sim without a branch here fails `pnpm typecheck`
 * rather than silently refusing every save that uses it.
 */
import { z } from 'zod'

import type { Content, Intensity, TechniqueClass } from '@content/schema/index.ts'
import { INTENSITIES, TECHNIQUE_CLASSES } from '@content/schema/index.ts'
import type { Action, EnterTournamentAction, SucceedAction } from '@sim/index.ts'
import { ANSWERS } from '@sim/index.ts'

import type { Session } from './session.ts'
import { dispatch, startSession } from './session.ts'

/**
 * Bumped when a save written before the change would not mean the same farm.
 *
 * Version 2 is the version with moments in it. Its four fields are version
 * 1's, and its log has two more actions, but the reason for the bump is the
 * RNG: every regimen action now draws for a moment, so a version 1 log replays
 * to a different life. `parseSave` therefore refuses it. A farm that loads and
 * is quietly someone else's is worse than one that does not load.
 *
 * Version 4 is the version with eight breeds. A word reads to its
 * place in the list of breeds, so a longer list gives most words another breed.
 * Each addition to that list needs the next number.
 */
export const SAVE_VERSION = 6

/**
 * The intensities and the stances come from the schema, never from a literal
 * here: they are the game's vocabulary and the portal is not allowed to
 * spell one (AGENTS.md, the client literal ban).
 */
const intensitySchema: z.ZodType<Intensity> = z.enum(INTENSITIES)
const stanceSchema: z.ZodType<TechniqueClass> = z.enum(TECHNIQUE_CLASSES)

const trainSchema = z.strictObject({
    type: z.literal('train'),
    drill: z.string(),
    intensity: intensitySchema,
})

const restSchema = z.strictObject({ type: z.literal('rest') })

const playSchema = z.strictObject({ type: z.literal('play'), pastime: z.string() })

const respondSchema = z.strictObject({ type: z.literal('respond'), answer: z.enum(ANSWERS) })

const feedSchema = z.strictObject({ type: z.literal('feed'), food: z.string() })

const enterTournamentSchema = z
    .strictObject({
        type: z.literal('enter_tournament'),
        tournament: z.string(),
        stance: stanceSchema,
        calls: z.array(z.array(stanceSchema).readonly()).readonly().optional(),
    })
    // The key is present or absent, for the reason `succeedSchema` gives.
    .transform(({ type, tournament, stance, calls }): EnterTournamentAction =>
        calls === undefined ? { type, tournament, stance } : { type, tournament, stance, calls },
    )

/**
 * An optional field needs a transform.
 *
 * `exactOptionalPropertyTypes` makes `{ replace?: number }` and
 * `{ replace?: number | undefined }` different types: the sim writes the
 * first, zod infers the second, and the reducer reads the difference (a
 * `replace` given with a legacy that has no roster is a mistake, not a field
 * to ignore). JSON cannot carry `undefined` at all, so the transform rebuilds
 * the action with the key present or absent, and the sim's own type is what
 * it must satisfy -- which is also how a new field on `SucceedAction` fails
 * `pnpm typecheck` right here.
 */
const succeedSchema = z
    .strictObject({
        type: z.literal('succeed'),
        legacy: z.enum(['coach', 'offspring', 'none']),
        // Any string is a keyword, the empty one included (ADR 0007).
        keyword: z.string(),
        replace: z.int().nonnegative().optional(),
    })
    .transform(({ type, legacy, keyword, replace }): SucceedAction =>
        replace === undefined ? { type, legacy, keyword } : { type, legacy, keyword, replace },
    )

const advanceMonthSchema = z.strictObject({ type: z.literal('advance_month') })

export const enterTournamentActionSchema = enterTournamentSchema

export const actionSchema = z.discriminatedUnion('type', [
    trainSchema,
    restSchema,
    playSchema,
    respondSchema,
    feedSchema,
    enterTournamentSchema,
    succeedSchema,
    advanceMonthSchema,
])

/**
 * `.readonly()` twice, because every value the portal hands a client is
 * readonly: once on the log so a client cannot push onto it, once on the
 * save so it cannot be edited in place. It also makes the inferred type
 * match `Save` below exactly, which is what the assertion checks.
 */
export const saveSchema = z
    .strictObject({
        version: z.literal(SAVE_VERSION, { error: `not a version ${String(SAVE_VERSION)} save` }),
        seed: z.int(),
        keyword: z.string(),
        actions: z.array(actionSchema).readonly(),
    })
    .readonly()

export type Save = z.infer<typeof saveSchema>

/**
 * The schema and the sim, compared by the type checker.
 *
 * Each must be assignable to the other, so a seventh action added to the sim
 * without a branch above fails `pnpm typecheck` rather than silently refusing
 * every save that uses it -- and a branch here for an action the sim does not
 * have fails the same way.
 */
type Mutual<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
type Expect<T extends true> = T
export type SchemaIsTheActionUnion = Expect<Mutual<z.infer<typeof actionSchema>, Action>>

/** What `parseSave` says instead of throwing. */
export interface SaveRefusal {
    readonly error: string
}

/** Whether `parseSave` refused. A save has no `error` field, so this is total. */
export function refused(result: Save | SaveRefusal): result is SaveRefusal {
    return Object.hasOwn(result, 'error')
}

/** The session as four fields. The content it ran under is not one of them. */
export function toSave(session: Session): Save {
    return {
        version: SAVE_VERSION,
        seed: session.seed,
        keyword: session.keyword,
        actions: [...session.actions],
    }
}

/**
 * The session a save replays to, and how many of its actions did nothing.
 *
 * A non-zero count means the log was written under content this one is not:
 * a drill that has been renamed, a meet that has been dropped. The sim is
 * already total over that, so nothing here has to decide anything -- the
 * count is a fact the client can show, not a failure.
 *
 * The keyword is used exactly as the save holds it. It is the string the sim
 * hashed, and canonicalising it here would reseat somebody's creature (ADR 0015).
 */
export function fromSave(save: Save, content: Content): { session: Session; skipped: number } {
    const start = startSession(save.seed, save.keyword, content)
    let session = start
    let skipped = 0

    for (const action of save.actions) {
        const next = dispatch(session, action)
        // `dispatch` returns the same session by reference on the identity, which
        // is the sim's own answer to "did this do anything".
        if (next === session) {
            skipped += 1
        }
        session = next
    }

    return { session, skipped }
}

/**
 * A save, or a refusal naming the problem. Never throws: a paste into a text
 * box is not an exceptional condition.
 */
export function parseSave(value: unknown): Save | SaveRefusal {
    const result = saveSchema.safeParse(value)
    if (result.success) {
        return result.data
    }
    const [issue] = result.error.issues
    const where = issue === undefined || issue.path.length === 0 ? '' : `${issue.path.join('.')}: `
    return { error: `${where}${issue?.message ?? 'not a save'}` }
}
